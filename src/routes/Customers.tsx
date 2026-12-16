import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { CustomerEditor } from "../components/CustomerEditor";
import { PageTitle, Notice, Empty, Loading, useLoad } from "../components/ui";
import {
  appointmentUrl,
  carName,
  customers,
  dossier,
  matches,
  saveRecord,
  type Vehicle,
} from "../data/workshop";
import { dateLabel, span } from "../lib/agenda";
import { roofs, vehicleOptions } from "../lib/vehicle";
import { orders } from "../data/orders";

export function Customers() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const event = params.get("event");
  return id ? (
    <CustomerPage key={id + event} id={id} event={event} />
  ) : (
    <Directory />
  );
}
function Directory() {
  const nav = useNavigate();
  const { data, loading, error } = useLoad(customers, []);
  const [search, setSearch] = useState(""),
    [archive, setArchive] = useState(false),
    [adding, setAdding] = useState(false);
  const rows =
    data?.filter((c) => c.archived === archive && matches(c, search)) ?? [];
  return (
    <>
      <PageTitle
        title="Klanten"
        description="Contactgegevens, auto’s en afspraken per klant."
      >
        <button className="primary" onClick={() => setAdding(true)}>
          + Nieuwe klant
        </button>
      </PageTitle>
      <div className="agenda-line crm-search">
        <input
          type="search"
          aria-label="Zoek klant of auto"
          placeholder="Zoek op naam, telefoon, e-mail, auto of kenteken"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button aria-pressed={archive} onClick={() => setArchive(!archive)}>
          {archive ? "Actieve klanten" : "Archief"}
        </button>
      </div>
      <Notice error>{error}</Notice>
      {loading ? (
        <Loading />
      ) : (
        <section className="panel crm-list">
          {!rows.length && (
            <Empty>
              {archive
                ? "Geen klanten in het archief voor deze selectie."
                : search
                  ? "Geen klant gevonden."
                  : "Voeg de eerste klant toe om een dossier te starten."}
            </Empty>
          )}
          {rows.map((c) => (
            <Link className="crm-row" key={c.id} to={"/customers/" + c.id}>
              <span>
                <strong>{c.name}</strong>
                <small>{c.company || "Particulier"}</small>
              </span>
              <span>
                {c.phone || "—"}
                <small>{c.email}</small>
              </span>
              <span>
                {c.vehicles
                  .filter((v) => !v.archived)
                  .map((v) => (
                    <small key={v.id}>{carName(v)}</small>
                  ))}
                {!c.vehicles.some((v) => !v.archived) && "Geen actieve auto"}
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </section>
      )}
      {adding && (
        <CustomerEditor
          kind="customer"
          close={() => setAdding(false)}
          saved={(id) => nav("/customers/" + id)}
        />
      )}
    </>
  );
}
function CustomerPage({ id, event }: { id: string; event: string | null }) {
  const admin = useAuth().profile?.role === "admin";
  const { data, loading, error, reload } = useLoad(
    () => dossier(id, event),
    [id, event],
  );
  const [edit, setEdit] = useState<"customer" | "new" | Vehicle | null>(null);
  const [busy, setBusy] = useState(false),
    [issue, setIssue] = useState("");
  const done = () => {
    setEdit(null);
    setIssue("");
    reload();
  };
  if (loading) return <Loading />;
  if (error || !data)
    return (
      <>
        <Notice error>
          Dit klantdossier kon niet worden geopend. Controleer je toegang of
          verbinding.
        </Notice>
        <Link to="/agenda">Terug naar de agenda</Link>
      </>
    );
  const { customer: c, vehicles, events } = data;
  const activeCars = vehicles.filter((v) => !v.archived).length;
  const plan = "/agenda?customer=" + id;
  const current = events.find((e) => e.id === event);
  async function archive(v?: Vehicle) {
    const item = v ?? c;
    if (
      !window.confirm(
        (item.archived ? "Herstellen" : "Archiveren") +
          "? De historie blijft behouden.",
      )
    )
      return;
    setBusy(true);
    setIssue("");
    try {
      await saveRecord(v ? "archive_vehicle" : "archive_customer", {
        customer_id: id,
        vehicle_id: v?.id,
        revision: item.revision,
      });
      done();
    } catch (e) {
      setIssue((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="crm-detail">
      <div className="crm-actions crm-back">
        {admin && <Link to="/customers">← Klanten</Link>}
        {current && (
          <Link to={appointmentUrl(current)}>Terug naar afspraak</Link>
        )}
      </div>
      <PageTitle
        eyebrow={c.archived ? "GEARCHIVEERD" : "KLANTDOSSIER"}
        title={c.name}
        description={c.company || "Particulier"}
      >
        {admin && !c.archived && (
          <Link className="button primary" to={plan}>
            + Afspraak inplannen
          </Link>
        )}
      </PageTitle>
      <Notice error>{issue}</Notice>
      <section className="panel crm-block">
        <div className="agenda-line">
          <h2>Contact</h2>
          {admin && (
            <div className="crm-actions">
              {!c.archived && (
                <button disabled={busy} onClick={() => setEdit("customer")}>
                  Klant bewerken
                </button>
              )}
              <button disabled={busy} onClick={() => void archive()}>
                {c.archived ? "Herstellen" : "Archiveren"}
              </button>
            </div>
          )}
        </div>
        <div className="crm-contact">
          {c.phone && (
            <a href={"tel:" + c.phone.replace(/[^0-9+]/g, "")}>{c.phone}</a>
          )}
          {c.email && <a href={"mailto:" + c.email}>{c.email}</a>}
          {!c.email && !c.phone && "Geen contactgegevens ingevuld."}
          {c.address && <span>{c.address}</span>}
        </div>
        {c.notes && <p className="crm-note">{c.notes}</p>}
      </section>
      <div className="agenda-line">
        <h2>Auto’s</h2>
        {admin && !c.archived && (
          <button onClick={() => setEdit("new")}>+ Auto toevoegen</button>
        )}
      </div>
      <div className="crm-cars">
        {!vehicles.length && <p>Geen auto gekoppeld.</p>}
        {vehicles.map((v) => (
          <article className="panel crm-block" key={v.id}>
            <div className="agenda-line">
              <h3>
                {v.make} {v.model}
                {v.archived ? " · Archief" : ""}
              </h3>
              {v.plate && <b className="plate">{v.plate}</b>}
            </div>
            <p>
              {[v.year, v.variant, v.body_type].filter(Boolean).join(" · ")}
            </p>
            <dl className="vehicle-spec">
              <div>
                <dt>Exterieur</dt>
                <dd>{v.color || "Onbekend"}</dd>
              </div>
              <div>
                <dt>Interieur</dt>
                <dd>{v.interior_color || "Onbekend"}</dd>
              </div>
              <div>
                <dt>Dak</dt>
                <dd>{roofs[v.roof]}</dd>
              </div>
              {v.first_registration && (
                <div>
                  <dt>Eerste toelating</dt>
                  <dd>{v.first_registration.split("-").reverse().join("-")}</dd>
                </div>
              )}
              {!!v.vehicle_options?.length && (
                <div>
                  <dt>Opties</dt>
                  <dd>
                    {v.vehicle_options.map((o) => vehicleOptions[o]).join(", ")}
                  </dd>
                </div>
              )}
              {v.rdw_variant && (
                <div>
                  <dt>RDW-variant</dt>
                  <dd>{v.rdw_variant}</dd>
                </div>
              )}
              {v.rdw_version && (
                <div>
                  <dt>RDW-uitvoering</dt>
                  <dd>{v.rdw_version}</dd>
                </div>
              )}
            </dl>
            {v.vin && <small>VIN {v.vin}</small>}
            {v.notes && <p className="crm-note">{v.notes}</p>}
            {admin && !c.archived && (
              <div className="crm-actions">
                {!v.archived && (
                  <>
                    <Link className="button" to={plan + "&vehicle=" + v.id}>
                      Inplannen
                    </Link>
                    <button onClick={() => setEdit(v)}>Bewerken</button>
                  </>
                )}
                {(v.archived || activeCars > 1) && (
                  <button disabled={busy} onClick={() => void archive(v)}>
                    {v.archived ? "Herstellen" : "Archiveren"}
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {admin && <CustomerOrders id={id} active={!c.archived} />}
      <h2>{admin ? "Alle afspraken" : "Jouw afspraak"}</h2>
      <section className="panel crm-list">
        {!events.length && <Empty>Nog geen afspraken.</Empty>}
        {events
          .filter((e) => !admin || !e.visit_parent)
          .map((e) => {
            const car = vehicles.find((v) => v.id === e.vehicle_id);
            return (
              <Link key={e.id} className="crm-row" to={appointmentUrl(e)}>
                <span>
                  <strong>{dateLabel(e.starts, "d LLL yyyy")}</strong>
                  <small>{span(e.starts, e.visit_end ?? e.ends)}</small>
                </span>
                <span>
                  {e.cancelled
                    ? "Geannuleerd · "
                    : (e.visit_closed ?? e.completed)
                      ? "Afgerond · "
                      : ""}
                  {e.title}
                  <small>{car && carName(car)}</small>
                </span>
                <span>{e.customer_brief}</span>
                <span>→</span>
              </Link>
            );
          })}
      </section>
      {edit === "customer" ? (
        <CustomerEditor
          kind="customer"
          record={c}
          saved={done}
          close={() => setEdit(null)}
        />
      ) : (
        edit && (
          <CustomerEditor
            kind="vehicle"
            customerId={id}
            record={edit === "new" ? undefined : edit}
            saved={done}
            close={() => setEdit(null)}
          />
        )
      )}
    </div>
  );
}
function CustomerOrders({ id, active }: { id: string; active: boolean }) {
  const { data, loading, error } = useLoad(() => orders(id), [id]);
  return (
    <section className="panel crm-block">
      <div className="agenda-line">
        <h2>Werkorders</h2>
        {active && (
          <Link className="button" to={"/agenda?customer=" + id}>
            + Afspraak en werkorder
          </Link>
        )}
      </div>
      <Notice error>{error}</Notice>
      {loading ? (
        <Loading />
      ) : data?.length === 0 ? (
        <p>Nog geen werkorders.</p>
      ) : (
        data?.map((r) => (
          <p key={r.id}>
            <Link to={"/orders/" + r.id}>
              {r.number} · {r.title} · {r.car}
            </Link>
          </p>
        ))
      )}
    </section>
  );
}
