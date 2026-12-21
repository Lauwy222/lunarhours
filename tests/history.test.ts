import { it, expect } from "vitest";
import { day, matchingUpdates, type Release } from "../src/lib/updateHistory";
const rows: Release[] = [
  {
    title: "Werkorders",
    version: "2026-12-21.1",
    published: "2026-12-21T19:53:00Z",
    github_pr: 47,
    changes: ["Samen aan één taak werken"],
  },
  {
    title: "Eerste versie",
    version: "github-a7aa7db",
    archived: true,
    published: "2026-12-08T23:24:59Z",
    changes: ["Uren registreren"],
    commits: [
      {
        sha: "a7aa7db",
        time: "2026-12-08T23:24:59Z",
        summary: "De voorraad is toegevoegd.",
      },
    ],
  },
];
it("zoekt in de GitHub-historie, ook in onderliggende commits", () => {
  for (const term of ["voorraad", "A7AA7DB", "EERSTE uren", "9 december 2026"])
    expect(matchingUpdates(rows, term, "")).toEqual([rows[1]]);
  expect(matchingUpdates(rows, "#47 een taak", "")).toEqual([rows[0]]);
  expect(matchingUpdates(rows, "", "")).toEqual(rows);
});
it("filtert updates op de datum in Nederland", () => {
  expect(day.format(new Date(rows[1].published))).toBe("2026-12-09");
  expect(matchingUpdates(rows, "", "2026-12-09")).toEqual([rows[1]]);
  expect(matchingUpdates(rows, "#47", "2026-12-09")).toEqual([]);
});
