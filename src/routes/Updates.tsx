import { supabase } from "../data/client";
import { Loading, Notice, PageTitle, useLoad } from "../components/ui";
import "./updates.css";
type Release = {
  version: string;
  title: string;
  published: string;
  changes: string[];
  mail?: { sent: number; total: number; issues: number };
};
async function readFeed() {
  const { data, error } = await supabase.rpc("platform_feed");
  if (error) throw error;
  return data as unknown as Release[];
}
const date = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Amsterdam",
});
export default function Updates() {
  const { data, error, loading, reload } = useLoad(readFeed, []);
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
      {loading && <Loading />}
      <Notice error>{error}</Notice>
      {data?.length === 0 && (
        <p>De eerste update verschijnt hier zodra deze is gepubliceerd.</p>
      )}
      {data?.map((row, i) => (
        <article className="panel release-card" key={row.version}>
          <header>
            {i === 0 && <strong>Nieuwste update</strong>}
            <time dateTime={row.published}>
              {date.format(new Date(row.published))}
            </time>
            <span>Versie {row.version}</span>
          </header>
          <h2>{row.title}</h2>
          <ul>
            {row.changes.map((item, k) => (
              <li key={k}>{item}</li>
            ))}
          </ul>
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
