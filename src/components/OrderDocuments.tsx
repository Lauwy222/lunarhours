import { useState, type FormEvent } from "react";
import { supabase } from "../data/client";
import { connections } from "../data/bookings";
import { Notice, useLoad } from "./ui";
import { local } from "../lib/time";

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
export function OrderDocuments({
  id,
  number,
  customer,
}: {
  id: string;
  number: string;
  customer: string | null;
}) {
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
  const [pending, setPending] = useState<{
    blob: Blob;
    code: string;
    kind: Kind;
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
  function submit(e: FormEvent<HTMLFormElement>, fromMoneybird: boolean) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = new FormData(form);
    void run(async () => {
      if (fromMoneybird) {
        const code = String(fields.get("code") ?? "").trim();
        const { data, error } = await supabase.functions.invoke<Blob>(
          "booking-services",
          { body: { action: "import", order: id, kind, number: code } },
        );
        if (error || !data)
          throw new Error(
            "Document niet opgehaald. Controleer nummer, administratie en toegang in Moneybird.",
          );
        const blob = await pdf(data);
        setPending({ blob, code, kind });
      } else {
        const file = fields.get("file");
        if (!(file instanceof File)) throw new Error("Kies een PDF.");
        await store(file, file.name);
      }
      form.reset();
    });
  }
  return (
    <section className="panel ops">
      <h2>Offertes en facturen</h2>
      <small>
        Alleen beheerders kunnen deze PDF’s bekijken. Bedragen worden niet
        automatisch overgenomen.
      </small>
      <Notice error>{error || state.error}</Notice>
      <Notice>{notice}</Notice>
      {pending && (
        <div className="crm-note ops-change">
          <strong>
            {kinds[pending.kind]} {pending.code}
          </strong>
          <p>Controleer eerst of de PDF bij {customer || number} hoort.</p>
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
              onClick={() =>
                run(async () => {
                  await store(pending.blob, "Moneybird-" + pending.code);
                  setPending(null);
                })
              }
            >
              Koppel aan {number}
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
      <form className="opgrid" onSubmit={(e) => submit(e, true)}>
        <label>
          {kinds[kind]}nummer in Moneybird
          <input
            name="code"
            required
            maxLength={60}
            placeholder="Bijv. 2026-001"
            disabled={busy || !config.data?.moneybird}
          />
        </label>
        <button disabled={busy || !config.data?.moneybird}>
          Ophalen uit Moneybird
        </button>
      </form>
      {!config.loading && !config.data?.moneybird && (
        <small>
          Moneybird is nog niet verbonden. Controleer de API-toegang en het
          administratienummer.
        </small>
      )}
    </section>
  );
}
