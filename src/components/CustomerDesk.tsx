import { useState, type FormEvent } from "react";
import { message } from "../../supabase/functions/booking-services/mail";
import { Link } from "react-router-dom";
import { desk, connections, verifyMail } from "../data/bookings";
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
  const [testing, setTesting] = useState(false),
    [status, setStatus] = useState(""),
    [failed, setFailed] = useState(false);
  async function verify() {
    setTesting(true);
    setStatus("");
    try {
      const r = await verifyMail();
      setFailed(!r.verified);
      setStatus(
        r.verified
          ? "Verbinding met de mailserver bevestigd. Er is geen mail verzonden."
          : "Aanmelden bij de mailserver mislukt" +
              (r.smtpStatus ? " (" + r.smtpStatus + ")" : "") +
              (r.hint === "browser"
                ? ". Log via je browser in bij Google en controleer de beveiligingsmeldingen."
                : r.hint === "app_password"
                  ? ". Google vraagt om een appwachtwoord voor de inlogmailbox."
                  : ". Controleer de mailbox en het appwachtwoord."),
      );
    } catch (e) {
      setFailed(true);
      setStatus((e as Error).message);
    } finally {
      setTesting(false);
    }
  }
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
      {services.data?.mail && (
        <button
          type="button"
          className="text-button"
          disabled={testing}
          onClick={verify}
        >
          {testing ? "Controleren…" : "Mailverbinding testen zonder verzending"}
        </button>
      )}
      <Notice error={failed}>{status}</Notice>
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
      <h3>Klantherinneringen</h3>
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
                    ? "Aangeboden aan mailserver"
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
          <ReminderPreview event={e} />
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
              {q.status === "pending" && (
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

function ReminderPreview({ event: e }: { event: Shift }) {
  const [days, setDays] = useState<1 | 7 | null>(null);
  const example =
    days &&
    message({
      id: "preview",
      email: "preview@example.test",
      days,
      starts: e.starts,
      title: e.title,
      work: e.customer_work ?? "",
      token: "0".repeat(64),
    });
  return (
    <div className="ops-change">
      <div className="opline">
        {([7, 1] as const).map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={days === n}
            onClick={() => setDays(days === n ? null : n)}
          >
            {days === n
              ? "Voorbeeld sluiten"
              : n === 7
                ? "Voorbeeld weekmail"
                : "Voorbeeld dagmail"}
          </button>
        ))}
      </div>
      {example && (
        <>
          <strong>{example.subject}</strong>
          <small>
            Voorbeeld zonder actieve links. Er wordt geen e-mail verzonden.
          </small>
          <iframe
            className="reminder-preview"
            title="Voorbeeld klantmail"
            sandbox=""
            referrerPolicy="no-referrer"
            srcDoc={example.html.replace(/ href="[^"]*"/g, "")}
          />
        </>
      )}
    </div>
  );
}
