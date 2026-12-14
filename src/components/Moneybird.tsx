import { useState, type KeyboardEvent } from "react";
import { supabase } from "../data/client";
import { euros } from "../data/orders";
import { Notice } from "./ui";

type Contact = {
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  number: string;
};
type Price = { number: string; party: string; net: number; gross: number };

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
  function fill(form: HTMLFormElement | null, c: Contact) {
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
      if (!(input instanceof HTMLInputElement) || input.value.trim() || !c[key])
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
    <details className="mb-lookup">
      <summary>Aanvullen vanuit Moneybird</summary>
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
            <button
              type="button"
              onClick={(e) => fill(e.currentTarget.form, c)}
            >
              Vul lege velden aan
            </button>
          </div>
        ))}
      </div>
    </details>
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
  async function search() {
    if (!number.trim() || busy) return;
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
            onKeyDown={(e) => onEnter(e, search)}
          />
        </label>
        <button
          type="button"
          disabled={busy || !number.trim()}
          onClick={search}
        >
          {busy ? "Ophalen…" : "Bedrag ophalen"}
        </button>
      </div>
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
