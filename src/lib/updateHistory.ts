export type Commit = { sha: string; time: string; summary: string };
export type Release = {
  version: string;
  title: string;
  published: string;
  changes: string[];
  archived?: boolean;
  github_pr?: number | null;
  commits?: Commit[];
  mail?: { sent: number; total: number; issues: number };
};
export const project = "https://github.com/Lauwy222/lunarhours";
export const date = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Amsterdam",
});
export const day = new Intl.DateTimeFormat("sv-SE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Amsterdam",
});
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function matchingUpdates(
  data: Release[],
  query: string,
  selected: string,
) {
  const words = normalize(query).trim().split(/\s+/);
  return data.filter((r) => {
    if (selected && day.format(new Date(r.published)) !== selected)
      return false;
    const text = normalize(
      [
        r.title,
        ...r.changes,
        r.version,
        r.github_pr ? "#" + r.github_pr : "",
        date.format(new Date(r.published)),
        day.format(new Date(r.published)),
        ...(r.commits ?? []).flatMap((c) => [
          c.sha,
          c.summary,
          day.format(new Date(c.time)),
        ]),
      ].join(" "),
    );
    return words.every((w) => text.includes(w));
  });
}
