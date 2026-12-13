import { useCallback, useRef, useState, type FormEvent } from "react";
import { BarcodeScanner } from "../components/BarcodeScanner";
import { normalizeBarcode } from "../../supabase/functions/_shared/food";
import { Link } from "react-router-dom";
import { stockLinks, appointmentUrl } from "../data/workshop";
import { garageCategories, garageMatch } from "../lib/garage";
import {
  allPages,
  friendlyError,
  supabase,
  type Movement,
  type Product,
} from "../data/client";
import { profiles } from "../data/queries";
import {
  Empty,
  Loading,
  MonthPicker,
  Notice,
  PageTitle,
  useLoad,
} from "../components/ui";
import { currentMonth, local, monthBounds } from "../lib/time";

const kinds: Record<string, string> = {
  consume: "Verbruikt",
  add: "Toegevoegd",
  adjust: "Correctie",
  reverse: "Tegenboeking",
};
export function Stock({ admin = false }: { admin?: boolean }) {
  const [month, setMonth] = useState(currentMonth),
    [productFilter, setProductFilter] = useState(""),
    [personFilter, setPersonFilter] = useState("");
  const [action, setAction] = useState<{
    product: Product;
    kind: string;
    original?: Movement;
  } | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null),
    [feedback, setFeedback] = useState("");
  const [scanning, setScanning] = useState(false),
    [barcode, setBarcode] = useState(""),
    [scanKind, setScanKind] = useState("consume"),
    [search, setSearch] = useState(""),
    [scanError, setScanError] = useState(""),
    [categoryFilter, setCategoryFilter] = useState(""),
    [draft, setDraft] = useState<{ barcode: string } | null>(null);
  const state = useLoad(async () => {
    const { start, end } = monthBounds(month);
    const [products, movements, people, links] = await Promise.all([
      allPages<Product>((from, to) =>
        supabase
          .from("stock_products")
          .select("*")
          .order("name")
          .order("id")
          .range(from, to),
      ),
      allPages<Movement>((from, to) =>
        supabase
          .from("stock_movements")
          .select("*")
          .gte("created_at", start)
          .lt("created_at", end)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      admin ? profiles() : Promise.resolve([]),
      stockLinks(start, end),
    ]);
    const report = admin
      ? await allPages((from, to) =>
          supabase
            .rpc("stock_report", { p_month: `${month}-01` })
            .order("user_id")
            .order("product_id")
            .range(from, to),
        )
      : [];
    const garage = products.filter((p) =>
      Object.hasOwn(garageCategories, p.category),
    );
    const ids = new Set(garage.map((p) => p.id));
    return {
      products: garage,
      movements: movements.filter((m) => ids.has(m.product_id)),
      people,
      report: report.filter((r) => ids.has(r.product_id)),
      links,
    };
  }, [month, admin]);
  const closeScanner = useCallback(() => setScanning(false), []);
  const findBarcode = useCallback(
    (input: string) => {
      setScanning(false);
      setScanError("");
      setFeedback("");
      const code = normalizeBarcode(input);
      if (!code) {
        setScanError(
          "Voer een geldige EAN/UPC-barcode in (8, 12, 13 of 14 cijfers).",
        );
        return;
      }
      setBarcode(code);
      setEditing(null);
      setAction(null);
      setDraft(null);
      const product = state.data?.products.find((p) => p.barcode === code);
      if (product) {
        if (!product.is_active) {
          setScanError(
            "Dit product is inactief. Activeer het eerst via Bewerken.",
          );
          return;
        }
        setAction({ product, kind: scanKind });
        setFeedback(
          `${product.name} · ${garageCategories[product.category as keyof typeof garageCategories]}. Nog ${product.stock_quantity} ${product.unit} op voorraad.`,
        );
        return;
      }
      if (admin) {
        setDraft({ barcode: code });
        setEditing("new");
        setFeedback(
          "Nieuwe barcode. Vul het artikel en de garagecategorie in.",
        );
      } else
        setScanError(
          "Deze barcode is niet gekoppeld. Vraag een beheerder het artikel toe te voegen.",
        );
    },
    [state.data?.products, scanKind, admin],
  );
  const saved = () => {
    setAction(null);
    setEditing(null);
    setDraft(null);
    setFeedback("Opgeslagen. Het overzicht is bijgewerkt.");
    state.reload();
  };
  const names = new Map(state.data?.people.map((p) => [p.id, p.display_name]));
  const articles =
    state.data?.products.filter(
      (p) =>
        (!categoryFilter || p.category === categoryFilter) &&
        garageMatch(p, search),
    ) ?? [];
  const visible =
    state.data?.movements.filter(
      (m) =>
        (!productFilter || m.product_id === productFilter) &&
        (!personFilter || m.actor_id === personFilter),
    ) ?? [];
  return (
    <>
      <PageTitle
        title={admin ? "Voorraadbeheer" : "Garagevoorraad"}
        description={
          admin
            ? "Beheer fibres, stermodules, kabels, folie en andere werkplaatsartikelen."
            : "Boek materialen voor een klant via de afspraak. Kies hieronder los verbruik."
        }
      >
        {admin && (
          <Link className="button" to="/admin/purchasing">
            Minimumvoorraad en inkoop
          </Link>
        )}
        {admin && (
          <button
            className="primary"
            onClick={() => {
              setDraft(null);
              setEditing("new");
            }}
          >
            ＋ Artikel toevoegen
          </button>
        )}
      </PageTitle>
      <Notice>{feedback}</Notice>
      <Notice error>{state.error}</Notice>
      <section className="panel form-panel">
        <h2>Garageartikel scannen</h2>
        <form
          className="barcode-form"
          onSubmit={(e) => {
            e.preventDefault();
            void findBarcode(barcode);
          }}
        >
          <label>
            Actie
            <select
              value={scanKind}
              onChange={(e) => setScanKind(e.target.value)}
              disabled={scanning}
            >
              <option value="consume">Verbruiken</option>
              <option value="add">Aanvullen</option>
            </select>
          </label>
          <label>
            Barcode
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={24}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Scan of typ EAN/UPC"
            />
          </label>
          <button disabled={state.loading || Boolean(state.error) || scanning}>
            Opzoeken
          </button>
          <button
            type="button"
            className="primary"
            disabled={state.loading || Boolean(state.error) || scanning}
            onClick={() => {
              setScanError("");
              setFeedback("");
              setScanning(true);
            }}
          >
            Scan met camera
          </button>
        </form>
        <Notice error>{scanError}</Notice>
        <p className="fine">
          De scanner zoekt alleen in onze garagevoorraad. Heeft het artikel geen
          barcode? Zoek hieronder op naam of categorie.
        </p>
      </section>
      {scanning && (
        <BarcodeScanner onScan={findBarcode} onClose={closeScanner} />
      )}
      {action && (
        <MovementForm
          key={`${action.product.id}-${action.kind}-${action.original?.id ?? ""}`}
          {...action}
          onSaved={saved}
          onCancel={() => setAction(null)}
        />
      )}
      {editing && (
        <ProductForm
          key={editing === "new" ? `new-${draft?.barcode ?? ""}` : editing.id}
          product={editing === "new" ? null : editing}
          draft={draft}
          onSaved={saved}
          onCancel={() => setEditing(null)}
        />
      )}
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <>
            <div className="section-bar stock-categories">
              <h2>Artikelen ({articles.length})</h2>
              <input
                className="article-search"
                type="search"
                placeholder="Zoek fibres, module of kabel"
                aria-label="Zoek garageartikel"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="Voorraadcategorie"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">Alle categorieën</option>
                {Object.entries(garageCategories).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {!state.data.products.length ? (
              <Empty>
                Er zijn nog geen producten. De beheerder kan deze toevoegen.
              </Empty>
            ) : !articles.length ? (
              <Empty>
                Geen artikelen gevonden. Controleer je zoekterm of categorie.
              </Empty>
            ) : (
              <div className="product-grid">
                {articles.map((p) => (
                  <article
                    className={`product-card ${!p.is_active ? "inactive" : ""}`}
                    key={p.id}
                  >
                    <div className="product-top">
                      <span className="product-symbol">▤</span>
                      <span className="tag">
                        {p.is_active ? "Actief" : "Inactief"}
                      </span>
                    </div>
                    <h3>{p.name}</h3>
                    <p className="muted">
                      {garageCategories[
                        p.category as keyof typeof garageCategories
                      ] ?? "Nog indelen"}
                    </p>
                    {p.barcode && (
                      <small className="barcode-value">{p.barcode}</small>
                    )}
                    <div className="stock-number">
                      {p.stock_quantity.toLocaleString("nl-NL")}{" "}
                      <span>{p.unit}</span>
                    </div>
                    <div className="product-actions">
                      <div className="stock-reservations">
                        <strong>
                          {p.stock_quantity -
                            (state.data!.links.totals[p.id] || 0)}{" "}
                          vrij · {state.data!.links.totals[p.id] || 0}{" "}
                          gereserveerd
                        </strong>
                        {state
                          .data!.links.holds.filter(
                            (h) => h.product_id === p.id,
                          )
                          .map((h) => (
                            <Link key={h.id} to={appointmentUrl(h)}>
                              {local(h.starts).toFormat("dd-MM")} · {h.title} (
                              {h.quantity} {p.unit})
                            </Link>
                          ))}
                        <Link to="/agenda">Via afspraak boeken →</Link>
                      </div>
                      {p.is_active && (
                        <>
                          <button
                            disabled={
                              p.stock_quantity <=
                              (state.data!.links.totals[p.id] || 0)
                            }
                            onClick={() =>
                              setAction({ product: p, kind: "consume" })
                            }
                          >
                            − Los verbruik
                          </button>
                          <button
                            onClick={() =>
                              setAction({ product: p, kind: "add" })
                            }
                          >
                            ＋ Toevoegen
                          </button>
                        </>
                      )}
                      {admin && (
                        <>
                          <button
                            onClick={() =>
                              setAction({ product: p, kind: "adjust" })
                            }
                          >
                            Corrigeren
                          </button>
                          <button
                            onClick={() => {
                              setDraft(null);
                              setAction(null);
                              setEditing(p);
                            }}
                          >
                            Bewerken
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="section-bar">
              <h2>{admin ? "Alle mutaties" : "Mijn mutaties"}</h2>
              <MonthPicker month={month} onChange={setMonth} />
            </div>
            <div className="filters">
              <select
                aria-label="Productfilter"
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
              >
                <option value="">Alle producten</option>
                {state.data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {admin && (
                <select
                  aria-label="Persoonsfilter"
                  value={personFilter}
                  onChange={(e) => setPersonFilter(e.target.value)}
                >
                  <option value="">Alle teamleden</option>
                  {state.data.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <section className="panel">
              {!visible.length ? (
                <Empty>Geen mutaties in deze selectie.</Empty>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Datum</th>
                        {admin && <th>Uitvoerder</th>}
                        <th>Product</th>
                        <th>Type</th>
                        <th>Aantal</th>
                        <th>Opmerking</th>
                        {admin && <th>Actie</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((m) => (
                        <tr key={m.id}>
                          <td>{local(m.created_at).toFormat("dd-MM HH:mm")}</td>
                          {admin && <td>{names.get(m.actor_id)}</td>}
                          <td>{m.product_name_snapshot}</td>
                          <td>{kinds[m.kind]}</td>
                          <td>
                            {m.delta > 0 ? "+" : ""}
                            {m.delta}
                          </td>
                          <td>
                            {state.data!.links.links[m.id] ? (
                              <Link
                                to={appointmentUrl(
                                  state.data!.links.links[m.id],
                                )}
                              >
                                {state.data!.links.links[m.id].title} →
                              </Link>
                            ) : (
                              (m.notes ?? "-")
                            )}
                          </td>
                          {admin && (
                            <td>
                              {["consume", "add"].includes(m.kind) && (
                                <button
                                  onClick={() => {
                                    const product = state.data!.products.find(
                                      (p) => p.id === m.product_id,
                                    );
                                    if (product)
                                      setAction({
                                        product,
                                        kind: "reverse",
                                        original: m,
                                      });
                                  }}
                                >
                                  Tegenboeken
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            {admin && (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Maandverbruik per persoon</h2>
                    <p className="muted">
                      Tegenboekingen corrigeren de oorspronkelijke maand.
                      Correcties staan apart in het logboek hierboven.
                    </p>
                  </div>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Teamlid</th>
                        <th>Product</th>
                        <th>Verbruikt</th>
                        <th>Toegevoegd</th>
                        <th>Eenheid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.data.report
                        .filter(
                          (r) =>
                            (!productFilter ||
                              r.product_id === productFilter) &&
                            (!personFilter || r.user_id === personFilter),
                        )
                        .map((r) => (
                          <tr key={`${r.user_id}-${r.product_id}`}>
                            <td>{names.get(r.user_id)}</td>
                            <td>{r.product_name}</td>
                            <td>{r.consumed}</td>
                            <td>{r.added}</td>
                            <td>{r.unit}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  {!state.data.report.length && (
                    <Empty>
                      Nog geen verbruik of toevoegingen in deze maand.
                    </Empty>
                  )}
                </div>
              </section>
            )}
          </>
        )
      )}
      <p className="fine">
        Boek in de basiseenheid van het artikel, bijvoorbeeld per stuk of per
        centimeter folie. Mutaties worden niet verwijderd.
      </p>
    </>
  );
}
function MovementForm({
  product,
  kind,
  original,
  onSaved,
  onCancel,
}: {
  product: Product;
  kind: string;
  original?: Movement;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [quantity, setQuantity] = useState("1"),
    [notes, setNotes] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const number = Number(quantity),
      delta = original
        ? -original.delta
        : kind === "consume"
          ? -number
          : number;
    if (
      !Number.isSafeInteger(delta) ||
      !delta ||
      Math.abs(delta) > 100000 ||
      (kind !== "adjust" && !original && number <= 0)
    ) {
      setError("Voer een geldig geheel aantal in (maximaal 100.000).");
      return;
    }
    const args = {
      p_product: product.id,
      p_kind: kind,
      p_delta: delta,
      p_notes: notes.trim() || undefined,
      p_reverses: original?.id,
    };
    const key = JSON.stringify(args);
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    const { error } = await supabase.rpc("move_stock", {
      ...args,
      p_id: request.current.id,
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
    } else onSaved();
  }
  return (
    <form className="panel form-panel highlighted" onSubmit={submit}>
      <h2>
        {kinds[kind]} · {product.name}
      </h2>
      {original ? (
        <p>
          Tegenboeking van {original.delta} {product.unit}. De voorraad
          verandert met {-original.delta}. Het persoonlijke totaal wordt
          hersteld.
        </p>
      ) : (
        <label>
          {kind === "adjust"
            ? "Voorraadverschil (+ of −)"
            : `Aantal ${product.unit}`}
          <input
            type="number"
            required
            min={kind === "adjust" ? -100000 : 1}
            max={100000}
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
      )}
      <label>
        {kind === "adjust" || kind === "reverse"
          ? "Reden (verplicht)"
          : "Opmerking (optioneel)"}
        <textarea
          maxLength={500}
          required={kind === "adjust" || kind === "reverse"}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <Notice error>{error}</Notice>
      <div className="form-actions">
        <button className="primary" disabled={busy}>
          {busy ? "Opslaan…" : "Bevestigen"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Annuleren
        </button>
      </div>
    </form>
  );
}
function ProductForm({
  product,
  draft,
  onSaved,
  onCancel,
}: {
  product: Product | null;
  draft: { barcode: string } | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product?.name ?? ""),
    [unit, setUnit] = useState(product?.unit ?? "stuk"),
    [barcode, setBarcode] = useState(
      product ? (product.barcode ?? "") : (draft?.barcode ?? ""),
    ),
    [category, setCategory] = useState(product?.category ?? "material"),
    [active, setActive] = useState(product?.is_active ?? true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    if (barcode.trim() && !normalizeBarcode(barcode)) {
      setError("Deze barcode is ongeldig. Controleer alle cijfers.");
      setBusy(false);
      return;
    }
    const { error } = await supabase.rpc("save_stock_product", {
      p_id: product?.id ?? null!,
      p_name: name.trim(),
      p_unit: unit.trim(),
      p_active: active,
      p_barcode: barcode.trim() || null!,
      p_category: category,
      p_source: null!,
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
    } else onSaved();
  }
  return (
    <form className="panel form-panel highlighted" onSubmit={save}>
      <h2>{product ? "Artikel wijzigen" : "Nieuw artikel"}</h2>
      <div className="form-row">
        <label>
          Barcode
          <input
            inputMode="numeric"
            maxLength={24}
            value={barcode}
            onChange={(e) => {
              setBarcode(e.target.value);
            }}
            placeholder="EAN/UPC (optioneel)"
          />
        </label>
        <label>
          Categorie
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {Object.entries(garageCategories).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="form-row">
        <label>
          Naam
          <input
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Basiseenheid
          <input
            required
            maxLength={40}
            placeholder="Bijvoorbeeld stuk, set, cm of meter"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        Actief
      </label>
      <p className="fine">
        Beginvoorraad registreer je daarna via een correctie. De eenheid staat
        vast na de eerste mutatie.
      </p>
      <Notice error>{error}</Notice>
      <div className="form-actions">
        <button className="primary" disabled={busy}>
          {busy ? "Opslaan…" : "Artikel opslaan"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Annuleren
        </button>
      </div>
    </form>
  );
}
