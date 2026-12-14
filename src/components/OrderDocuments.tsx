import { useState, type FormEvent } from "react";
import { supabase } from "../data/client";
import { connections } from "../data/bookings";
import { Notice, useLoad } from "./ui";
import { local } from "../lib/time";
import { DocumentPicker, type Picked, type Price } from "./Moneybird";
import { euros, saveOrder, type Order } from "../data/orders";
import { operation } from "../data/operations";

const bucket = () => supabase.storage.from("order-pdfs");
const kinds = { estimate: "Offerte", invoice: "Factuur" };
type Kind = keyof typeof kinds;
async function list(id: string, kind: Kind) {
  const rows = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket().list(id + "/" + kind, {
      offset,
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (error) throw error;
    rows.push(...data.map((file) => ({ ...file, kind })));
    if (data.length < 100) break;
  }
  return rows;
}
async function pdf(blob: Blob) {
  if (
    !blob ||
    blob.size > 10485760 ||
    (await blob.slice(0, 5).text()) !== "%PDF-"
  )
    throw new Error("Kies een geldig PDF-bestand van maximaal 10 MB.");
  return blob;
}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
type Basis = "gross" | "net" | "keep";
async function vatFor(id: string) {
  const rows =
    await operation<{ id: string; settings: null | { sale_vat: number } }[]>(
      "finance",
    );
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error("Onbekende werkorder.");
  return row.settings?.sale_vat ?? null;
}
export function OrderDocuments({
  job,
  reload,
}: {
  job: Order;
  reload: () => void;
}) {
  const { id, number, customer } = job;
  const state = useLoad(
    async () =>
      (await Promise.all([list(id, "estimate"), list(id, "invoice")])).flat(),
    [id],
  );
  const config = useLoad(connections, []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [kind, setKind] = useState<Kind>("estimate");
  const [basis, setBasis] = useState<Basis>("keep");
  const [pending, setPending] = useState<{
    blob: Blob;
    code: string;
    kind: Kind;
    price: Price | null;
    vat: number | null | undefined;
  } | null>(null);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function store(blob: Blob, label: string) {
    const safe =
      label
        .replace(/\.pdf$/i, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .slice(0, 86) || "document";
    const path =
      id + "/" + kind + "/" + crypto.randomUUID() + "_" + safe + ".pdf";
    const { error } = await bucket().upload(path, await pdf(blob), {
      upsert: false,
      contentType: "application/pdf",
    });
    if (error)
      throw new Error("Opslaan is niet bevestigd. Controleer het overzicht.");
    setNotice(kinds[kind] + " aan " + number + " toegevoegd.");
    state.reload();
  }
  function retrieve(source: Picked | { number: string }) {
    void run(async () => {
      const body = { order: id, kind, ...source };
      const [file, amount, vat] = await Promise.all([
        supabase.functions.invoke<Blob>("booking-services", {
          body: { ...body, action: "import" },
        }),
        supabase.functions.invoke<Price>("booking-services", {
          body: { ...body, action: "summary" },
        }),
        vatFor(id).catch(() => undefined),
      ]);
      if (file.error || !file.data)
        throw new Error(
          "PDF niet opgehaald. Controleer het document in Moneybird of upload de PDF handmatig.",
        );
      const price = amount.error ? null : amount.data;
      const code =
        price?.number ||
        source.number ||
        ("documentId" in source ? "Concept-" + source.documentId : "Concept");
      const conflict =
        price &&
        vat &&
        Math.abs(Math.round((price.net * (100 + vat)) / 100) - price.gross) > 1;
      setBasis(
        price &&
          !conflict &&
          vat !== undefined &&
          job.sale_cents == null &&
          kind === "invoice" &&
          source.number &&
          job.status !== "cancelled"
          ? vat
            ? "gross"
            : "net"
          : "keep",
      );
      setPending({ blob: await pdf(file.data), code, kind, price, vat });
    });
  }
  async function link() {
    if (!pending) return;
    const price = basis === "keep" ? null : pending.price?.[basis];
    if (price != null && price !== job.sale_cents) {
      if (
        job.sale_cents != null &&
        !window.confirm(
          "Verkoopprijs " +
            euros(job.sale_cents) +
            " vervangen door " +
            euros(price) +
            "?",
        )
      )
        return;
      if ((await vatFor(id)) !== pending.vat)
        throw new Error(
          "De btw-instelling is gewijzigd. Haal het document opnieuw op.",
        );
    }
    await store(pending.blob, "Moneybird-" + pending.code);
    setPending(null);
    if (price == null || price === job.sale_cents) return;
    try {
      await saveOrder("update", {
        id,
        revision: job.revision,
        customer_id: job.customer_id,
        vehicle_id: job.vehicle_id,
        title: job.title,
        scope: job.scope,
        status: job.status,
        owner_id: job.owner_id,
        planned_minutes: job.planned_minutes,
        due: job.due,
        sale_cents: price,
        material_cents: job.material_cents ?? null,
      });
      reload();
    } catch {
      throw new Error(
        "PDF gekoppeld. De prijswijziging is niet bevestigd. Vernieuw de werkorder en controleer de verkoopprijs via Bewerken.",
      );
    }
  }
  function submit(e: FormEvent<HTMLFormElement>, fromMoneybird: boolean) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = new FormData(form);
    if (fromMoneybird)
      return retrieve({ number: String(fields.get("code") ?? "").trim() });
    void run(async () => {
      const file = fields.get("file");
      if (!(file instanceof File)) throw new Error("Kies een PDF.");
      await store(file, file.name);
      form.reset();
    });
  }
  return (
    <section className="panel ops">
      <h2>Offertes en facturen</h2>
      <small>
        Alleen beheerders kunnen deze PDF's bekijken. Controleer bij het
        koppelen de klant en de verkoopprijs.
      </small>
      <Notice error>{error || state.error}</Notice>
      <Notice>{notice}</Notice>
      {pending && (
        <div className="crm-note ops-change">
          <strong>
            {kinds[pending.kind]} {pending.code}
          </strong>
          <p>Controleer of de PDF bij {customer || number} hoort.</p>
          {pending.price ? (
            <>
              <strong>
                {pending.price.party} · {euros(pending.price.net)} excl. btw ·{" "}
                {euros(pending.price.gross - pending.price.net)} btw ·{" "}
                {euros(pending.price.gross)} incl. btw
              </strong>
              <label>
                Verkoopprijs werkorder
                <select
                  value={basis}
                  disabled={busy || pending.vat === undefined}
                  onChange={(e) => setBasis(e.target.value as Basis)}
                >
                  <option value="keep">
                    {job.sale_cents == null
                      ? "Alleen PDF koppelen"
                      : "Huidige prijs behouden · " + euros(job.sale_cents)}
                  </option>
                  {!pending.vat && (
                    <option value="net">
                      {euros(pending.price.net)} excl. btw overnemen
                    </option>
                  )}
                  {pending.vat !== 0 && (
                    <option value="gross">
                      {euros(pending.price.gross)} incl. btw overnemen
                    </option>
                  )}
                </select>
              </label>
              {pending.vat === undefined ? (
                <Notice error>
                  Btw-instelling niet beschikbaar. Probeer het opnieuw of koppel
                  alleen de PDF.
                </Notice>
              ) : pending.vat === null ? (
                <small>
                  Stel bij Financiën dezelfde btw-basis in voor de
                  winstberekening.
                </small>
              ) : (
                <small>
                  Financiën rekent met{" "}
                  {pending.vat
                    ? "inclusief " + pending.vat + "% btw"
                    : "exclusief btw"}
                  . Controleer of dat bij dit document past.
                </small>
              )}
            </>
          ) : (
            <Notice>
              Geen bruikbaar eurobedrag gevonden. Je kunt de PDF wel koppelen.
            </Notice>
          )}
          <div className="opline">
            <button
              disabled={busy}
              onClick={() => download(pending.blob, pending.code + ".pdf")}
            >
              Download ter controle
            </button>
            <button
              className="primary"
              disabled={busy || pending.kind !== kind}
              onClick={() => run(link)}
            >
              {basis === "keep"
                ? "Koppel aan " + number
                : "Koppel en sla verkoopprijs op"}
            </button>
            <button disabled={busy} onClick={() => setPending(null)}>
              Annuleren
            </button>
          </div>
        </div>
      )}
      {state.loading
        ? "Documenten laden…"
        : state.data?.length
          ? state.data.map((f) => (
              <div key={f.id} className="opline">
                <div>
                  <strong>
                    {kinds[f.kind]} · {f.name.replace(/^[a-f0-9-]{36}_/, "")}
                  </strong>
                  <small>
                    {f.created_at
                      ? local(f.created_at).toFormat("dd-MM-yyyy HH:mm")
                      : ""}
                  </small>
                </div>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const { data, error } = await bucket().download(
                        id + "/" + f.kind + "/" + f.name,
                      );
                      if (error || !data) throw new Error("Download mislukt.");
                      download(
                        await pdf(data),
                        number + "-" + f.name.replace(/^[a-f0-9-]{36}_/, ""),
                      );
                    })
                  }
                >
                  PDF downloaden
                </button>
              </div>
            ))
          : !state.error && <small>Nog geen documenten toegevoegd.</small>}
      {!pending && (
        <>
          <label>
            Documentsoort
            <select
              disabled={busy}
              value={kind}
              onChange={(e) => {
                setPending(null);
                setKind(e.target.value as Kind);
              }}
            >
              <option value="estimate">Offerte</option>
              <option value="invoice">Factuur</option>
            </select>
          </label>
          {config.data?.moneybird && (
            <DocumentPicker
              key={id + kind}
              id={id}
              customer={customer}
              kind={kind}
              busy={busy}
              choose={retrieve}
            />
          )}
          {config.data?.moneybird && (
            <details className="mb-lookup">
              <summary>Zoeken op {kinds[kind].toLowerCase()}nummer</summary>
              <form className="opgrid" onSubmit={(e) => submit(e, true)}>
                <label>
                  {kinds[kind]}nummer in Moneybird
                  <input
                    name="code"
                    required
                    maxLength={60}
                    placeholder="Bijv. 2026-001"
                    disabled={busy}
                  />
                </label>
                <button disabled={busy}>Ophalen uit Moneybird</button>
              </form>
            </details>
          )}
          <form className="opgrid" onSubmit={(e) => submit(e, false)}>
            <label>
              PDF tot 10 MB
              <input
                type="file"
                name="file"
                required
                accept="application/pdf,.pdf"
                disabled={busy}
              />
            </label>
            <button className="primary" disabled={busy}>
              {kinds[kind]} uploaden
            </button>
          </form>
        </>
      )}
      {!config.loading && !config.data?.moneybird && (
        <small>
          Moneybird is nog niet verbonden. Controleer de API-toegang en het
          administratienummer.
        </small>
      )}
    </section>
  );
}
