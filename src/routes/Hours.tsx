import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import {
  categories,
  type Category,
  type Entry,
  type Profile,
} from "../data/client";
import { entriesForMonth, profiles } from "../data/queries";
import {
  Empty,
  Loading,
  MonthPicker,
  Notice,
  PageTitle,
  Stat,
  useLoad,
} from "../components/ui";
import { currentMonth, duration, local, minutes } from "../lib/time";
import { summarize } from "../lib/report";
import { downloadCsv, entriesCsv } from "../lib/csv";
import { PersonalWeek } from "../components/PersonalWeek";
import { Clock } from "../components/Clock";

export function EntryTable({
  entries,
  people,
  showPerson = false,
}: {
  entries: Entry[];
  people: Profile[];
  showPerson?: boolean;
}) {
  const names = new Map(people.map((p) => [p.id, p.display_name]));
  if (!entries.length)
    return (
      <Empty>
        Geen registraties voor deze selectie. Voeg je eerste werkmoment toe.
      </Empty>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Dag & tijd</th>
            {showPerson && <th>Teamlid</th>}
            <th>Werkzaamheden</th>
            <th>Categorie</th>
            <th>Duur</th>
            <th>
              <span className="sr-only">Acties</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td>
                <strong>{local(e.started_at).toFormat("dd MMM yyyy")}</strong>
                <small>
                  {local(e.started_at).toFormat("HH:mm")} –{" "}
                  {local(e.ended_at).toISODate() !==
                  local(e.started_at).toISODate()
                    ? "24:00"
                    : local(e.ended_at).toFormat("HH:mm")}
                </small>
                <small className="muted">
                  UTC{local(e.started_at).toFormat("ZZ")}
                  {local(e.started_at).offset !== local(e.ended_at).offset &&
                    ` → UTC${local(e.ended_at).toFormat("ZZ")}`}
                </small>
              </td>
              {showPerson && (
                <td>{names.get(e.user_id) ?? "Onbekend teamlid"}</td>
              )}
              <td className="description">
                <strong>{e.description}</strong>
                {e.customer_reference && <small>{e.customer_reference}</small>}
                {e.notes && <small className="muted">{e.notes}</small>}
              </td>
              <td>
                <span className={`tag ${e.category}`}>
                  {categories[e.category as Category]}
                </span>
              </td>
              <td className="nowrap">
                {duration(minutes(e.started_at, e.ended_at))}
              </td>
              <td>
                <Link className="table-link" to={`/entries/new?copy=${e.id}`}>
                  Kopiëren
                </Link>{" "}
                <Link className="table-link" to={`/entries/${e.id}/edit`}>
                  Wijzigen ↗
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Hours({ all = false }: { all?: boolean }) {
  const [version, setVersion] = useState(0);
  const { profile } = useAuth();
  const [month, setMonth] = useState(currentMonth),
    [person, setPerson] = useState(""),
    [category, setCategory] = useState("");
  const state = useLoad(async () => {
    const [entries, people] = await Promise.all([
      entriesForMonth(month, all ? undefined : profile!.id),
      all ? profiles() : Promise.resolve([profile!]),
    ]);
    return { entries, people };
  }, [month, all, profile!.id]);
  const report = state.data
    ? summarize(state.data.entries, state.data.people)
    : null;
  const visible =
    state.data?.entries.filter(
      (e) =>
        (!person || e.user_id === person) &&
        (!category || e.category === category),
    ) ?? [];
  const totals = { customer: 0, internal: 0, private: 0 };
  report?.rows.forEach((r) => {
    for (const c of Object.keys(totals) as Category[])
      totals[c] += r.byCategory[c];
  });
  return (
    <>
      <PageTitle
        title={all ? "Alle uren" : "Mijn uren"}
        description={
          all
            ? "Alle werkmomenten van het team. Controleer, corrigeer en exporteer."
            : `Goed bezig, ${profile!.display_name.split(" ")[0]}. Hier houd je jouw werk bij.`
        }
      >
        <Link className="button primary" to="/entries/new">
          ＋ Werkmoment toevoegen
        </Link>
      </PageTitle>
      {!all && (
        <>
          <Clock
            saved={() => {
              setVersion((v) => v + 1);
              state.reload();
            }}
          />
          <PersonalWeek key={version} user={profile!.id} />
        </>
      )}
      <div className="section-bar">
        <h2>{all ? "Registraties" : "Jouw maandoverzicht"}</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      <Notice error>{state.error}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data &&
        report && (
          <>
            <div className="stats">
              <Stat
                label={all ? "Teamuren · ongefilterd" : "Gewerkte tijd"}
                value={duration(report.total)}
                note="Alle werkcategorieën"
              />
              <Stat
                label={all ? "Actieve werkers" : "Werkdagen"}
                value={all ? report.workers : (report.rows[0]?.days ?? 0)}
                note="In deze kalendermaand"
              />
              <Stat label="Klantwerk" value={duration(totals.customer)} />
              <Stat
                label="Intern / privé"
                value={`${duration(totals.internal)} / ${duration(totals.private)}`}
              />
            </div>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Werkmomenten</h2>
                  <p className="muted">
                    {visible.length} registraties in deze selectie
                  </p>
                </div>
                <div className="filters">
                  {all && (
                    <select
                      aria-label="Teamlid filter"
                      value={person}
                      onChange={(e) => setPerson(e.target.value)}
                    >
                      <option value="">Alle teamleden</option>
                      {state.data.people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    aria-label="Categoriefilter"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">Alle categorieën</option>
                    {Object.entries(categories).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                  {all && (
                    <button
                      onClick={() =>
                        downloadCsv(
                          entriesCsv(visible, state.data!.people),
                          `lunarhrs-${month}.csv`,
                        )
                      }
                    >
                      ↓ CSV
                    </button>
                  )}
                </div>
              </div>
              <EntryTable
                entries={visible}
                people={state.data.people}
                showPerson={all}
              />
            </section>
            <p className="fine">
              Pauze gehad? Registreer losse werkmomenten. Je uren blijven
              corrigeerbaar.
            </p>
          </>
        )
      )}
    </>
  );
}
export function Team() {
  const [month, setMonth] = useState(currentMonth);
  const state = useLoad(
    async () => summarize(await entriesForMonth(month), await profiles()),
    [month],
  );
  return (
    <>
      <PageTitle
        title="Samen aan het werk."
        description="De bijdrage van ieder teamlid, op basis van alle geregistreerde uren."
      />
      <div className="section-bar">
        <h2>Teamoverzicht</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      <Notice error>{state.error}</Notice>
      {state.loading ? (
        <Loading />
      ) : (
        state.data && (
          <>
            <div className="stats three">
              <Stat
                label="Totale teamuren"
                value={duration(state.data.total)}
                note="Inclusief admin en historische uren"
              />
              <Stat
                label="Actieve werkers"
                value={state.data.workers}
                note="Teamleden met gewerkte uren"
              />
              <Stat
                label="Werkmomenten bekijken"
                value={<Link to="/admin/entries">Alle uren ↗</Link>}
              />
            </div>
            <section className="panel">
              <div className="panel-heading">
                <h2>Ieders bijdrage</h2>
                <span className="muted">Ongewogen uren · volledige maand</span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Teamlid</th>
                      <th>Gewerkt</th>
                      <th>Dagen</th>
                      <th>Klant</th>
                      <th>Intern</th>
                      <th>Privé</th>
                      <th>Aandeel</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <strong>{r.name}</strong>
                        </td>
                        <td>{duration(r.minutes)}</td>
                        <td>{r.days}</td>
                        <td>{duration(r.byCategory.customer)}</td>
                        <td>{duration(r.byCategory.internal)}</td>
                        <td>{duration(r.byCategory.private)}</td>
                        <td>
                          <div className="share">
                            <meter min="0" max="100" value={r.share} />
                            <span>{r.share.toFixed(1).replace(".", ",")}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Totaal</th>
                      <td>{duration(state.data.total)}</td>
                      <td>—</td>
                      {(["customer", "internal", "private"] as Category[]).map(
                        (c) => (
                          <td key={c}>
                            {duration(
                              state.data!.rows.reduce(
                                (s, r) => s + r.byCategory[c],
                                0,
                              ),
                            )}
                          </td>
                        ),
                      )}
                      <td>{state.data.total ? "100%" : "0%"}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
            <p className="fine">
              Het urenaandeel is geen productiviteits- of eigendomspercentage.
              Afrondingen kunnen samen iets afwijken van 100%.
            </p>
          </>
        )
      )}
    </>
  );
}
