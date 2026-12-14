import { useState, type KeyboardEvent } from "react";
import { supabase } from "../data/client";
import { euros } from "../data/orders";
import { Notice } from "./ui";

type Contact = {
  contactId: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  number: string;
};
export type Price = {
  number: string;
  party: string;
  net: number;
  gross: number;
};
export type Picked = { contactId: string; documentId: string; number: string };
type DocumentRow = Omit<Picked, "contactId"> & {
  reference: string;
  date: string;
  gross: string;
  currency: string;
};

function onEnter(e: KeyboardEvent<HTMLInputElement>, action: () => void) {
  if (e.key === "Enter") {
    e.preventDefault();
    action();
  }
}
async function request<T>(body: Record<string, string>) {
  const { data, error } = await supabase.functions.invoke<T>(
    "booking-services",
    { body },
  );
  if (error || !data)
    throw new Error(
      "Ophalen uit Moneybird is niet gelukt. Controleer de invoer en de koppeling.",
    );
  return data;
}

export function ContactLookup({ initial }: { initial?: string }) {
  return (
    <details className="mb-lookup">
      <summary>Aanvullen vanuit Moneybird</summary>
      <ContactSearch initial={initial} />
    </details>
  );
}
function ContactSearch({
  initial,
  select,
}: {
  initial?: string;
  select?: (contact: Contact) => void;
}) {
  const [query, setQuery] = useState(initial ?? ""),
    [rows, setRows] = useState<Contact[]>([]);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [error, setError] = useState("");
  async function search() {
    if (busy || query.trim().length < 2) return;
    setBusy(true);
    setError("");
    setNote("");
    setRows([]);
    try {
      const matches = await request<Contact[]>({
        action: "contacts",
        query: query.trim(),
      });
      setRows(matches);
      if (!matches.length) setNote("Geen contacten gevonden.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function fill(form: HTMLFormElement | null, c: Contact, replaceName = false) {
    if (!form) return;
    let count = 0;
    const skipped: string[] = [];
    for (const key of [
      "name",
      "company",
      "phone",
      "email",
      "address",
    ] as const) {
      const input = form.elements.namedItem(key);
      if (!(input instanceof HTMLInputElement) || !c[key]) continue;
      const current = input.value.trim().replace(/\s+/g, " ").toLowerCase();
      if (
        current &&
        !(
          key === "name" &&
          (replaceName || c.name.toLowerCase().startsWith(current + " "))
        )
      )
        continue;
      if (c[key].length > input.maxLength) {
        skipped.push(c[key]);
        continue;
      }
      input.value = c[key];
      count++;
    }
    setRows([]);
    setNote(
      (count
        ? count +
          " velden aangevuld. Controleer de gegevens en sla de klant op."
        : "Geen lege velden om aan te vullen.") +
        (skipped.length
          ? " Te lang om over te nemen — " + skipped.join(", ")
          : ""),
    );
  }
  return (
    <div className="ops-change">
      <label>
        Naam, e-mail of klantnummer
        <input
          type="search"
          autoComplete="off"
          maxLength={160}
          value={query}
          disabled={busy}
          onChange={(e) => {
            setQuery(e.target.value);
            setRows([]);
            setNote("");
          }}
          onKeyDown={(e) => onEnter(e, search)}
        />
      </label>
      <button
        type="button"
        disabled={busy || query.trim().length < 2}
        onClick={search}
      >
        {busy ? "Zoeken…" : "Zoek in Moneybird"}
      </button>
      <Notice error>{error}</Notice>
      <Notice>{note}</Notice>
      {rows.map((c, i) => (
        <div key={i} className="taskline">
          <strong>
            {[c.name, c.company !== c.name ? c.company : "", c.number]
              .filter(Boolean)
              .join(" · ")}
          </strong>
          <small>
            {[c.email, c.phone, c.address].filter(Boolean).join(" · ")}
          </small>
          {select ? (
            <button
              type="button"
              disabled={!c.contactId}
              onClick={() => select(c)}
            >
              Bekijk documenten
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => fill(e.currentTarget.form, c)}
              >
                Vul lege velden aan en maak de naam compleet
              </button>
              {initial &&
                c.name &&
                !c.name
                  .toLowerCase()
                  .startsWith(initial.trim().toLowerCase() + " ") &&
                c.name.toLowerCase() !== initial.trim().toLowerCase() && (
                  <button
                    type="button"
                    onClick={(e) => fill(e.currentTarget.form, c, true)}
                  >
                    Gebruik de naam {c.name} en vul aan
                  </button>
                )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function DocumentPicker({
  id,
  customer,
  kind,
  busy,
  choose,
}: {
  id: string;
  customer: string | null;
  kind: string;
  busy: boolean;
  choose: (selection: Picked) => void;
}) {
  const [selected, setSelected] = useState<Contact | null>(null);
  const [page, setPage] = useState(1),
    [more, setMore] = useState(false);
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const plural = kind === "invoice" ? "facturen" : "offertes";
  async function load(c: Contact, p: number) {
    setSelected(c);
    setLoading(true);
    setError("");
    setRows([]);
    setMore(false);
    setPage(p);
    try {
      const result = await request<{ documents: DocumentRow[]; more: boolean }>(
        {
          action: "documents",
          order: id,
          kind,
          contactId: c.contactId,
          page: String(p),
        },
      );
      setRows(result.documents);
      setMore(result.more);
    } catch {
      setError(
        "Kan de " + plural + " niet laden. Controleer de Moneybird-toegang.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <fieldset disabled={busy || loading} className="ops-change mb-lookup">
      <legend>Ophalen uit het klantenbestand van Moneybird</legend>
      {!selected ? (
        <ContactSearch
          initial={customer ?? ""}
          select={(c) => void load(c, 1)}
        />
      ) : (
        <>
          <div className="opline">
            <strong>
              {[selected.name, selected.number, selected.email]
                .filter(Boolean)
                .join(" · ")}
            </strong>
            <button type="button" onClick={() => setSelected(null)}>
              Andere klant
            </button>
          </div>
          <Notice error>{error}</Notice>
          {loading
            ? "Documenten laden…"
            : !error &&
              !rows.length && <small>Geen {plural} op deze pagina.</small>}
          {rows.map((d) => (
            <div className="opline" key={d.documentId}>
              <div>
                <strong>
                  {d.number || "Concept"}
                  {d.reference && " · " + d.reference}
                </strong>
                <small>
                  {[
                    d.date.split("-").reverse().join("-"),
                    d.gross &&
                      (d.currency === "EUR"
                        ? euros(Math.round(Number(d.gross) * 100))
                        : d.gross + " " + d.currency),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <button
                type="button"
                onClick={() =>
                  choose({
                    documentId: d.documentId,
                    contactId: selected.contactId,
                    number: d.number,
                  })
                }
              >
                {kind === "invoice" ? "Factuur" : "Offerte"} kiezen
              </button>
            </div>
          ))}
          <div className="opline">
            {page > 1 && (
              <button type="button" onClick={() => load(selected, page - 1)}>
                Vorige pagina
              </button>
            )}
            {more && (
              <button type="button" onClick={() => load(selected, page + 1)}>
                Volgende pagina
              </button>
            )}
          </div>
        </>
      )}
    </fieldset>
  );
}

export function PriceLookup({
  id,
  customer,
}: {
  id: string;
  customer: string | null;
}) {
  const [number, setNumber] = useState(""),
    [kind, setKind] = useState("invoice"),
    [price, setPrice] = useState<Price | null>(null);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [error, setError] = useState("");
  async function search(picked?: Picked) {
    if ((!picked && !number.trim()) || busy) return;
    setBusy(true);
    setPrice(null);
    setNote("");
    setError("");
    try {
      setPrice(
        await request<Price>({
          action: "summary",
          order: id,
          kind,
          number: number.trim(),
          ...picked,
        }),
      );
    } catch {
      setError(
        "Controleer het documentnummer. Alleen positieve eurobedragen worden ondersteund.",
      );
    } finally {
      setBusy(false);
    }
  }
  function fill(form: HTMLFormElement | null, cents: number, basis: string) {
    const field = form?.elements.namedItem("sale");
    if (!(field instanceof HTMLInputElement)) return;
    if (
      field.value.trim() &&
      !window.confirm(
        "Huidige verkoopprijs vervangen door " +
          euros(cents) +
          " " +
          basis +
          " btw?",
      )
    )
      return;
    field.value = (cents / 100).toFixed(2).replace(".", ",");
    setPrice(null);
    setNote(
      "Verkoopprijs ingevuld " +
        basis +
        " btw. Controleer de btw-basis bij Financiën en sla de werkorder op.",
    );
  }
  return (
    <details className="mb-lookup">
      <summary>Verkoopprijs uit Moneybird</summary>
      <div className="opgrid">
        <label>
          Document
          <select
            value={kind}
            disabled={busy}
            onChange={(e) => {
              setKind(e.target.value);
              setPrice(null);
              setNote("");
            }}
          >
            <option value="invoice">Factuur</option>
            <option value="estimate">Offerte</option>
          </select>
        </label>
        <label>
          Nummer
          <input
            value={number}
            maxLength={60}
            disabled={busy}
            onChange={(e) => {
              setNumber(e.target.value);
              setPrice(null);
              setNote("");
            }}
            onKeyDown={(e) => onEnter(e, () => search())}
          />
        </label>
        <button
          type="button"
          disabled={busy || !number.trim()}
          onClick={() => search()}
        >
          {busy ? "Ophalen…" : "Bedrag ophalen"}
        </button>
      </div>
      <DocumentPicker
        key={id + kind}
        id={id}
        customer={customer}
        kind={kind}
        busy={busy}
        choose={(selection) => {
          setNumber(selection.number);
          void search(selection);
        }}
      />
      <Notice error>{error}</Notice>
      <Notice>{note}</Notice>
      {price && (
        <div className="taskline">
          <strong>
            {price.party || "Onbekend contact"} · {price.number}
          </strong>
          <small>
            Controleer of dit document bij {customer || "deze werkorder"} hoort.
            Kies de btw-basis die je bij Financiën gebruikt.
          </small>
          <div className="opline">
            <button
              type="button"
              onClick={(e) => fill(e.currentTarget.form, price.net, "excl.")}
            >
              {euros(price.net)} excl. btw overnemen
            </button>
            <button
              type="button"
              onClick={(e) => fill(e.currentTarget.form, price.gross, "incl.")}
            >
              {euros(price.gross)} incl. btw overnemen
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
