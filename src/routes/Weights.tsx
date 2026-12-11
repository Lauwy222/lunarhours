import { useState, type FormEvent } from "react";
import {
  categories,
  friendlyError,
  supabase,
  type Category,
  type Weights as WeightsRow,
} from "../data/client";
import { saveMonthlyWeights } from "../data/monthlyWeights";
import { entriesForMonth, profiles } from "../data/queries";
import {
  Loading,
  MonthPicker,
  Notice,
  PageTitle,
  useLoad,
} from "../components/ui";
import { currentMonth, duration } from "../lib/time";
import { allocate, euros, parseCents, summarize } from "../lib/report";

export function Weights() {
  const [month, setMonth] = useState(currentMonth);
  const state = useLoad(async () => {
    const [entries, people, settings] = await Promise.all([
      entriesForMonth(month),
      profiles(),
      supabase
        .from("monthly_weights")
        .select("*")
        .eq("month", `${month}-01`)
        .maybeSingle(),
    ]);
    if (settings.error) throw settings.error;
    return { report: summarize(entries, people), weights: settings.data };
  }, [month]);
  return (
    <>
      <PageTitle
        title="Een heldere verdeling"
        description="Werkelijke uren en een indicatieve verdeling volgens jullie maandafspraken."
      />
      <div className="section-bar">
        <h2>Maandafspraken</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      <Notice error>{state.error}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <WeightsForm
            key={month + (state.data.weights?.updated_at ?? "")}
            month={month}
            settings={state.data.weights}
            report={state.data.report}
            onSaved={state.reload}
          />
        )
      )}
    </>
  );
}
function WeightsForm({
  month,
  settings,
  report,
  onSaved,
}: {
  month: string;
  settings: WeightsRow | null;
  report: ReturnType<typeof summarize>;
  onSaved: () => void;
}) {
  const [customer, setCustomer] = useState(
      settings ? String(settings.customer_weight) : "",
    ),
    [internal, setInternal] = useState(
      settings ? String(settings.internal_weight) : "",
    ),
    [privateWeight, setPrivateWeight] = useState(
      settings ? String(settings.private_weight) : "",
    );
  const [pool, setPool] = useState(
      settings?.pool_cents != null
        ? (settings.pool_cents / 100).toFixed(2)
        : "",
    ),
    [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState(false),
    [error, setError] = useState("");
  const weighted = settings ? allocate(report.rows, settings) : null;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy || conflict) return;
    setError("");
    let cents;
    try {
      cents = parseCents(pool);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    if (
      ![customer, internal, privateWeight].every(
        (v) => /^\d+$/.test(v) && Number(v) <= 100,
      )
    ) {
      setError(
        "Kies voor iedere categorie een geheel percentage van 0 tot 100.",
      );
      return;
    }
    setBusy(true);
    const fields = {
      customer_weight: Number(customer),
      internal_weight: Number(internal),
      private_weight: Number(privateWeight),
      pool_cents: cents,
    };
    try {
      const result = await saveMonthlyWeights(supabase, month + "-01", settings?.updated_at ?? null, fields);
      if (result === "conflict") {
        setConflict(true);
        setError("De maandafspraken zijn ondertussen gewijzigd. Je invoer staat nog in dit formulier. Laad de opgeslagen afspraken om verder te werken.");
      } else {
        onSaved();
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <form className="panel form-panel" onSubmit={save}>
        <h2>Gewichten instellen</h2>
        <p className="muted">
          Vul de expliciet afgesproken gewichten in. Er gelden geen
          standaardgewichten.
        </p>
        <div className="form-row">
          <label>
            Klantwerk (%)
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              required
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
            />
          </label>
          <label>
            Intern bedrijfswerk (%)
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              required
              value={internal}
              onChange={(e) => setInternal(e.target.value)}
            />
          </label>
          <label>
            Privéwerk (%)
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              required
              value={privateWeight}
              onChange={(e) => setPrivateWeight(e.target.value)}
            />
          </label>
          <label>
            Te verdelen bedrag (€)
            <input
              inputMode="decimal"
              value={pool}
              onChange={(e) => setPool(e.target.value)}
              placeholder="Optioneel"
            />
          </label>
        </div>
        <Notice error>{error}</Notice>
        {conflict ? (
          <button type="button" className="primary" onClick={onSaved}>
            Opgeslagen afspraken laden
          </button>
        ) : (
          <button className="primary" disabled={busy}>
            {busy ? "Opslaan…" : "Maandafspraken opslaan"}
          </button>
        )}
      </form>
      {!settings ? (
        <>
          <Notice>
            Voor deze maand zijn geen gewichten opgeslagen. Er wordt nog geen
            gewogen verdeling berekend.
          </Notice>
          <section className="panel">
            <div className="panel-heading">
              <h2>Werkelijke uren</h2>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Teamlid</th>
                    <th>Gewerkt</th>
                    <th>Aandeel</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.name}</td>
                      <td>{duration(r.minutes)}</td>
                      <td>{r.share.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Indicatieve verdeling</h2>
              <p className="muted">
                Gebaseerd op opgeslagen afspraken:{" "}
                {Object.keys(categories)
                  .map(
                    (c) =>
                      `${categories[c as Category]} ${settings[`${c as Category}_weight`]}%`,
                  )
                  .join(" · ")}
              </p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Teamlid</th>
                  <th>Werkelijke uren</th>
                  <th>Aandeel</th>
                  <th>Gewogen uren</th>
                  <th>Gewogen aandeel</th>
                  <th>Indicatie</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => {
                  const w = weighted!.find((w) => w.id === r.id)!;
                  return (
                    <tr key={r.id}>
                      <td>{r.name}</td>
                      <td>{duration(r.minutes)}</td>
                      <td>{r.share.toFixed(1)}%</td>
                      <td>
                        {(w.weightedMinutes / 60).toLocaleString("nl-NL", {
                          maximumFractionDigits: 2,
                        })}{" "}
                        uur
                      </td>
                      <td>{w.share.toFixed(1)}%</td>
                      <td>
                        {w.cents === null
                          ? "Geen bedrag ingesteld"
                          : euros(w.cents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {weighted!.every((w) => w.units === 0n) && (
            <Notice>Geen gewogen uren: er wordt geen bedrag verdeeld.</Notice>
          )}
        </section>
      )}
      <p className="fine">
        Deze indicatie verandert bij correcties en is geen salarisberekening of
        betaalopdracht. Contractuele en wettelijke loonverplichtingen blijven
        gelden. Gebruik alleen vooraf afgesproken, rechtmatige interne
        afspraken.
      </p>
    </>
  );
}
