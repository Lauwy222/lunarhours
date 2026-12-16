import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { dateLabel, type Shift } from "../lib/agenda";
import { supplies, bookMaterial } from "../data/workshop";
import { Notice, useLoad } from "./ui";

export function AppointmentStock({
  shift,
  admin,
}: {
  shift: Shift;
  admin: boolean;
}) {
  const { data, loading, error, reload } = useLoad(
    () => supplies(shift.id),
    [shift.id, shift.revision],
  );
  const [product, setProduct] = useState("");
  const [mode, setMode] = useState<"reserve" | "consume">(
    admin ? "reserve" : "consume",
  );
  const [qty, setQty] = useState("1");
  const [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(""),
    [issue, setIssue] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const item = data?.items.find((i) => i.id === product);
  const held = data?.items.filter((i) => i.held > 0) ?? [];
  function select(id: string, action = mode) {
    const i = data?.items.find((i) => i.id === id);
    setProduct(id);
    setQty(String(i?.held || 1));
    setMode(action);
    setFeedback("");
    setIssue("");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!item || busy) return;
    const quantity = Number(qty);
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      quantity > item.free + item.held ||
      (!quantity && mode === "consume")
    ) {
      setIssue("Controleer het aantal en de vrije voorraad.");
      return;
    }
    if (
      mode === "consume" &&
      !window.confirm(
        quantity +
          " " +
          item.unit +
          " " +
          item.name +
          " afboeken voor " +
          shift.title +
          "?" +
          (item.held > quantity
            ? " De rest van deze reservering komt vrij."
            : ""),
      )
    )
      return;
    const args = {
      event_id: shift.id,
      revision: shift.revision,
      product_id: item.id,
      quantity,
      expected: item.held,
    };
    // A lost response can leave the reservation released. Reuse the movement ID on retry.
    const key = JSON.stringify([mode, shift.id, item.id, quantity]);
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setIssue("");
    setFeedback("");
    try {
      await bookMaterial(mode, { ...args, request_id: request.current.id });
      request.current = null;
      setProduct("");
      setQty("1");
      setFeedback(
        mode === "consume"
          ? "Verbruik geboekt. De reservering voor dit artikel is afgehandeld."
          : quantity
            ? "Reservering opgeslagen."
            : "Reservering vrijgegeven.",
      );
      reload();
    } catch (e) {
      setIssue((e as Error).message);
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="job-stock">
      <div className="agenda-line">
        <h3>Materialen en onderdelen</h3>
        <Link to={admin ? "/admin/stock" : "/stock"}>Naar voorraad →</Link>
      </div>
      <Notice error>{issue || error}</Notice>
      <Notice>{feedback}</Notice>
      {loading ? (
        <p>Voorraad laden…</p>
      ) : (
        data && (
          <>
            {held.map((i) => (
              <div className="agenda-line job-line" key={i.id}>
                <span>
                  <strong>{i.name}</strong> · {i.held} {i.unit} gereserveerd
                </span>
                <div className="crm-actions">
                  {admin && (
                    <button
                      disabled={busy}
                      onClick={() => select(i.id, "reserve")}
                    >
                      Aanpassen
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => select(i.id, "consume")}
                  >
                    Verbruik boeken
                  </button>
                </div>
              </div>
            ))}
            {shift.completed && !data.usage.length && (
              <p className="muted">Geen materiaalverbruik geboekt.</p>
            )}
            {!held.length && !shift.cancelled && !shift.completed && (
              <p className="muted">Geen reserveringen voor deze afspraak.</p>
            )}
            {!shift.cancelled &&
              !shift.completed &&
              (data.items.length ? (
                <form onSubmit={save}>
                  <fieldset disabled={busy}>
                    <div className="crm-fields">
                      {admin && (
                        <label>
                          Actie
                          <select
                            value={mode}
                            onChange={(e) =>
                              select(product, e.target.value as typeof mode)
                            }
                          >
                            <option value="reserve">
                              Reserveren of wijzigen
                            </option>
                            <option value="consume">Werkelijk verbruik</option>
                          </select>
                        </label>
                      )}
                      <label>
                        Artikel
                        <select
                          required
                          value={product}
                          onChange={(e) => select(e.target.value)}
                        >
                          <option value="">Kies materiaal of onderdeel</option>
                          {data.items.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name} · {i.free} {i.unit} vrij
                              {i.held ? " + " + i.held + " apart" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      {item && (
                        <label>
                          {mode === "reserve"
                            ? "Totaal te reserveren"
                            : "Werkelijk gebruikt"}{" "}
                          ({item.unit})
                          <input
                            type="number"
                            step={1}
                            required
                            value={qty}
                            min={mode === "reserve" && item.held ? 0 : 1}
                            max={Math.min(100000, item.free + item.held)}
                            onChange={(e) => setQty(e.target.value)}
                          />
                        </label>
                      )}
                    </div>
                    {item && (
                      <p className="muted">
                        {item.free} {item.unit} vrij · {item.held} voor deze
                        afspraak.{" "}
                        {mode === "reserve"
                          ? "De fysieke voorraad blijft gelijk."
                          : "Het ongebruikte deel van deze reservering komt vrij."}
                      </p>
                    )}
                    <div className="crm-actions">
                      <button className="primary" disabled={!item || busy}>
                        {mode === "reserve"
                          ? "Reservering opslaan"
                          : "Verbruik boeken"}
                      </button>
                      {item && item.held > 0 && mode === "reserve" && (
                        <button type="button" onClick={() => setQty("0")}>
                          Aantal op nul zetten
                        </button>
                      )}
                    </div>
                  </fieldset>
                </form>
              ) : (
                <p>
                  Voeg via Voorraadbeheer een garageartikel toe, bijvoorbeeld
                  fibres of folie.
                </p>
              ))}
            {data.usage.length > 0 && (
              <>
                <h4>Werkelijk verbruik</h4>
                {data.usage.map((u) => (
                  <div key={u.id} className="agenda-line job-line">
                    <span>
                      {u.name} · {u.quantity} {u.unit}{" "}
                      {u.reversed && " · Tegengeboekt"}
                    </span>
                    <small>
                      {u.actor} · {dateLabel(u.created, "d LLL yyyy HH:mm")}
                    </small>
                  </div>
                ))}
              </>
            )}
          </>
        )
      )}
    </section>
  );
}
