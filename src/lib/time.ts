import { DateTime } from "luxon";
export const ZONE = "Europe/Amsterdam";
export const localNow = () => DateTime.now().setZone(ZONE);
export const currentMonth = () => localNow().toFormat("yyyy-MM");
export const today = () => localNow().toISODate()!;
export const local = (iso: string) => DateTime.fromISO(iso, { zone: ZONE });
export const minutes = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 60000);
export const duration = (value: number) =>
  `${Math.floor(value / 60)} u ${Math.round(value % 60)
    .toString()
    .padStart(2, "0")} min`;
export function monthBounds(month: string) {
  const start = DateTime.fromISO(`${month}-01`, { zone: ZONE });
  if (!/^\d{4}-\d{2}$/.test(month) || !start.isValid)
    throw new Error("Ongeldige maand");
  return {
    start: start.toUTC().toISO()!,
    end: start.plus({ months: 1 }).toUTC().toISO()!,
  };
}
export function localOptions(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
    return [];
  const requested = `${date}T${time}`;
  const dt = DateTime.fromISO(requested, { zone: ZONE });
  // Luxon normalizes DST gaps; require exact wall-clock roundtrip.
  if (!dt.isValid || dt.toFormat("yyyy-MM-dd'T'HH:mm") !== requested) return [];
  return dt
    .getPossibleOffsets()
    .sort((a, b) => a.toMillis() - b.toMillis())
    .map((d) => ({ iso: d.toUTC().toISO()!, offset: d.toFormat("ZZ") }));
}
export function resolveLocal(date: string, time: string, offset?: string) {
  const options = localOptions(date, time);
  if (!options.length)
    throw new Error(
      "Deze lokale tijd bestaat niet. Controleer de datum en zomertijd.",
    );
  if (options.length > 1 && !offset)
    throw new Error("Deze tijd komt twee keer voor. Kies de UTC-offset.");
  const chosen = offset ? options.find((o) => o.offset === offset) : options[0];
  if (!chosen) throw new Error("Kies een geldige UTC-offset.");
  return chosen.iso;
}
export function resolveEntry(
  date: string,
  start: string,
  end: string,
  midnight: boolean,
  startOffset?: string,
  endOffset?: string,
  now = Date.now(),
) {
  const endDate = midnight
    ? DateTime.fromISO(date, { zone: ZONE }).plus({ days: 1 }).toISODate()!
    : date;
  const started_at = resolveLocal(date, start, startOffset);
  const ended_at = resolveLocal(
    endDate,
    midnight ? "00:00" : end,
    midnight ? undefined : endOffset,
  );
  if (Date.parse(ended_at) <= Date.parse(started_at))
    throw new Error("De eindtijd moet na de begintijd liggen.");
  if (Date.parse(ended_at) > now)
    throw new Error("Je kunt geen toekomstige werktijd registreren.");
  return { started_at, ended_at };
}
