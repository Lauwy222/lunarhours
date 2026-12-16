import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { desk, connections, sendBooking } from "../data/bookings";
import { appointmentUrl, type Appointment } from "../data/workshop";
import { local } from "../lib/time";
import { dateLabel, type Shift } from "../lib/agenda";
import { Notice, useLoad } from "./ui";

type Detail = {
  email: string;
  deliveries: { days: number; created: string; status: string }[];
  requests: {
    id: string;
    message: string;
    created: string;
    status: "accepted" | "declined" | "pending";
  }[];
};
export function PendingChanges() {
  const pending = useLoad(
    () => desk<(Appointment & { customer: string })[]>("pending"),
    [],
  );
  const services = useLoad(connections, []);
  return (
    <>
      {pending.error && (
        <Notice error>
          Wijzigingsverzoeken konden niet worden geladen.{" "}
          <button type="button" onClick={pending.reload}>
            Opnieuw laden
          </button>
        </Notice>
      )}
      {services.error ? (
        <Notice error>Klantmail kan niet worden gecontroleerd.</Notice>
      ) : (
        services.data &&
        !services.data.mail && (
          <Notice>
            Automatische klantmail wacht op de SMTP-instellingen. Je kunt wel
            afspraken inplannen.
          </Notice>
        )
      )}
      {!!pending.data?.length && (
        <section className="panel ops">
          <h2>Wijzigingsverzoeken · {pending.data.length}</h2>
          {pending.data.map((e) => (
            <Link className="table-link" key={e.id} to={appointmentUrl(e)}>
              {dateLabel(e.starts, "dd LLL HH:mm")} · {e.customer} · {e.title} →
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
export function CustomerDesk({
  event: e,
  refresh,
}: {
  event: Shift;
  refresh: () => void;
}) {
  const detail = useLoad(() => desk<Detail>("detail", { id: e.id }), [e.id]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const data = detail.data;
  const [notice, setNotice] = useState("");
  const period =
    dateLabel(e.starts, "cccc d LLLL yyyy HH:mm") +
    " – " +
    dateLabel(e.visit_end ?? e.ends, "cccc d LLLL yyyy HH:mm");
  async function send() {
    if (
      !data?.email ||
      busy ||
      !window.confirm(
        "Afspraakmail naar " +
          data.email +
          " versturen?\n" +
          e.title +
          "\n" +
          period +
          "\nDe geplande herinneringen blijven staan.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendBooking(e.id, e.revision, data.email, crypto.randomUUID());
      setNotice("Afspraakmail verzonden naar " + data.email + ".");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      detail.reload();
    }
  }
  async function review(request: string, form?: FormEvent<HTMLFormElement>) {
    form?.preventDefault();
    if (
      busy ||
      (!form &&
        !window.confirm(
          "Dit verzoek afwijzen? Neem zelf contact op met de klant.",
        ))
    )
      return;
    const f = form ? new FormData(form.currentTarget) : null;
    setBusy(true);
    setError("");
    try {
      await desk(form ? "accept" : "decline", {
        id: e.id,
        revision: e.revision,
        request,
        title: String(f?.get("title") ?? "").trim(),
        work: String(f?.get("work") ?? "").trim(),
      });
      window.dispatchEvent(new Event("agenda-update"));
      refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="crm-note ops-change">
      <div className="agenda-line">
        <h3>Klantmails</h3>
        {data && (
          <span
            className={
              "shift-status " +
              (data.deliveries.some((m) => m.status === "sent") ? "yes" : "")
            }
          >
            {data.deliveries.some((m) => m.status === "sent")
              ? "✓ Mail verstuurd"
              : "Nog geen mail bevestigd"}
          </span>
        )}
      </div>
      <Notice>{notice}</Notice>
      {detail.error && (
        <Notice error>
          De herinneringen en verzoeken voor deze afspraak konden niet worden
          geladen.{" "}
          <button type="button" onClick={detail.reload}>
            Opnieuw laden
          </button>
        </Notice>
      )}
      <Notice error>{error}</Notice>
      {data && (
        <>
          {e.reminders === false ? (
            <small>Uitgeschakeld voor deze afspraak</small>
          ) : !data.email ? (
            <Link to={"/customers/" + e.customer_id}>
              Voeg een e-mailadres toe om herinneringen te versturen →
            </Link>
          ) : (
            <strong>{data.email}</strong>
          )}
          {[7, 1].map((n) => {
            const day = local(e.starts)
              .minus({ days: n })
              .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
            const mail = data.deliveries.find((m) => m.days === n);
            return (
              <small key={n}>
                {n === 7 ? "Een week" : "Een dag"} vooraf ·{" "}
                {day.toFormat("dd-MM-yyyy HH:mm")} ·{" "}
                {mail
                  ? mail.status === "sent"
                    ? "✓ Verstuurd"
                    : mail.status === "uncertain"
                      ? "Controleer verzending"
                      : "In behandeling"
                  : day.toMillis() < Date.now()
                    ? "Niet verzonden"
                    : e.reminders === false || !data.email
                      ? "Niet ingepland"
                      : "Gepland"}
              </small>
            );
          })}
          <div className="agenda-line">
            <details className="mail-history">
              <summary>Mailgeschiedenis ({data.deliveries.length})</summary>
              {!data.deliveries.length && <p>Nog geen verzendpogingen.</p>}
              {[...data.deliveries]
                .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
                .map((m, index) => (
                  <p key={m.created + index}>
                    <strong>
                      {m.days === 7
                        ? "Weekmail"
                        : m.days === 1
                          ? "Dagmail"
                          : "Handmatig"}
                    </strong>{" "}
                    · {dateLabel(m.created, "dd-MM-yyyy HH:mm")} ·{" "}
                    {m.status === "sent"
                      ? "✓ Verstuurd"
                      : m.status === "uncertain" ||
                          Date.parse(m.created) < Date.now() - 120000
                        ? "Niet bevestigd"
                        : "In behandeling"}
                  </p>
                ))}
              <small>
                Een vinkje betekent dat de mailserver het bericht heeft
                geaccepteerd.
              </small>
            </details>
            {data.email &&
              e.reminders !== false &&
              !e.completed &&
              Date.parse(e.starts) > Date.now() && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send()}
                >
                  {data.deliveries.length
                    ? "Opnieuw versturen"
                    : "Afspraakmail versturen"}
                </button>
              )}
          </div>
          {data.requests.map((q) => (
            <article className="taskline" key={q.id}>
              <strong>
                Verzoek van {dateLabel(q.created, "d LLL HH:mm")} ·{" "}
                {
                  {
                    pending: "Open",
                    accepted: "Goedgekeurd",
                    declined: "Afgewezen",
                  }[q.status]
                }
              </strong>
              <p>{q.message}</p>
              {!e.completed && q.status === "pending" && (
                <form className="ops-change" onSubmit={(f) => review(q.id, f)}>
                  <label>
                    Definitieve werkzaamheden
                    <input
                      required
                      name="title"
                      defaultValue={e.title}
                      maxLength={120}
                    />
                  </label>
                  <label>
                    Toelichting voor de klant
                    <textarea
                      name="work"
                      defaultValue={e.customer_work}
                      maxLength={1600}
                      rows={3}
                    />
                  </label>
                  <small>
                    Pas de tekst zelf aan. Goedkeuren werkt de afspraak en
                    werkorder bij. Bevestig de beslissing zelf aan de klant.
                  </small>
                  <div className="opline">
                    <button className="primary" disabled={busy}>
                      Goedkeuren en opslaan
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => review(q.id)}
                    >
                      Afwijzen
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
