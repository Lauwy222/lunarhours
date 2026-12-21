import { useState } from "react";
import { supabase } from "../data/client";
import { Loading, Notice, PageTitle, useLoad } from "../components/ui";
import {
  date,
  day,
  matchingUpdates,
  project,
  type Release,
} from "../lib/updateHistory";
import "./updates.css";

async function readFeed() {
  const { data, error } = await supabase.rpc("platform_feed");
  if (error) throw error;
  return data as unknown as Release[];
}
const time = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Amsterdam",
});
function Sources({ row, query }: { row: Release; query: string }) {
  const commits = row.commits ?? [];
  if (!commits.length) return null;
  const exact =
    /^[a-f0-9]{6,40}$/i.test(query.trim()) &&
    commits.some((c) => c.sha.startsWith(query.trim().toLowerCase()));
  return (
    <details
      className="release-sources"
      key={String(exact)}
      open={exact || undefined}
    >
      <summary>
        {commits.length === 1
          ? "1 GitHub-wijziging"
          : commits.length + " GitHub-wijzigingen"}
      </summary>
      <ol>
        {commits.map((c) => (
          <li key={c.sha}>
            <span>{c.summary}</span>
            <small>
              <time dateTime={c.time}>
                {date.format(new Date(c.time))} ·{" "}
                {time.format(new Date(c.time))}
              </time>
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={project + "/commit/" + c.sha}
                aria-label={"Open commit " + c.sha.slice(0, 7) + " op GitHub"}
              >
                {c.sha.slice(0, 7)} ↗
              </a>
            </small>
          </li>
        ))}
      </ol>
      <p>
        De links openen GitHub. Daarvoor heb je toegang tot de repository nodig.
      </p>
    </details>
  );
}
export default function Updates() {
  const { data, error, loading, reload } = useLoad(readFeed, []);
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState("");
  const filtered = matchingUpdates(data ?? [], query, selected);
  const dates = [
    ...new Set((data ?? []).map((r) => day.format(new Date(r.published)))),
  ];
  const reset = () => {
    setQuery("");
    setSelected("");
  };
  return (
    <div className="release-feed">
      <PageTitle
        title="Updates"
        description="Wat er voor jou verandert in Lunar Hours."
      >
        <button onClick={reload} disabled={loading}>
          Vernieuwen
        </button>
      </PageTitle>
      <div
        className="release-search"
        role="search"
        aria-label="Updates doorzoeken"
      >
        <label>
          Zoeken
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Bijv. voorraad, passkeys of #45"
          />
        </label>
        <label>
          Datum van update
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Alle datums</option>
            {dates.map((d) => (
              <option key={d} value={d}>
                {date.format(new Date(d + "T12:00:00Z"))}
              </option>
            ))}
          </select>
        </label>
      </div>
      {loading && <Loading />}
      <Notice error>{error}</Notice>
      {data && (
        <div className="release-count">
          <span role="status">
            {filtered.length} van {data.length} updates
          </span>
          {(query || selected) && (
            <button className="text-button" onClick={reset}>
              Filters wissen
            </button>
          )}
        </div>
      )}
      {data && !filtered.length && (
        <p>
          {data.length
            ? "Geen updates gevonden. Probeer een ander zoekwoord of wis de filters."
            : "De eerste update verschijnt hier zodra deze is gepubliceerd."}
        </p>
      )}
      {filtered.map((row) => (
        <article className="panel release-card" key={row.version}>
          <header>
            {row.version === data?.[0]?.version && (
              <strong>Nieuwste update</strong>
            )}
            <time dateTime={row.published}>
              {date.format(new Date(row.published))}
            </time>
            <span>{row.archived ? "Archief" : "Versie " + row.version}</span>
            {row.github_pr && (
              <a
                href={project + "/pull/" + row.github_pr}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={"Open GitHub-wijziging " + row.github_pr}
              >
                GitHub #{row.github_pr} ↗
              </a>
            )}
          </header>
          <h2>{row.title}</h2>
          <ul>
            {row.changes.map((item, k) => (
              <li key={k}>{item}</li>
            ))}
          </ul>
          <Sources row={row} query={query} />
          {row.mail && (
            <small>
              Teammail · {row.mail.sent} van {row.mail.total} geaccepteerd door
              de mailserver
              {row.mail.issues > 0 &&
                " · " + row.mail.issues + " zonder bevestiging"}
            </small>
          )}
        </article>
      ))}
    </div>
  );
}
