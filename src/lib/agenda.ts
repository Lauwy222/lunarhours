import { DateTime } from "luxon";
import { local, resolveLocal, ZONE } from "./time";
import type { Category } from "../data/models";

export type View = "day" | "week" | "month";
export type Reply = "yes" | "maybe" | "no" | "pending";
export type Guest = {
  user_id: string;
  name: string;
  status: Reply;
  available_from: string | null;
  available_to: string | null;
};
export type Shift = {
  id: string;
  revision: number;
  title: string;
  customer: string;
  customer_id?: string | null;
  vehicle_id?: string | null;
  work_order_id?: string | null;
  vehicle?: string | null;
  customer_brief?: string;
  customer_work?: string;
  reminders?: boolean;
  location: string;
  notes: string;
  category: Category;
  starts: string;
  ends: string;
  owner_id: string | null;
  cancelled: boolean;
  completed?: boolean;
  visit_parent?: string | null;
  day_task?: string;
  visit_start?: string;
  visit_end?: string;
  day_count?: number;
  day_number?: number;
  visit_closed?: boolean;
  order_revision?: number;
  unfinished_tasks?: number;
  guests: Guest[];
};
export function attending(shift: Shift) {
  if (shift.cancelled) return [];
  return shift.guests
    .filter((g) => g.status === "yes")
    .sort(
      (a, b) =>
        Date.parse(a.available_from ?? shift.starts) -
          Date.parse(b.available_from ?? shift.starts) ||
        a.name.localeCompare(b.name, "nl"),
    );
}
export const labels = {
  yes: "Aanwezig",
  maybe: "Misschien",
  no: "Afwezig",
  pending: "Geen reactie",
};
export const kinds = {
  invite: "Uitgenodigd",
  changed: "Gewijzigd",
  moved: "Nieuwe tijden, bevestig opnieuw",
  cancelled: "Geannuleerd",
  removed: "Uitnodiging ingetrokken",
};
export type Inbox = {
  id: string;
  event_id: string;
  starts: string;
  title: string | null;
  kind: keyof typeof kinds;
};
export type Schedule = { events: Shift[]; notices: Inbox[] };
export function period(date: string, view: View) {
  const begin = DateTime.fromISO(date, { zone: ZONE }).startOf(view);
  const end = begin.plus({ [view]: 1 });
  return {
    begin,
    end,
    from: begin.toUTC().toISO()!,
    until: end.toUTC().toISO()!,
  };
}
export function localInput(iso: string) {
  return local(iso).toFormat("yyyy-MM-dd'T'HH:mm");
}
export function toUtc(value: string, offset?: string) {
  const [day, time] = value.split("T");
  return resolveLocal(day, time, offset || undefined);
}
export function slot(
  start: string,
  end: string,
  shift?: Pick<Shift, "starts" | "ends">,
) {
  if (!(Date.parse(start) < Date.parse(end)))
    throw new Error("Kies een eindtijd na de begintijd.");
  if (
    shift &&
    (Date.parse(start) < Date.parse(shift.starts) ||
      Date.parse(end) > Date.parse(shift.ends))
  )
    throw new Error("Kies tijden binnen deze shift.");
  if (!shift && Date.parse(end) - Date.parse(start) > 25 * 3600000)
    throw new Error("Een shift mag maximaal 25 uur duren.");
  return { starts: start, ends: end };
}
export const dateLabel = (iso: string, fmt = "ccc d LLL") =>
  local(iso).setLocale("nl").toFormat(fmt);
export function span(start: string, end: string) {
  const a = local(start),
    b = local(end);
  const offset = a.offset !== b.offset ? " ZZ" : "";
  return (
    a.toFormat("HH:mm" + offset) +
    " – " +
    dateLabel(end, (a.hasSame(b, "day") ? "" : "ccc d LLL ") + "HH:mm" + offset)
  );
}
export const mine = (e: Shift, id: string) =>
  e.guests.find((g) => g.user_id === id);
export function confirmed(
  events: Shift[],
  uid: string,
  from: string,
  until: string,
) {
  return events.flatMap((e) => {
    const g = mine(e, uid);
    if (
      e.cancelled ||
      g?.status !== "yes" ||
      !g.available_from ||
      !g.available_to
    )
      return [];
    const start = Math.max(Date.parse(from), Date.parse(g.available_from));
    const end = Math.min(Date.parse(until), Date.parse(g.available_to));
    return end > start ? [{ start, end, category: e.category }] : [];
  });
}
export function uniqueMinutes(ranges: { start: number; end: number }[]) {
  let last = -Infinity,
    total = 0;
  for (const { start, end } of [...ranges].sort((a, b) => a.start - b.start)) {
    total += Math.max(0, end - Math.max(start, last));
    last = Math.max(last, end);
  }
  return Math.round(total / 60000);
}
