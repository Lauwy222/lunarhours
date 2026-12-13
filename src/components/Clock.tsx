import { useState, useEffect } from "react";
import { categories, type Category } from "../data/models";
import { orders, closed } from "../data/orders";
import { operation } from "../data/operations";
import { local, minutes, duration } from "../lib/time";
import { Notice, useLoad } from "./ui";

type Session = {
  revision: string;
  started: string;
  running: string | null;
  spans: [string, string][];
  description: string;
  category: Category;
  work_order_id: string | null;
};
export function Clock({ saved }: { saved: () => void }) {
  const [category, setCategory] = useState<Category>("customer"),
    [order, setOrder] = useState(""),
    [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState("");
  const [now, setNow] = useState(Date.now);
  const state = useLoad(async () => {
    const value = await operation<{ now: string; clock: Session | null }>(
      "clock",
    );
    return { ...value, offset: Date.parse(value.now) - Date.now() };
  }, []);
  const jobs = useLoad(() => orders(), []);
  const clock = state.data?.clock;
  const server = now + (state.data?.offset ?? 0);
  const total = clock
    ? clock.spans.reduce((sum, [a, b]) => sum + minutes(a, b), 0) +
      (clock.running
        ? Math.max(0, Math.floor((server - Date.parse(clock.running)) / 60000))
        : 0)
    : 0;
  useEffect(() => {
    if (!clock) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [clock]);
  async function act(action: string) {
    if (busy || state.loading) return;
    if (
      action === "discard" &&
      !window.confirm(
        "Deze hele kloksessie en alle werkblokken zonder urenboeking verwijderen?",
      )
    )
      return;
    if (
      action === "stop" &&
      clock &&
      server - Date.parse(clock.started) > 43200000 &&
      !window.confirm(
        "Deze sessie staat al meer dan 12 uur open. " +
          duration(total) +
          " boeken? Controleer daarna je uren.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setResult("");
    try {
      await operation(action, {
        revision: clock?.revision,
        description: description.trim(),
        order: order || null,
        category,
      });
      if (action === "stop") {
        saved();
        setResult(
          "Uren opgeslagen. Je kunt de werkblokken in je overzicht corrigeren.",
        );
      }
      if (action === "stop" || action === "discard") {
        setDescription("");
        setOrder("");
        jobs.reload();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      state.reload();
      setNow(Date.now());
      setBusy(false);
    }
  }
  return (
    <section className="panel ops" id="prikklok">
      <div className="opline">
        <h2>Prikklok</h2>
        {clock && (
          <strong className="timer">
            {clock.running ? "Aan het werk" : "Gepauzeerd"} · {duration(total)}
          </strong>
        )}
      </div>
      <Notice error>{error || state.error}</Notice>
      <Notice error>{jobs.error}</Notice>
      {clock?.work_order_id &&
        jobs.data &&
        !jobs.data.some(
          (o) => o.id === clock.work_order_id && !closed(o.status),
        ) && (
          <Notice error>
            Deze werkorder is niet meer beschikbaar. Vraag de beheerder om
            toegang te herstellen voordat je uitklokt.
          </Notice>
        )}
      <Notice>{result}</Notice>
      {state.error && <button onClick={state.reload}>Opnieuw laden</button>}
      {state.loading ? (
        "Stand ophalen…"
      ) : clock ? (
        <>
          <div>
            <strong>{clock.description}</strong>
            {clock.spans.length > 0 && (
              <details>
                <summary>Werkblokken vóór pauzes</summary>
                {clock.spans.map(([start, end]) => (
                  <p key={start}>
                    {local(start).toFormat("dd MMM HH:mm")} –{" "}
                    {local(end).toFormat("dd MMM HH:mm")} ·{" "}
                    {duration(minutes(start, end))}
                  </p>
                ))}
              </details>
            )}
            <small>
              {categories[clock.category]} ·{" "}
              {jobs.data?.find((o) => o.id === clock.work_order_id)?.number}{" "}
              Gestart {local(clock.started).toFormat("dd MMM HH:mm")}
            </small>
          </div>
          {server - Date.parse(clock.started) > 43200000 && (
            <Notice error>
              Al meer dan 12 uur open. Vergeten uit te klokken? Controleer je
              eindtijd na het boeken.
            </Notice>
          )}
          <div className="opline">
            <button
              disabled={busy}
              onClick={() => act(clock.running ? "pause" : "resume")}
            >
              {clock.running ? "Pauzeren" : "Hervatten"}
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() => act("stop")}
            >
              Uitklokken en opslaan
            </button>
            <button
              disabled={busy}
              className="danger"
              onClick={() => act("discard")}
            >
              Sessie annuleren
            </button>
          </div>
        </>
      ) : (
        state.data && (
          <form
            className="opgrid"
            onSubmit={(e) => {
              e.preventDefault();
              void act("start");
            }}
          >
            <label>
              Categorie
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as Category);
                  setOrder("");
                }}
              >
                {Object.entries(categories).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {category !== "private" && (
              <label>
                Werkorder
                <select
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                >
                  <option value="">Zonder werkorder</option>
                  {jobs.data
                    ?.filter(
                      (o) =>
                        !closed(o.status) &&
                        !!o.customer_id === (category === "customer"),
                    )
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.number} · {o.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Werkzaamheden
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                maxLength={500}
                placeholder="Bijv. hemel demonteren"
              />
            </label>
            <button className="primary" disabled={busy || !description.trim()}>
              Inklokken
            </button>
          </form>
        )
      )}
      <small className="muted">
        Per minuut op servertijd. Pauzes tellen niet mee. Klok uit voor je van
        werk wisselt.
      </small>
    </section>
  );
}
