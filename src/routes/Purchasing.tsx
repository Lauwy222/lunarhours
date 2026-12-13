import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { operation, csv } from "../data/operations";
import { cents, euros } from "../data/orders";
import { proposed } from "../lib/operations";
import { local, today } from "../lib/time";
import { PageTitle, Notice, useLoad, Loading, Empty } from "../components/ui";

type Supplier = { id: string; name: string; contact: string; revision: string };
type Item = {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  free: number;
  rule: null | {
    supplier_id: string | null;
    sku: string | null;
    reference: string;
    minimum: number;
    target: number;
    price: number | null;
    revision: string;
  };
};
type Data = {
  items: Item[];
  suppliers: Supplier[];
  history: { id: number; actor: string; created: string; snapshot: Supplier }[];
};
export default function Purchasing() {
  const state = useLoad(() => operation<Data>("purchasing"), []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(""),
    [search, setSearch] = useState("");
  const suppliers = state.data?.suppliers ?? [],
    items = state.data?.items ?? [];
  const supplier = (item: Item) =>
    suppliers.find((s) => s.id === item.rule?.supplier_id);
  const list = items
    .map((p) => ({
      ...p,
      amount: proposed(p.free, p.rule),
      vendor: supplier(p)?.name ?? "Nog geen leverancier",
    }))
    .filter((p) => p.amount > 0)
    .sort((a, b) => a.vendor.localeCompare(b.vendor));
  function download() {
    csv("concept-inkoop-" + today() + ".csv", [
      [
        "Leverancier",
        "SKU",
        "Bestelreferentie",
        "Artikel",
        "Vrij",
        "Bijbestellen",
        "Eenheid",
        "Stukprijs excl. btw EUR",
      ],
      ...list.map((i) => [
        i.vendor,
        i.rule!.sku,
        i.rule!.reference,
        i.name,
        i.free,
        i.amount,
        i.unit,
        i.rule!.price == null
          ? ""
          : (i.rule!.price / 100).toFixed(2).replace(".", ","),
      ]),
    ]);
  }
  async function save(
    e: FormEvent<HTMLFormElement>,
    action: string,
    id?: string,
    version?: string,
  ) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget),
      field = (key: string) => String(data.get(key) ?? "").trim();
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (action === "supplier")
        await operation(action, {
          id,
          version,
          name: field("name"),
          contact: field("contact"),
        });
      else {
        const minimum = Number(field("minimum")),
          target = Number(field("target"));
        if (target < minimum)
          throw new Error(
            "De gewenste voorraad moet minstens gelijk zijn aan het minimum.",
          );
        await operation(action, {
          id,
          version,
          minimum,
          target,
          supplier: field("supplier") || null,
          sku: field("sku"),
          reference: field("reference"),
          price: cents(field("price")),
        });
      }
      setSaved(
        action === "supplier"
          ? "Leverancier opgeslagen."
          : "Voorraadinstellingen opgeslagen.",
      );
      state.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const vendorForm = (s?: Supplier) => (
    <form
      className="opgrid"
      onSubmit={(e) => save(e, "supplier", s?.id, s?.revision)}
    >
      <label>
        Leverancier
        <input name="name" required maxLength={150} defaultValue={s?.name} />
      </label>
      <label>
        Contactgegevens
        <input
          name="contact"
          maxLength={500}
          defaultValue={s?.contact}
          placeholder="Contactpersoon, telefoon, e-mail"
        />
      </label>
      <button disabled={busy}>{s ? "Wijzigen" : "Toevoegen"}</button>
    </form>
  );
  return (
    <>
      <PageTitle
        title="Inkoop"
        description="Vul de vrije garagevoorraad aan tot het gewenste aantal zodra het minimum is bereikt."
      >
        <Link className="button" to="/admin/stock">
          Voorraadbeheer
        </Link>
      </PageTitle>
      <Notice error>{error || state.error}</Notice>
      <Notice>{saved}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <>
            <section className="panel ops">
              <div className="opline">
                <h2>Concept-inkooplijst · {list.length}</h2>
                <button
                  className="primary"
                  onClick={download}
                  disabled={!list.length}
                >
                  CSV downloaden
                </button>
              </div>
              <small>
                Reserveringen zijn al afgetrokken. Er wordt niets besteld.{" "}
                {items.filter((p) => !p.rule).length} artikelen zonder minimum.
              </small>
              {!list.length ? (
                <Empty>Geen aanvulling voorgesteld.</Empty>
              ) : (
                list.map((p, i) => (
                  <div key={p.id}>
                    {list[i - 1]?.vendor !== p.vendor && <h3>{p.vendor}</h3>}
                    <div className="opline">
                      <strong>
                        {p.amount} × {p.unit} · {p.name}
                      </strong>
                      <span>{p.rule!.reference || p.rule!.sku}</span>
                      <span>
                        {p.rule!.price == null
                          ? "Prijs onbekend"
                          : euros(p.amount * p.rule!.price) + " excl. btw"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </section>
            <details className="panel ops">
              <summary>Leveranciers · {suppliers.length}</summary>
              {vendorForm()}
              {suppliers.map((s) => (
                <details key={s.id}>
                  <summary>
                    {s.name} · {s.contact}
                  </summary>
                  {vendorForm(s)}
                </details>
              ))}
              <details>
                <summary>Laatste 100 wijzigingen</summary>
                {state.data.history.map((h) => (
                  <p key={h.id}>
                    {local(h.created).toFormat("dd-MM-yyyy HH:mm")} · {h.actor}{" "}
                    · {h.snapshot.name} · {h.snapshot.contact}
                  </p>
                ))}
              </details>
            </details>
            <section className="panel ops">
              <h2>Minimumniveau per artikel</h2>
              <input
                aria-label="Zoek artikel"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Zoek op naam of SKU"
              />
              {items
                .filter((p) =>
                  (p.name + " " + (p.rule?.sku ?? ""))
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((p) => (
                  <details key={p.id}>
                    <summary>
                      {p.name} · {p.free} van {p.quantity} {p.unit} vrij ·{" "}
                      {p.rule ? "min. " + p.rule.minimum : "Instellen"}{" "}
                      {proposed(p.free, p.rule) > 0 ? " · Bijbestellen" : ""}
                    </summary>
                    <form
                      className="opgrid"
                      onSubmit={(e) => save(e, "rule", p.id, p.rule?.revision)}
                    >
                      <label>
                        SKU
                        <input
                          name="sku"
                          maxLength={80}
                          defaultValue={p.rule?.sku ?? ""}
                        />
                      </label>
                      <label>
                        Minimum
                        <input
                          name="minimum"
                          type="number"
                          min={0}
                          max={1000000}
                          required
                          defaultValue={p.rule?.minimum}
                        />
                      </label>
                      <label>
                        Gewenste voorraad
                        <input
                          name="target"
                          type="number"
                          min={0}
                          max={1000000}
                          required
                          defaultValue={p.rule?.target}
                        />
                      </label>
                      <label>
                        Leverancier
                        <select
                          name="supplier"
                          defaultValue={p.rule?.supplier_id ?? ""}
                        >
                          <option value="">Nog geen leverancier</option>
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Bestelreferentie
                        <input
                          name="reference"
                          maxLength={120}
                          defaultValue={p.rule?.reference}
                        />
                      </label>
                      <label>
                        Prijs per {p.unit} excl. btw (€)
                        <input
                          name="price"
                          inputMode="decimal"
                          defaultValue={
                            p.rule?.price == null
                              ? ""
                              : (p.rule.price / 100)
                                  .toFixed(2)
                                  .replace(".", ",")
                          }
                        />
                      </label>
                      <button disabled={busy}>Opslaan</button>
                    </form>
                  </details>
                ))}
            </section>
          </>
        )
      )}
    </>
  );
}
