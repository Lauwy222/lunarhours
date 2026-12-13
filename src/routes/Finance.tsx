import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageTitle, Notice, Loading, Empty, useLoad } from "../components/ui";
import { operation, csv } from "../data/operations";
import { cents, euros, statuses, type Status } from "../data/orders";
import { result } from "../lib/operations";
import { duration, localNow } from "../lib/time";

type FinanceRow = {
  id: string;
  title: string;
  number: string;
  created: string;
  status: Status;
  revision: number;
  plan: number;
  actual: number;
  sale: number | null;
  materials: number | null;
  settings: null | {
    booked: string;
    revision: string;
    sale_vat: number;
    material_vat: number;
    hourly_cents: number | null;
    other_cents: number | null;
  };
};
const money = (n: number | null | undefined) =>
  n == null ? "Onbekend" : euros(n);
const fraction = (n: number | null | undefined) =>
  n == null ? "—" : n.toFixed(1).replace(".", ",") + "%";
const decimal = (n: number | null | undefined) =>
  n == null ? "" : (n / 100).toFixed(2).replace(".", ",");
function Vat({
  name,
  value,
  label,
}: {
  name: string;
  value?: number;
  label: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value ?? ""} required>
        <option value="" disabled>
          Kies btw-basis
        </option>
        <option value={0}>Excl. btw of 0%</option>
        <option value={21}>Incl. 21%</option>
        <option value={9}>Incl. 9%</option>
      </select>
    </label>
  );
}
function Settings({ row, reload }: { row: FinanceRow; reload: () => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const f = row.settings;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget),
      field = (key: string) => String(data.get(key) ?? "");
    setBusy(true);
    setError("");
    try {
      await operation("save_finance", {
        id: row.id,
        version: f?.revision,
        revision: row.revision,
        booked: field("date"),
        sale_vat: Number(field("sale")),
        material_vat: Number(field("materials")),
        other: cents(field("other")),
        hourly: cents(field("hourly")),
      });
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="opgrid" onSubmit={save}>
      <label>
        Boekdatum
        <input
          required
          name="date"
          type="date"
          defaultValue={f?.booked ?? row.created}
        />
      </label>
      <Vat
        name="sale"
        label={"Verkoop · " + money(row.sale)}
        value={f?.sale_vat}
      />
      <Vat
        name="materials"
        label={"Materiaal · " + money(row.materials)}
        value={f?.material_vat}
      />
      <label>
        Overig excl. btw (€)
        <input
          name="other"
          inputMode="decimal"
          defaultValue={decimal(f?.other_cents)}
          placeholder="Onbekend"
        />
      </label>
      <label>
        Interne kosten per uur (€)
        <input
          name="hourly"
          inputMode="decimal"
          defaultValue={decimal(f?.hourly_cents)}
          placeholder="Onbekend"
        />
      </label>
      <button className="primary" disabled={busy}>
        Kosten opslaan
      </button>
      <Notice error>{error}</Notice>
    </form>
  );
}
export default function Finance() {
  const [params, setParams] = useSearchParams(),
    id = params.get("order");
  const state = useLoad(
    async () => ({
      rows: await operation<FinanceRow[]>("finance"),
      asof: localNow().toFormat("dd-MM-yyyy HH:mm"),
    }),
    [],
  );
  const [month, setMonth] = useState(""),
    [done, setDone] = useState(false),
    [saved, setSaved] = useState("");
  const rows = (state.data?.rows ?? [])
    .filter(
      (r) =>
        (!id || id === r.id) &&
        (!done || r.status === "done") &&
        (r.settings?.booked ?? r.created).startsWith(month),
    )
    .map((r) => ({
      ...r,
      calc: result(r.sale, r.materials, r.actual, r.settings),
    }));
  const complete = rows.filter((r) => r.calc && r.status !== "cancelled");
  const sum = (field: "revenue" | "cost" | "profit") =>
    complete.reduce((n, r) => n + r.calc![field], 0);
  function download() {
    csv("werkorders-" + (month || "alles") + ".csv", [
      [
        "Nummer",
        "Titel",
        "Status",
        "Boekdatum",
        "Gepland min",
        "Werkelijk min",
        "Netto omzet EUR",
        "Materiaal EUR",
        "Arbeid EUR",
        "Overig EUR",
        "Winst EUR",
        "In totaal",
      ],
      ...rows.map((r) => [
        r.number,
        r.title,
        statuses[r.status],
        r.settings?.booked ?? "",
        r.plan,
        r.actual,
        decimal(r.calc?.revenue),
        decimal(r.calc?.netMaterials),
        decimal(r.calc?.labour),
        decimal(r.settings?.other_cents),
        decimal(r.calc?.profit),
        r.calc && r.status !== "cancelled" ? "Ja" : "Nee",
      ]),
    ]);
  }
  return (
    <>
      <PageTitle
        title="Financiën"
        description="Resultaat per werkorder op basis van geboekte uren en handmatig ingevoerde bedragen."
      >
        <button onClick={download} disabled={!rows.length}>
          CSV downloaden
        </button>
      </PageTitle>
      <section className="panel ops">
        <div className="opline">
          {id && <button onClick={() => setParams({})}>Alle werkorders</button>}
          <label>
            Boekmaand
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          <button onClick={() => setMonth("")}>Alle maanden</button>
          <label className="opcheck">
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => setDone(e.target.checked)}
            />
            Alleen afgerond
          </label>
        </div>
        <div className="opgrid">
          {(
            [
              ["Netto omzet", "revenue"],
              ["Kosten", "cost"],
              ["Winst", "profit"],
            ] as const
          ).map(([label, key]) => (
            <div key={key}>
              <small>{label}</small>
              <h2>{complete.length ? euros(sum(key)) : "—"}</h2>
            </div>
          ))}
          <div>
            <small>Marge</small>
            <h2>
              {fraction(
                sum("revenue") ? (sum("profit") / sum("revenue")) * 100 : null,
              )}
            </h2>
          </div>
        </div>
        <small>
          Peildatum {state.data?.asof} · {complete.length} van {rows.length}{" "}
          meegeteld. Onvolledige en geannuleerde orders vallen buiten de
          totalen. Zonder boekdatum filteren we op aanmaakdatum. Alle uren
          tellen mee in de boekmaand.
        </small>
        <small>
          Vul verkoop en materiaal in de werkorder in. Voorraad wordt niet
          nogmaals afgetrokken. Kosten zijn netto materiaal plus arbeid en
          overige kosten. Vul 0 in als er geen kosten zijn.
        </small>
      </section>
      <Notice error>{state.error}</Notice>
      <Notice>{saved}</Notice>
      {state.loading ? (
        <Loading />
      ) : !rows.length ? (
        <Empty>Geen werkorders in deze selectie.</Empty>
      ) : (
        rows.map((r) => (
          <section className="panel ops" key={r.id}>
            <div className="opline">
              <Link className="table-link" to={"/orders/" + r.id}>
                {r.number} · {r.title}
              </Link>
              <span>{statuses[r.status]}</span>
              <strong>
                {r.calc
                  ? "Winst " +
                    money(r.calc.profit) +
                    " · " +
                    fraction(r.calc.margin)
                  : "Bedragen of btw-basis ontbreken"}
              </strong>
            </div>
            <small>
              {r.settings?.booked ?? "Geen boekdatum"} · Gepland{" "}
              {duration(r.plan)} · Gewerkt {duration(r.actual)}
            </small>
            {r.calc && (
              <p>
                Netto omzet {money(r.calc.revenue)} · Materiaal{" "}
                {money(r.calc.netMaterials)} · Arbeid {money(r.calc.labour)} ·
                Overig {money(r.settings?.other_cents)}
              </p>
            )}
            <details open={!!id || !r.settings}>
              <summary>Kosten en btw-basis</summary>
              <Settings
                row={r}
                reload={() => {
                  setSaved(r.number + " opgeslagen.");
                  state.reload();
                }}
              />
            </details>
          </section>
        ))
      )}
    </>
  );
}
