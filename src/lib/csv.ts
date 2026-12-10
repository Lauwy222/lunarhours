import {
  categories,
  type Category,
  type Entry,
  type Profile,
} from "../data/models";
import { local, minutes } from "./time";

export function csvCell(value: string) {
  const safe =
    /^[\s]*[=+\-@\t\r\n]/.test(value) || /^[\t\r\n]/.test(value)
      ? `'${value}`
      : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function entriesCsv(entries: Entry[], profiles: Profile[]) {
  const names = new Map(profiles.map((p) => [p.id, p.display_name]));
  const rows = [
    [
      "Naam",
      "Datum",
      "Begintijd",
      "Einddatum",
      "Eindtijd",
      "Minuten",
      "Decimale uren",
      "Werkcategorie",
      "Klantreferentie",
      "Werkzaamheden",
      "Opmerkingen",
    ],
    ...entries.map((e) => {
      const start = local(e.started_at),
        end = local(e.ended_at),
        min = minutes(e.started_at, e.ended_at);
      return [
        names.get(e.user_id) ?? "",
        start.toFormat("dd-MM-yyyy"),
        start.toFormat("HH:mm ZZ"),
        end.toFormat("dd-MM-yyyy"),
        end.toFormat("HH:mm ZZ"),
        String(min),
        (min / 60).toFixed(2).replace(".", ","),
        categories[e.category as Category],
        e.customer_reference ?? "",
        e.description,
        e.notes ?? "",
      ];
    }),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
}
export function downloadCsv(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
