import { useState } from "react";
import { Link } from "react-router-dom";
import {
  tasks,
  closed,
  saveOrder,
  priorities,
  assigned,
  canTick,
} from "../data/orders";
import { useAuth } from "../auth/AuthProvider";
import { PageTitle, Notice, Empty, Loading, useLoad } from "../components/ui";
import { today } from "../lib/time";

export default function Tasks() {
  const { profile } = useAuth();
  const state = useLoad(tasks, []);
  const admin = profile?.role === "admin";
  const [filter, setFilter] = useState("open"),
    [person, setPerson] = useState(profile!.id),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const people = new Map<string, string>([[profile!.id, "Mijn taken"]]);
  for (const task of state.data ?? [])
    assigned(task).forEach((id, i) => {
      if (id !== profile!.id)
        people.set(id, task.names?.[i] ?? task.person ?? "Teamlid");
    });
  const team = (state.data ?? []).filter(
    (t) =>
      person === "all" ||
      (person === "free" ? !assigned(t).length : assigned(t).includes(person)),
  );
  const done = team.filter((t) => t.done).length;
  const rows = team.filter(
    (t) =>
      filter === "all" ||
      (filter === "done"
        ? t.done
        : filter === "closed"
          ? closed(t.status)
          : !t.done &&
            !closed(t.status) &&
            (filter !== "late" || (t.due && t.due < today()))),
  );
  async function toggle(id: string, revision: number, index: number) {
    setBusy(true);
    setError("");
    try {
      await saveOrder("toggle", { id, revision, index });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      state.reload();
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        title={person === profile!.id ? "Mijn taken" : "Teamtaken"}
        description="Taken uit werkorders en interne projecten. Afvinken boekt geen uren."
      >
        <Link className="button" to="/orders">
          Werkorders
        </Link>
      </PageTitle>
      <section className="panel ops">
        <div className="opline">
          {admin && (
            <label>
              Toewijzing
              <select
                value={person}
                onChange={(e) => setPerson(e.target.value)}
              >
                <option value="all">Hele team</option>
                {[...people].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
                <option value="free">Niet toegewezen</option>
              </select>
            </label>
          )}
          <label>
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="open">Open</option>
              <option value="late">Te laat</option>
              <option value="done">Afgerond</option>
              <option value="closed">Gesloten werkorder</option>
              <option value="all">Alle taken</option>
            </select>
          </label>
          <span>
            {done} van {team.length} taken afgerond
          </span>
        </div>
        <progress
          aria-label="Voortgang alle taken in deze selectie"
          max={team.length || 1}
          value={done}
        />
        <Notice error>{state.error || error}</Notice>
        {state.loading ? (
          <Loading />
        ) : !rows.length ? (
          <Empty>Geen taken in deze selectie.</Empty>
        ) : (
          rows.map((t) => (
            <article className="taskline" key={t.id + t.index}>
              <label className="opcheck">
                <input
                  type="checkbox"
                  checked={t.done}
                  disabled={
                    busy ||
                    closed(t.status) ||
                    (!admin && !canTick(t, profile!.id))
                  }
                  onChange={() => toggle(t.id, t.revision, t.index)}
                />
                {t.label}
              </label>
              {t.notes && <p>{t.notes}</p>}
              <small
                className={!t.done && t.due && t.due < today() ? "overdue" : ""}
              >
                {t.person || "Niet toegewezen"} ·{" "}
                {priorities[t.priority ?? "normal"]} ·{" "}
                {t.due || "Geen deadline"}
                {closed(t.status) ? " · Werkorder gesloten" : ""}
              </small>
              <Link className="table-link" to={"/orders/" + t.id}>
                {t.number} · {t.title}
              </Link>
            </article>
          ))
        )}
      </section>
    </>
  );
}
