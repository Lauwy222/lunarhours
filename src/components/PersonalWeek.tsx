import { Link } from "react-router-dom";
import { useLoad } from "./ui";
import { schedule } from "../data/agenda";
import { categories, type Category } from "../data/models";
import { supabase, allPages } from "../data/client";
import { duration, today } from "../lib/time";
import {
  period,
  confirmed,
  uniqueMinutes,
  mine,
  labels,
  span,
  dateLabel,
} from "../lib/agenda";

export function PersonalWeek({ user }: { user: string }) {
  const { from, until } = period(today(), "week");
  const { data, error } = useLoad(async () => {
    const [plan, actual] = await Promise.all([
      schedule(from, until),
      allPages<{ started_at: string; ended_at: string; category: string }>(
        (a, b) =>
          supabase
            .from("time_entries")
            .select("started_at,ended_at,category")
            .eq("user_id", user)
            .lt("started_at", until)
            .gt("ended_at", from)
            .order("id")
            .range(a, b),
      ),
    ]);
    const shifts = plan.events.filter((e) => !e.cancelled && mine(e, user));
    const slots = confirmed(shifts, user, from, until);
    const logged = actual.map((x) => ({
      start: Math.max(Date.parse(from), Date.parse(x.started_at)),
      end: Math.min(Date.parse(until), Date.parse(x.ended_at)),
      category: x.category,
    }));
    return { shifts, logged, slots };
  }, [user, from, until]);
  if (error)
    return <Link to="/agenda">Open agenda om de planning te controleren</Link>;
  if (!data) return null;
  const planned = uniqueMinutes(data.slots),
    done = uniqueMinutes(data.logged),
    diff = done - planned;
  return (
    <section className="panel week-summary">
      <div className="agenda-line">
        <strong>
          Mijn week · {dateLabel(from, "d LLL")} –{" "}
          {dateLabel(new Date(Date.parse(until) - 1).toISOString(), "d LLL")}
        </strong>
        <Link to="/agenda">Naar agenda →</Link>
      </div>
      <details>
        <summary>
          {duration(planned)} toegezegd · {duration(done)} gewerkt ·{" "}
          {diff < 0 ? "−" : "+"}
          {duration(Math.abs(diff))} verschil
        </summary>
        {data.shifts.length === 0 && <p>Geen shifts deze week.</p>}
        {data.shifts.map((e) => {
          const g = mine(e, user)!;
          return (
            <p key={e.id}>
              <Link
                to={
                  "/agenda?day=" +
                  dateLabel(e.starts, "yyyy-MM-dd") +
                  "&shift=" +
                  e.id
                }
              >
                {dateLabel(e.starts)} · {e.title}
              </Link>{" "}
              · {e.completed ? "Afgerond" : labels[g.status]}{" "}
              {span(g.available_from ?? e.starts, g.available_to ?? e.ends)}
            </p>
          );
        })}
        <hr />
        {(Object.keys(categories) as Category[]).map((c) => (
          <p key={c}>
            {categories[c]} ·{" "}
            {duration(
              uniqueMinutes(data.slots.filter((s) => s.category === c)),
            )}{" "}
            toegezegd ·{" "}
            {duration(
              uniqueMinutes(data.logged.filter((s) => s.category === c)),
            )}{" "}
            gewerkt
          </p>
        ))}
        <small>
          Alleen bevestigde tijden tellen mee. Overlap telt één keer in het
          totaal. Vul je gewerkte uren zelf in.
        </small>
      </details>
    </section>
  );
}
