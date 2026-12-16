import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppointmentStock } from "../components/AppointmentStock";
import { TeamRequest } from "../components/TeamRequest";
import { CustomerDesk, PendingChanges } from "../components/CustomerDesk";
import { useAuth } from "../auth/AuthProvider";
import { Empty, Loading, Notice, PageTitle, useLoad } from "../components/ui";
import { EditShift, Respond } from "../components/ShiftForms";
import { profiles } from "../data/queries";
import { agendaAction, schedule } from "../data/agenda";
import { categories } from "../data/models";
import { today, local } from "../lib/time";
import {
  dateLabel,
  span,
  period,
  attending,
  mine,
  labels,
  kinds,
  type Shift,
  type View,
} from "../lib/agenda";
import "./agenda.css";

const views = { day: "Dag", week: "Week", month: "Maand" };
function ShiftCard({
  event: e,
  uid,
  admin,
  expanded,
  toggle,
  edit,
  cancel,
  refresh,
  busy,
}: {
  event: Shift;
  uid: string;
  admin: boolean;
  expanded: boolean;
  toggle: () => void;
  edit: () => void;
  cancel: () => void;
  refresh: (message?: string) => void;
  busy: boolean;
}) {
  const me = mine(e, uid),
    joined = attending(e);
  const past = Date.parse(e.ends) <= Date.now();
  const open = !e.cancelled && !e.completed;
  return (
    <article
      id={"shift-" + e.id}
      className={"panel shift-card" + (e.cancelled ? " cancelled" : "")}
    >
      <button
        className="shift-heading"
        aria-expanded={expanded}
        onClick={toggle}
      >
        <span className="shift-time">
          {local(e.starts).hasSame(local(e.ends), "day")
            ? ""
            : dateLabel(e.starts) + " · "}
          {span(e.starts, e.ends)}
        </span>
        <span className="shift-title">
          <strong>
            {(e.day_count ?? 1) > 1 &&
              "Dag " + e.day_number + " van " + e.day_count + " · "}
            {e.day_task || e.title}
          </strong>
          {e.day_task && <small>{e.title}</small>}
          <small>
            {[
              e.vehicle ||
                (e.customer_id
                  ? categories[e.category]
                  : e.customer || categories[e.category]),
              e.location,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
        <span className="shift-side">
          <span
            className={
              "shift-status " +
              (e.cancelled
                ? "no"
                : e.completed
                  ? "completed"
                  : (me?.status ?? ""))
            }
          >
            {e.cancelled
              ? "Geannuleerd"
              : e.completed
                ? "Afgerond"
                : me?.status === "pending" && !past
                  ? "Aanmelden"
                  : me
                    ? labels[me.status]
                    : "Beheer"}
          </span>
          {!e.cancelled && (
            <small>
              {joined.length} van {e.guests.length} aangemeld
            </small>
          )}
        </span>
        <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      {!e.cancelled && (
        <div className="shift-roster">
          <strong>Aangemeld</strong>
          {joined.length ? (
            <ul aria-label="Aangemelde collega's">
              {joined.map((g) => (
                <li key={g.user_id}>
                  <span>
                    {g.name}
                    {g.user_id === uid ? " (jij)" : ""}
                  </span>
                  <span>
                    {span(
                      g.available_from ?? e.starts,
                      g.available_to ?? e.ends,
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <span>Nog niemand</span>
          )}
        </div>
      )}
      {e.customer_id && (admin || !e.cancelled) && (
        <Link
          className="shift-customer"
          to={"/customers/" + e.customer_id + "?event=" + e.id}
        >
          {e.customer} <span>Bekijk klant en auto →</span>
        </Link>
      )}
      {expanded && (
        <div className="shift-detail">
          {e.customer_work && (
            <div className="crm-note">
              <strong>Toelichting voor de klant</strong>
              <p>{e.customer_work}</p>
            </div>
          )}
          {(e.day_count ?? 1) > 1 && e.visit_start && e.visit_end && (
            <div className="crm-note">
              <strong>Klantafspraak</strong> ·{" "}
              {dateLabel(e.visit_start, "ccc d LLL HH:mm")} tot{" "}
              {dateLabel(e.visit_end, "ccc d LLL HH:mm")}
              {admin && e.visit_parent && (
                <div>
                  <Link
                    to={
                      "/agenda?view=day&day=" +
                      local(e.visit_start).toISODate() +
                      "&shift=" +
                      e.visit_parent
                    }
                  >
                    Klantmails en afspraak bekijken →
                  </Link>
                </div>
              )}
            </div>
          )}
          {admin && e.customer_id && !e.cancelled && !e.visit_parent && (
            <CustomerDesk
              key={e.id + ":" + e.revision}
              event={e}
              refresh={() =>
                refresh(
                  "Wijzigingsverzoek verwerkt. Geef je beslissing door aan de klant.",
                )
              }
            />
          )}
          {e.customer_brief && (
            <div className="crm-note">
              <strong>Afgesproken met de klant</strong>
              <p>{e.customer_brief}</p>
            </div>
          )}
          {e.notes && <p className="shift-notes">{e.notes}</p>}
          <div className="shift-columns">
            <section>
              <h3>{open ? "Wie is er?" : "Laatste reacties"}</h3>
              {e.guests.map((g) => (
                <div className="guest-row" key={g.user_id}>
                  <span>
                    {g.name}
                    {g.user_id === uid ? " (jij)" : ""}
                    {e.owner_id === g.user_id && (
                      <small>Verantwoordelijke</small>
                    )}
                  </span>
                  <span className={"shift-status " + g.status}>
                    {labels[g.status]}
                  </span>
                  <strong>
                    {g.available_from && g.available_to
                      ? span(g.available_from, g.available_to)
                      : "—"}
                  </strong>
                </div>
              ))}
              {admin && open && !past && (
                <TeamRequest
                  key={e.id + ":" + e.revision}
                  event={e}
                  refresh={refresh}
                />
              )}
            </section>
            {open && me && !past && (
              <Respond
                key={e.id + ":" + e.revision}
                shift={e}
                guest={me}
                saved={() => refresh("Je beschikbaarheid is opgeslagen.")}
              />
            )}
          </div>
          {e.work_order_id
            ? (admin || !e.cancelled) && (
                <Link className="button" to={"/orders/" + e.work_order_id}>
                  Werkorder openen
                </Link>
              )
            : admin &&
              !e.cancelled &&
              (e.category === "internal" ||
                (e.customer_id && e.vehicle_id)) && (
                <Link
                  className="button"
                  state={{ title: e.title, owner: e.owner_id }}
                  to={
                    "/orders/new?" +
                    new URLSearchParams({
                      event: e.id,
                      customer: e.customer_id ?? "",
                      vehicle: e.vehicle_id ?? "",
                      category: e.category,
                    })
                  }
                >
                  Werkorder aanmaken
                </Link>
              )}
          <AppointmentStock shift={e} admin={admin} />
          {admin && !e.cancelled && e.customer_id && e.work_order_id && (
            <VisitActions
              key={e.id + ":" + e.revision}
              shift={e}
              refresh={refresh}
            />
          )}
          {admin && open && (
            <div className="shift-buttons shift-admin">
              <button disabled={busy} onClick={edit}>
                {e.visit_parent
                  ? "Werkdag wijzigen"
                  : e.customer_id
                    ? "Werkzaamheden wijzigen"
                    : "Wijzigen"}
              </button>
              <button disabled={busy} className="danger" onClick={cancel}>
                {e.visit_parent
                  ? "Werkdag annuleren"
                  : (e.day_count ?? 1) > 1
                    ? "Alle werkdagen annuleren"
                    : "Afspraak annuleren"}
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function VisitActions({
  shift,
  refresh,
}: {
  shift: Shift;
  refresh: (message?: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState("");
  const reopen = !!shift.completed;
  const tasks = shift.unfinished_tasks ?? 0;
  const partial =
    !shift.visit_closed && (shift.day_number ?? 1) < (shift.day_count ?? 1);
  const action = partial
    ? reopen
      ? "Werkdag heropenen"
      : "Werkdag afronden"
    : reopen
      ? "Afspraak heropenen"
      : "Afspraak afronden";
  async function save() {
    if (saving) return;
    setSaving(true);
    setIssue("");
    try {
      await agendaAction(reopen ? "reopen" : "finish", {
        id: shift.id,
        revision: shift.revision,
        work_order_id: shift.work_order_id,
        order_revision: shift.order_revision,
      });
      refresh(
        partial
          ? reopen
            ? "Werkdag heropend."
            : "Werkdag afgerond. De werkorder blijft open."
          : reopen
            ? "Afspraak heropend. De werkorder staat weer op Bezig."
            : "Afspraak en werkorder afgerond.",
      );
    } catch (error) {
      setIssue((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  if (!reopen && Date.parse(shift.starts) > Date.now()) return null;
  return (
    <section className="visit-actions" aria-label="Klantbezoek">
      <div>
        <strong>
          {partial
            ? reopen
              ? "Werkdag afgerond"
              : "Werkdag afronden"
            : reopen
              ? "Klantbezoek afgerond"
              : "Klantbezoek afronden"}
        </strong>
        <p>
          {partial
            ? "Dit geldt alleen voor deze werkdag. De andere werkdagen en de werkorder blijven open."
            : reopen
              ? "De werkorder is gesloten. Heropen de afspraak om verder te werken."
              : "Controleer de uren en het materiaalverbruik. Je sluit ook de werkorder. Er wordt geen factuur verstuurd."}
        </p>
        {!partial && !reopen && tasks > 0 && (
          <p className="visit-warning">
            {tasks === 1
              ? "Er staat nog 1 taak open."
              : "Er staan nog " + tasks + " taken open."}{" "}
            Je kunt deze na heropening weer aanpassen.
          </p>
        )}
        <Notice error>{issue}</Notice>
      </div>
      {confirming ? (
        <div className="shift-buttons">
          <strong>
            {partial
              ? action + "?"
              : reopen
                ? "Weer op Bezig zetten?"
                : "Afspraak en werkorder afsluiten?"}
          </strong>
          <button
            className="primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Opslaan…" : reopen ? "Ja, heropenen" : "Ja, afronden"}
          </button>
          <button
            disabled={saving}
            onClick={() => {
              setConfirming(false);
              setIssue("");
            }}
          >
            Terug
          </button>
        </div>
      ) : (
        <button
          className={reopen ? "" : "primary"}
          onClick={() => setConfirming(true)}
        >
          {action}
        </button>
      )}
    </section>
  );
}

export function Agenda() {
  const { profile } = useAuth();
  const admin = profile!.role === "admin",
    uid = profile!.id;
  const [params, setParams] = useSearchParams();
  const day = params.get("day") || today();
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(day) && local(day).isValid ? day : today();
  const view: View =
    params.get("view") === "day"
      ? "day"
      : params.get("view") === "month"
        ? "month"
        : "week";
  const selected = params.get("shift") || "";
  const { begin, end, from, until } = period(date, view);
  const [editor, setEditor] = useState<Shift | "new" | null>(() =>
    admin &&
    (params.has("new") || params.has("customer") || params.has("order"))
      ? "new"
      : null,
  );
  const [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(""),
    [error, setError] = useState("");
  const state = useLoad(async () => {
    const [data, team] = await Promise.all([
      schedule(from, until),
      admin ? profiles() : Promise.resolve([]),
    ]);
    return { ...data, team: team.filter((p) => p.is_active) };
  }, [from, until, uid, admin]);
  const data = state.data;
  const active = data?.events.filter((e) => !e.cancelled) ?? [];
  const heading =
    view === "month"
      ? begin.setLocale("nl").toFormat("LLLL yyyy")
      : view === "day"
        ? dateLabel(from, "cccc d LLLL yyyy")
        : dateLabel(from, "d LLL") +
          " – " +
          end.minus({ days: 1 }).setLocale("nl").toFormat("d LLL yyyy");
  function navigate(d: string, v: View, id = "", replace = false) {
    setParams({ day: d, view: v, ...(id ? { shift: id } : {}) }, { replace });
    setError("");
    setFeedback("");
    setEditor(null);
  }
  useEffect(() => {
    if (selected && !state.loading && !editor)
      document
        .getElementById("shift-" + selected)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [selected, state.loading, editor]);
  function refresh(message = "") {
    setFeedback(message);
    setError("");
    state.reload();
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function cancel(e: Shift) {
    if (
      !window.confirm(
        e.visit_parent
          ? "Alleen deze werkdag annuleren? Controleer daarna de ophaaltijd en informeer de klant."
          : (e.day_count ?? 1) > 1
            ? "Deze afspraak met alle werkdagen en de werkorder annuleren? De herinneringen stoppen."
            : "Afspraak ‘" +
              e.title +
              "' annuleren? Alle genodigden zien de annulering. Een open klantwerkorder wordt ook geannuleerd en herinneringen stoppen.",
      )
    )
      return;
    void run(async () => {
      await agendaAction("cancel", { id: e.id, revision: e.revision });
      refresh("Afspraak geannuleerd.");
    });
  }
  function saved(d: string, id: string) {
    navigate(d, view, id);
    refresh(
      editor === "new"
        ? "Afspraak ingepland. Reserveer hieronder de benodigde materialen."
        : "Afspraak bijgewerkt.",
    );
  }
  const dates = Array.from(
    { length: Math.round(end.diff(begin, "days").days) },
    (_, i) => begin.plus({ days: i }),
  );
  const groups = dates.map((d, i) => ({
    d,
    events:
      data?.events.filter(
        (e) =>
          local(e.starts).hasSame(d, "day") ||
          (i === 0 && Date.parse(e.starts) < begin.toMillis()),
      ) ?? [],
  }));
  return (
    <div className="agenda-page">
      <PageTitle
        title="Agenda"
        description={
          admin
            ? "Plan klanten en bekijk wie er wanneer kan zijn."
            : "Open een shift en geef door wanneer je kunt helpen."
        }
      >
        {admin && !editor && (
          <button
            className="primary"
            disabled={!data || state.loading}
            onClick={() => setEditor("new")}
          >
            + Afspraak inplannen
          </button>
        )}
      </PageTitle>
      <Notice error>{error || state.error}</Notice>
      <Notice>{feedback}</Notice>
      {admin && !editor && !state.loading && <PendingChanges />}
      {editor && data ? (
        <EditShift
          shift={editor === "new" ? undefined : editor}
          initialCustomer={params.get("customer")}
          initialVehicle={params.get("vehicle")}
          initialOrder={params.get("order")}
          day={date}
          people={data.team}
          close={() => navigate(date, view, selected, true)}
          saved={saved}
        />
      ) : (
        <>
          {data?.notices.length ? (
            <details key={data.notices[0].id} className="panel agenda-inbox">
              <summary>
                Meldingen · {data.notices.length}
                {data.notices.length === 50 ? "+" : ""} ongelezen
              </summary>
              {data.notices.map((n) => (
                <div className="agenda-line" key={n.id}>
                  <span>
                    <strong>{kinds[n.kind]}</strong>
                    {n.title && " · " + n.title} ·{" "}
                    {dateLabel(n.starts, "d LLL HH:mm")}
                  </span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await agendaAction("read", { id: n.id });
                        if (n.kind !== "removed")
                          navigate(
                            local(n.starts).toISODate()!,
                            "day",
                            n.event_id,
                          );
                        refresh();
                      })
                    }
                  >
                    {n.kind === "removed" ? "Gelezen" : "Bekijken"}
                  </button>
                </div>
              ))}
            </details>
          ) : null}
          <div className="agenda-line agenda-controls">
            <div className="shift-buttons">
              {(Object.keys(views) as View[]).map((v) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => navigate(date, v)}
                >
                  {views[v]}
                </button>
              ))}
            </div>
            <div className="shift-buttons">
              <button onClick={() => navigate(today(), view)}>Vandaag</button>
              <input
                aria-label="Ga naar datum"
                type="date"
                value={date}
                onChange={(e) =>
                  e.target.value && navigate(e.target.value, view)
                }
              />
              <button
                aria-label="Agenda vernieuwen"
                title="Agenda vernieuwen"
                disabled={state.loading}
                onClick={() => refresh()}
              >
                ↻
              </button>
            </div>
          </div>
          <div className="agenda-line period-header">
            <button
              aria-label="Vorige periode"
              onClick={() =>
                navigate(
                  local(date)
                    .minus({ [view]: 1 })
                    .toISODate()!,
                  view,
                )
              }
            >
              ‹
            </button>
            <h2>{heading}</h2>
            <button
              aria-label="Volgende periode"
              onClick={() =>
                navigate(
                  local(date)
                    .plus({ [view]: 1 })
                    .toISODate()!,
                  view,
                )
              }
            >
              ›
            </button>
          </div>
          {state.loading ? (
            <Loading />
          ) : (
            data && (
              <>
                {view !== "day" && (
                  <div className="calendar-strip">
                    {["ma", "di", "wo", "do", "vr", "za", "zo"].map((s) => (
                      <small key={s}>{s}</small>
                    ))}
                    {groups.map(({ d, events }, i) => {
                      const iso = d.toISODate()!;
                      const n = active.filter(
                        (e) =>
                          local(e.starts).startOf("day") <= d &&
                          local(e.ends) > d,
                      ).length;
                      return (
                        <button
                          key={iso}
                          className={
                            (iso === today() ? "is-today " : "") +
                            (events.length ? "has-events " : "") +
                            (i === 0 ? "first-day weekday-" + d.weekday : "")
                          }
                          aria-label={
                            dateLabel(iso, "d LLLL") + ", " + n + " shifts"
                          }
                          onClick={() => navigate(iso, "day")}
                        >
                          <strong>{d.day}</strong>
                          <small>
                            {n || " "}
                            {n > 0 && (
                              <span>{n === 1 ? " shift" : " shifts"}</span>
                            )}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                )}
                {!data.events.length ? (
                  <Empty>Geen afspraken in deze periode.</Empty>
                ) : (
                  groups
                    .filter((group) => group.events.length)
                    .map(({ d, events }) => (
                      <section key={d.toISODate()} className="shift-group">
                        <h2>{d.setLocale("nl").toFormat("cccc d LLLL")}</h2>
                        {events.map((e) => (
                          <ShiftCard
                            key={e.id}
                            event={e}
                            uid={uid}
                            admin={admin}
                            busy={busy}
                            expanded={selected === e.id}
                            toggle={() =>
                              navigate(
                                date,
                                view,
                                selected === e.id ? "" : e.id,
                                true,
                              )
                            }
                            edit={() => {
                              setEditor(e);
                              setFeedback("");
                              window.scrollTo(0, 0);
                            }}
                            cancel={() => cancel(e)}
                            refresh={refresh}
                          />
                        ))}
                      </section>
                    ))
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
