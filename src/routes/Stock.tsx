import { useRef, useState, type FormEvent } from "react";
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
  const state = useLoad(async () => {
    const { start, end } = monthBounds(month);
    const [products, movements, people] = await Promise.all([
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
    return { products, movements, people, report };
  }, [month, admin]);
  const saved = () => {
    setAction(null);
    setEditing(null);
    setFeedback("Opgeslagen. Het overzicht is bijgewerkt.");
    state.reload();
  };
  const names = new Map(state.data?.people.map((p) => [p.id, p.display_name]));
  const visible =
    state.data?.movements.filter(
      (m) =>
        (!productFilter || m.product_id === productFilter) &&
        (!personFilter || m.actor_id === personFilter),
    ) ?? [];
  return (
    <>
      <PageTitle
        title={admin ? "Voorraadbeheer" : "Verbruik & voorraad"}
        description={
          admin
            ? "Producten, correcties en verbruik per teamlid."
            : "Iets gepakt of aangevuld? Houd het hier bij."
        }
      >
        {admin && (
          <button className="primary" onClick={() => setEditing("new")}>
            ＋ Product toevoegen
          </button>
        )}
      </PageTitle>
      <Notice>{feedback}</Notice>
      <Notice error>{state.error}</Notice>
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
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          onSaved={saved}
          onCancel={() => setEditing(null)}
        />
      )}
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <>
            <div className="section-bar">
              <h2>In de werkplaats</h2>
              <span className="muted">Actuele voorraad</span>
            </div>
            {!state.data.products.length ? (
              <Empty>
                Er zijn nog geen producten. De beheerder kan deze toevoegen.
              </Empty>
            ) : (
              <div className="product-grid">
                {state.data.products.map((p) => (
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
                    <div className="stock-number">
                      {p.stock_quantity.toLocaleString("nl-NL")}{" "}
                      <span>{p.unit}</span>
                    </div>
                    <div className="product-actions">
                      {p.is_active && (
                        <>
                          <button
                            disabled={p.stock_quantity === 0}
                            onClick={() =>
                              setAction({ product: p, kind: "consume" })
                            }
                          >
                            − Verbruiken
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
                          <button onClick={() => setEditing(p)}>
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
                          <td>{m.notes ?? "—"}</td>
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
        Gebruik de basiseenheid: een tray met 24 blikjes registreer je als 24.
        Mutaties worden niet verwijderd.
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
  onSaved,
  onCancel,
}: {
  product: Product | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product?.name ?? ""),
    [unit, setUnit] = useState(product?.unit ?? ""),
    [active, setActive] = useState(product?.is_active ?? true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.rpc("manage_product", {
      p_id: product?.id ?? null!,
      p_name: name.trim(),
      p_unit: unit.trim(),
      p_active: active,
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
    } else onSaved();
  }
  return (
    <form className="panel form-panel highlighted" onSubmit={save}>
      <h2>{product ? "Product wijzigen" : "Nieuw product"}</h2>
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
            placeholder="Bijvoorbeeld blikje"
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
          {busy ? "Opslaan…" : "Product opslaan"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Annuleren
        </button>
      </div>
    </form>
  );
}
