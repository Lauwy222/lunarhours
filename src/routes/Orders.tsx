import { useState, type FormEvent } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { PageTitle, Loading, Empty, Notice, useLoad } from "../components/ui";
import { CustomerPicker } from "../components/CustomerPicker";
import { OrderPhotos } from "../components/OrderPhotos";
import { OrderDocuments } from "../components/OrderDocuments";
import { PriceLookup } from "../components/Moneybird";
import { profiles } from "../data/queries";
import { AssignPeople, TaskTemplates } from "../components/TaskTemplates";
import { appointmentUrl } from "../data/workshop";
import {
  cents,
  canTick,
  priorities,
  type Task,
  closed,
  euros,
  findOrders,
  order,
  orders,
  saveOrder,
  statuses,
  type Order,
  type Status,
} from "../data/orders";
import { dateLabel } from "../lib/agenda";
import { duration, today } from "../lib/time";
import "./orders.css";

const formatDate = (s: string) => s.split("-").reverse().join("-");
function StatusTag({ value }: { value: Status }) {
  return <span className={"job-status " + value}>{statuses[value]}</span>;
}
export function Orders() {
  const { id } = useParams();
  const admin = useAuth().profile?.role === "admin";
  if (!id) return <Directory admin={admin} />;
  if (id === "new")
    return admin ? (
      <Editor />
    ) : (
      <Notice error>Alleen beheerders kunnen werkorders aanmaken.</Notice>
    );
  return <Detail key={id} id={id} admin={admin} />;
}
function Directory({ admin }: { admin: boolean }) {
  const { data, error, loading } = useLoad(() => orders(), []);
  const [search, query] = useState(""),
    [filter, setFilter] = useState("open");
  const rows = findOrders(data ?? [], search, filter);
  const active = data?.filter((o) => !closed(o.status)) ?? [];
  const late = active.filter((o) => o.due && o.due < today());
  return (
    <>
      <PageTitle
        title="Werkorders"
        description={
          admin
            ? "Volg de werkzaamheden per auto of intern project."
            : "Je eigen projecten en opdrachten waarvoor je bent uitgenodigd."
        }
      >
        {admin && (
          <Link className="button primary" to="/agenda?new=1">
            + Afspraak en werkorder
          </Link>
        )}
      </PageTitle>
      <Notice error>{error}</Notice>
      {loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <div className="job-stats">
              {[
                ["Open", active.length],
                ["Bezig", active.filter((o) => o.status === "working").length],
                ["Deadline verstreken", late.length],
              ].map(([label, count]) => (
                <div key={label} className="panel">
                  <span>{label}</span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
            <div className="job-tools">
              <input
                type="search"
                aria-label="Zoek werkorder"
                placeholder="Nummer, klant, kenteken of taak"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              <select
                aria-label="Filter op status"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="open">Open werkorders</option>
                <option value="all">Alle statussen</option>
                {Object.entries(statuses).map(([v, n]) => (
                  <option key={v} value={v}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <section className="panel job-list">
              {!rows.length && (
                <Empty>
                  {!data.length
                    ? admin
                      ? "Maak je eerste werkorder aan voor een klant of een interne klus."
                      : "Er zijn nog geen werkorders aan jou gekoppeld."
                    : "Geen werkorders bij deze selectie."}
                </Empty>
              )}
              {rows.map((o) => (
                <Link className="job-row" key={o.id} to={"/orders/" + o.id}>
                  <div>
                    <small>{o.number}</small>
                    <strong>{o.title}</strong>
                    <span>
                      {[o.customer, o.car].filter(Boolean).join(" · ") ||
                        "Intern project"}
                    </span>
                  </div>
                  <div>
                    <StatusTag value={o.status} />
                    <span>{o.owner}</span>
                  </div>
                  <div>
                    <small>Deadline</small>
                    <span
                      className={
                        o.due && o.due < today() && !closed(o.status)
                          ? "late"
                          : ""
                      }
                    >
                      {o.due ? formatDate(o.due) : "Geen datum"}
                    </span>
                  </div>
                  <div>
                    <small>Gewerkt / begroot</small>
                    <span>
                      {duration(o.actual)} /{" "}
                      {o.planned_minutes ? duration(o.planned_minutes) : "–"}
                    </span>
                  </div>
                </Link>
              ))}
            </section>
          </>
        )
      )}
    </>
  );
}
function Editor({ job, close }: { job?: Order; close?: () => void }) {
  const [params] = useSearchParams(),
    nav = useNavigate();
  const { profile } = useAuth();
  const team = useLoad(profiles, []);
  const [internal, setInternal] = useState(
    job ? !job.customer_id : params.get("category") === "internal",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const eventId = job ? null : params.get("event");
  const { state } = useLocation();
  const defaults = eventId ? state : null;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const field = (k: string) => String(form.get(k) ?? "").trim();
    setError("");
    try {
      if (
        !field("title") ||
        (!job && !internal && (!field("customer_id") || !field("vehicle_id")))
      )
        throw new Error(
          "Vul de titel in en kies voor klantwerk een klant en auto.",
        );
      if (
        job &&
        closed(field("status") as Status) &&
        !closed(job.status) &&
        job.events.some((e) => !e.cancelled) &&
        !window.confirm(
          job.customer_id && field("status") === "done"
            ? "Hiermee rond je ook de klantafspraak in de agenda af. Doorgaan?"
            : "De gekoppelde afspraken blijven staan. Controleer ze apart in de agenda. Werkorder afsluiten?",
        )
      )
        return;
      setBusy(true);
      const id = await saveOrder(job ? "update" : "create", {
        id: job?.id,
        revision: job?.revision,
        customer_id:
          job?.customer_id ?? (internal ? null : field("customer_id")),
        vehicle_id: job?.vehicle_id ?? (internal ? null : field("vehicle_id")),
        event_id: eventId,
        title: field("title"),
        scope: field("scope"),
        status: field("status"),
        owner_id: field("owner"),
        planned_minutes:
          Math.round(Number(field("hours")) * 60) + Number(field("minutes")),
        due: field("due") || null,
        sale_cents: cents(field("sale")),
        material_cents: cents(field("materials")),
      });
      if (job) close?.();
      else nav("/orders/" + id, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title={job ? "Werkorder bewerken" : "Nieuwe werkorder"}
        description={
          job
            ? job.number
            : eventId
              ? "Bij het opslaan krijgen genodigden van deze afspraak toegang tot de werkorder en de foto's."
              : "Het werkordernummer wordt bij het opslaan toegekend."
        }
      />
      <form className="panel form-panel job-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          {job ? (
            <strong>
              {[job.customer, job.car].filter(Boolean).join(" · ") ||
                "Intern project"}
            </strong>
          ) : (
            <>
              <label>
                Soort werk
                <select
                  value={internal ? "internal" : "customer"}
                  disabled={!!eventId}
                  onChange={(e) => setInternal(e.target.value === "internal")}
                >
                  <option value="customer">Klant en voertuig</option>
                  <option value="internal">Intern project</option>
                </select>
              </label>
              {!internal && (
                <CustomerPicker
                  forOrder
                  initialCustomer={params.get("customer")}
                  initialVehicle={params.get("vehicle")}
                />
              )}
            </>
          )}
          <label>
            {job?.customer_id
              ? "Werkzaamheden · zichtbaar voor de klant"
              : "Werkzaamheden"}
            <input
              name="title"
              required
              maxLength={120}
              defaultValue={job?.title ?? defaults?.title}
              placeholder="Bijv. Sterrenhemel met 1.100 sterren"
            />
          </label>
          <label>
            Interne afspraken en werkinstructies
            <textarea
              name="scope"
              maxLength={job?.customer_id && job.events.length ? 2000 : 4000}
              rows={4}
              defaultValue={job?.scope}
              placeholder="Wat gaan we doen? Welke details zijn belangrijk voor de montage?"
            />
          </label>
          <div className="crm-fields">
            <label>
              Status
              <select
                name="status"
                defaultValue={job?.status ?? (eventId ? "planned" : "draft")}
              >
                {Object.entries(statuses)
                  .filter(([id]) => job || !closed(id as Status))
                  .map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
              </select>
            </label>
            {team.data && (
              <label>
                Verantwoordelijke
                <select
                  name="owner"
                  defaultValue={
                    job?.owner_id ??
                    team.data.find(
                      (p) => p.is_active && p.id === defaults?.owner,
                    )?.id ??
                    profile?.id
                  }
                  required
                >
                  {team.data
                    .filter((p) => p.is_active || p.id === job?.owner_id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name}
                        {!p.is_active ? " (inactief)" : ""}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Deadline
              <input name="due" type="date" defaultValue={job?.due ?? ""} />
            </label>
            <label>
              Begrote teamtijd
              <span className="job-budget">
                <input
                  type="number"
                  aria-label="Uren"
                  name="hours"
                  defaultValue={Math.floor((job?.planned_minutes ?? 0) / 60)}
                  min={0}
                  max={10000}
                />
                u
                <input
                  type="number"
                  aria-label="Minuten"
                  name="minutes"
                  min={0}
                  max={59}
                  defaultValue={(job?.planned_minutes ?? 0) % 60}
                />
                min
              </span>
            </label>
          </div>
          <h3>Bedragen · alleen voor beheerders</h3>
          {job && <PriceLookup id={job.id} customer={job.customer} />}
          <div className="crm-fields">
            <label>
              Verkoopprijs (€)
              <input
                name="sale"
                inputMode="decimal"
                defaultValue={
                  job?.sale_cents != null ? job.sale_cents / 100 : ""
                }
              />
            </label>
            <label>
              Materiaalkosten (€)
              <input
                name="materials"
                inputMode="decimal"
                defaultValue={
                  job?.material_cents != null ? job.material_cents / 100 : ""
                }
              />
            </label>
          </div>
          <p className="fine">
            Controleer bij Financiën per bedrag of de btw is inbegrepen. Er
            wordt geen factuur verstuurd.
          </p>
          <Notice error>{error || team.error}</Notice>
          <div className="crm-actions">
            <button disabled={busy || !team.data} className="primary">
              {busy ? "Opslaan…" : "Werkorder opslaan"}
            </button>
            <button
              type="button"
              onClick={() => (close ? close() : nav("/orders"))}
            >
              Annuleren
            </button>
          </div>
        </fieldset>
      </form>
    </>
  );
}

const actionNames: Record<string, string> = {
  create: "Aangemaakt",
  apply_template: "Checklist toegevoegd",
  update: "Bijgewerkt",
  task: "Taak toegevoegd",
  assign: "Taak of toewijzing bijgewerkt",
  toggle: "Taak afgevinkt of heropend",
  remove: "Taak verwijderd",
  link: "Afspraak gekoppeld",
};
function Detail({ id, admin }: { id: string; admin: boolean }) {
  const { data: job, error, loading, reload } = useLoad(() => order(id), [id]);
  const [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [issue, setIssue] = useState("");
  const [event, setEvent] = useState("");
  const viewer = useAuth().profile?.id;
  const people = useLoad(
    () => (admin ? profiles() : Promise.resolve([])),
    [admin],
  );
  function taskForm(t?: Task, index?: number) {
    return (
      <form
        className="opgrid"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const field = (k: string) => String(form.get(k) ?? "").trim();
          if (field("label"))
            void change(index == null ? "task" : "assign", {
              ...(index == null ? {} : { index }),
              label: field("label"),
              assignees: form.getAll("assignee").map(String),
              priority: field("priority"),
              due: field("due"),
              notes: field("notes"),
            });
        }}
      >
        <label>
          Taak
          <input
            aria-label={t ? "Taak bewerken" : "Nieuwe taak"}
            name="label"
            required
            maxLength={200}
            placeholder="Bijv. Hemel demonteren"
            defaultValue={t?.label}
          />
        </label>
        <AssignPeople people={people.data ?? []} task={t} />
        <label>
          Prioriteit
          <select name="priority" defaultValue={t?.priority ?? "normal"}>
            {Object.entries(priorities).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Deadline
          <input name="due" type="date" defaultValue={t?.due ?? ""} />
        </label>
        <label>
          Omschrijving
          <input name="notes" maxLength={1000} defaultValue={t?.notes} />
        </label>
        <button disabled={busy || people.loading || !!people.error}>
          {t ? "Taak opslaan" : "+ Taak"}
        </button>
      </form>
    );
  }
  async function change(
    action: "task" | "assign" | "toggle" | "remove" | "link" | "apply_template",
    extra: Record<string, string | number | string[]>,
  ) {
    if (!job || busy) return;
    setBusy(true);
    setIssue("");
    try {
      await saveOrder(action, { id, revision: job.revision, ...extra });

      if (action === "link") setEvent("");
      reload();
    } catch (e) {
      setIssue((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (error || !job)
    return (
      <>
        <Notice error>Werkorder niet gevonden of geen toegang.</Notice>
        <Link to="/orders">Naar werkorders</Link>
      </>
    );
  if (admin && edit)
    return (
      <Editor
        job={job}
        close={() => {
          setEdit(false);
          reload();
        }}
      />
    );
  const finished = closed(job.status);
  const agenda = new URLSearchParams({ order: id });
  if (job.customer_id && job.vehicle_id) {
    agenda.set("customer", job.customer_id);
    agenda.set("vehicle", job.vehicle_id);
  }
  const done = job.tasks.filter((t) => t.done).length;
  return (
    <div className="job-page">
      <div className="crm-actions">
        <Link to="/orders">← Werkorders</Link>
        <StatusTag value={job.status} />
      </div>
      <PageTitle
        eyebrow={job.number}
        title={job.title}
        description={
          [job.customer, job.car].filter(Boolean).join(" · ") ||
          "Intern project"
        }
      >
        <div className="crm-actions">
          {admin && job.customer_id && (
            <Link className="button" to={"/customers/" + job.customer_id}>
              Klantdossier
            </Link>
          )}
          {admin && <button onClick={() => setEdit(true)}>Bewerken</button>}
          {!finished && (
            <Link className="button primary" to={"/entries/new?order=" + id}>
              + Uren boeken
            </Link>
          )}
        </div>
      </PageTitle>
      <div className="job-stats">
        {[
          ["Verantwoordelijke", job.owner],
          ["Deadline", job.due ? formatDate(job.due) : "Geen datum"],
          [
            "Gewerkt / begroot",
            duration(job.actual) +
              " / " +
              (job.planned_minutes ? duration(job.planned_minutes) : "–"),
          ],
        ].map(([k, v]) => (
          <div className="panel" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {job.scope && <p className="crm-note">{job.scope}</p>}
      {issue && (
        <>
          <Notice error>{issue}</Notice>
          <button
            onClick={() => {
              setIssue("");
              reload();
            }}
          >
            Vernieuwen
          </button>
        </>
      )}
      <div className="job-columns">
        <section className="panel crm-block">
          <div className="job-title">
            <h2>Checklist</h2>
            <strong>
              {done} / {job.tasks.length}
            </strong>
          </div>
          {job.tasks.length > 0 && (
            <progress
              value={done}
              max={job.tasks.length}
              aria-label="Afgeronde taken"
            />
          )}
          {admin && !finished && people.data && (
            <TaskTemplates
              key={job.id}
              tasks={job.tasks}
              people={people.data}
              busy={busy}
              apply={(steps, assignees) =>
                void change("apply_template", { steps, assignees })
              }
            />
          )}
          {!job.tasks.length && <p className="muted">Nog geen taken.</p>}
          {job.tasks.map((t, index) => (
            <div key={index} className="taskline">
              <div className="job-task">
                <label>
                  <input
                    disabled={
                      busy || finished || (!admin && !canTick(t, viewer))
                    }
                    type="checkbox"
                    checked={t.done}
                    onChange={() => void change("toggle", { index })}
                  />
                  <span>{t.label}</span>
                </label>
                {admin && !finished && (
                  <button
                    className="text-button"
                    disabled={busy}
                    aria-label={"Verwijder " + t.label}
                    onClick={() => {
                      if (window.confirm("Taak verwijderen?"))
                        void change("remove", { index });
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
              <small>
                {t.person || "Hele werkorderteam"} ·{" "}
                {priorities[t.priority ?? "normal"]} ·{" "}
                {t.due || "Geen deadline"}
              </small>
              {t.notes && <p>{t.notes}</p>}
              {admin && !finished && (
                <details>
                  <summary>Toewijzen of wijzigen</summary>
                  {taskForm(t, index)}
                </details>
              )}
            </div>
          ))}
          {admin && !finished && (
            <>
              <Notice error>{people.error}</Notice>
              <small>
                Met een taak geef je het teamlid toegang tot de werkorder en
                foto's. Bedragen blijven privé voor beheerders.
              </small>
              {taskForm()}
            </>
          )}
        </section>
        <section className="panel crm-block">
          <h2>{admin ? "Geboekte uren" : "Mijn geboekte uren"}</h2>
          {!job.hours.length && (
            <p className="muted">Nog geen werkmomenten gekoppeld.</p>
          )}
          {job.hours.map((h) => (
            <Link
              className="job-hours"
              key={h.id}
              to={"/entries/" + h.id + "/edit"}
            >
              <span>
                {h.name}
                <small>{dateLabel(h.started, "d LLL yyyy · HH:mm")}</small>
              </span>
              <b>{duration(h.minutes)}</b>
            </Link>
          ))}
          {job.planned_minutes > 0 && (
            <p className="fine">
              {job.planned_minutes >= job.actual
                ? duration(job.planned_minutes - job.actual) +
                  " resterend voor het team"
                : duration(job.actual - job.planned_minutes) +
                  " boven de begroting"}
            </p>
          )}
        </section>
      </div>
      <section className="panel crm-block">
        <div className="job-title">
          <h2>Afspraken en materialen</h2>
          {admin &&
            !finished &&
            job.customer_id &&
            job.events
              .filter((e) => !e.cancelled && !e.visit_parent)
              .map((e) => (
                <Link className="button" key={e.id} to={appointmentUrl(e)}>
                  Werkdagen beheren →
                </Link>
              ))}
          {admin &&
            !finished &&
            (!job.customer_id || !job.events.some((e) => !e.cancelled)) && (
              <Link className="button" to={"/agenda?" + agenda}>
                + Afspraak inplannen
              </Link>
            )}
        </div>
        {!job.events.length && (
          <p className="muted">Geen gekoppelde afspraken zichtbaar.</p>
        )}
        {job.events.map((e) => (
          <div className="job-event" key={e.id}>
            <Link to={appointmentUrl(e)}>
              <strong>
                {dateLabel(e.starts, "ccc d LLL yyyy · HH:mm")}
                {e.ends && " – " + dateLabel(e.ends, "HH:mm")} ·{" "}
                {e.day_task || e.title}
                {e.day_finished && !e.cancelled && " · Afgerond"}
                {e.cancelled ? " · Geannuleerd" : ""} →
              </strong>
              {e.customer_work && <small>{e.customer_work}</small>}
            </Link>
            <p>Uitgenodigd · {e.team.join(", ")}</p>
            {e.held.length > 0 && (
              <p>
                Gereserveerd ·{" "}
                {e.held
                  .map((h) => h.qty + " " + h.unit + " " + h.name)
                  .join(", ")}
              </p>
            )}
            {e.used.length > 0 && (
              <p>
                Verbruikt ·{" "}
                {e.used
                  .map((h) => h.qty + " " + h.unit + " " + h.name)
                  .join(", ")}
              </p>
            )}
            {!e.used.length && !e.held.length && !e.cancelled && !finished && (
              <small>Open de afspraak om materialen te boeken.</small>
            )}
          </div>
        ))}
        {admin && !finished && !!job.available?.length && (
          <form
            className="job-tools"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                window.confirm(
                  "Deze afspraak koppelen? Genodigden krijgen toegang tot de werkorder en de foto's.",
                )
              )
                void change("link", { event_id: event });
            }}
          >
            <select
              required
              aria-label="Bestaande afspraak"
              value={event}
              onChange={(e) => setEvent(e.target.value)}
            >
              <option value="">Kies bestaande afspraak</option>
              {job.available.map((e) => (
                <option key={e.id} value={e.id}>
                  {dateLabel(e.starts, "d LLL yyyy HH:mm")} · {e.title}
                </option>
              ))}
            </select>
            <button disabled={busy}>Afspraak koppelen</button>
          </form>
        )}
      </section>
      <OrderPhotos id={job.id} admin={admin} closed={finished} />
      {admin && <OrderDocuments key={job.id} job={job} reload={reload} />}
      {admin && (
        <>
          <section className="panel crm-block">
            <h2>Bedragen</h2>
            <Link className="table-link" to={"/admin/finance?order=" + job.id}>
              Bekijk kosten en winst
            </Link>
            <div className="job-stats">
              {[
                ["Verkoopprijs", job.sale_cents],
                ["Materiaalkosten", job.material_cents],
                [
                  "Verschil invoerbedragen",
                  job.sale_cents != null && job.material_cents != null
                    ? job.sale_cents - job.material_cents
                    : null,
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <strong>{typeof v === "number" ? euros(v) : "–"}</strong>
                </div>
              ))}
            </div>
            <small>
              Alleen voor beheerders. Dit verschil houdt geen rekening met btw,
              arbeid of overige kosten. Stel de btw-basis en kosten in via
              Financiën.
            </small>
          </section>
          <details className="panel crm-block">
            <summary>Wijzigingshistorie</summary>
            {job.history?.map((h) => (
              <p key={h.id}>
                {dateLabel(h.created, "d LLL yyyy HH:mm")} · {h.actor} ·{" "}
                {actionNames[h.action]} {h.status && " · " + statuses[h.status]}
              </p>
            ))}
          </details>
        </>
      )}
    </div>
  );
}
