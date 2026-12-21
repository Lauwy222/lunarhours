import type { Json } from "./database.types";
import { supabase, friendlyError } from "./client";
import type { Appointment } from "./workshop";

export const statuses = {
  draft: "Concept",
  planned: "Gepland",
  working: "Bezig",
  waiting: "In afwachting",
  done: "Afgerond",
  cancelled: "Geannuleerd",
};
export type Status = keyof typeof statuses;
export const closed = (status: Status) =>
  status === "done" || status === "cancelled";
export type OrderRow = {
  id: string;
  number: string;
  title: string;
  status: Status;
  owner: string;
  due: string | null;
  customer_id: string | null;
  vehicle_id: string | null;
  customer: string | null;
  car: string | null;
  planned_minutes: number;
  actual: number;
};
type Item = { name: string; qty: number; unit: string };
export type Order = OrderRow & {
  owner_id: string;
  scope: string;
  revision: number;
  sale_cents?: number | null;
  material_cents?: number | null;
  events: (Appointment & {
    day_task?: string;
    day_finished?: boolean;
    visit_parent?: string | null;
    ends?: string;
    customer_work?: string;
    team: string[];
    held: Item[];
    used: Item[];
    cancelled: boolean;
  })[];
  available?: Appointment[];
  hours: { id: string; name: string; started: string; minutes: number }[];
  tasks: Task[];
  history?: {
    id: number;
    actor: string;
    created: string;
    action: string;
    status?: Status;
  }[];
};
export const euros = (n: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(
    n / 100,
  );
export function cents(value: string) {
  const input = value.trim().replace(",", ".");
  if (!input) return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(input))
    throw new Error("Vul een positief bedrag in met maximaal twee decimalen.");
  return Math.round(Number(input) * 100);
}
export function findOrders(rows: OrderRow[], query: string, status: string) {
  const key = (value: string) => value.toLowerCase().replace(/[-\s]/g, "");
  return rows.filter(
    (r) =>
      (status === "all" ||
        (status === "open" ? !closed(r.status) : r.status === status)) &&
      [r.title, r.number, r.owner, r.customer, r.car].some((x) =>
        key(x ?? "").includes(key(query)),
      ),
  );
}
const errors: Record<string, string> = {
  invalid_template:
    "Kies een naam en 1 tot 100 stappen van maximaal 200 tekens.",
  stale_template: "Dit sjabloon is gewijzigd. Laad de werkorder opnieuw.",
  duplicate_template: "Er bestaat al een sjabloon met deze naam.",
  too_many_tasks: "Er passen maximaal 100 taken op een werkorder.",
  visit_not_started:
    "Je kunt deze klantafspraak vanaf de geplande starttijd afronden.",
  pending_changes:
    "Behandel eerst het wijzigingsverzoek van de klant in de agenda.",
  cancel_in_agenda:
    "Annuleer deze werkorder via de gekoppelde afspraak. Zo stoppen de herinneringen ook.",
  brief_length: "Gebruik maximaal 2000 tekens voor afspraken met de klant.",
  open_clock:
    "Er loopt nog een kloksessie op deze werkorder. Laat eerst iedereen uitklokken.",
  stale_order: "Deze werkorder is gewijzigd. Vernieuw eerst het overzicht.",
  invalid_owner: "Kies een actief teamlid als verantwoordelijke.",
  invalid_vehicle: "Kies een actieve auto van deze klant.",
  outstanding_holds:
    "Boek het werkelijke verbruik of geef de reserveringen vrij voordat je de werkorder afsluit.",
  closed_order:
    "Deze werkorder is gesloten. Heropen hem om wijzigingen aan te brengen.",
  order_mismatch:
    "De afspraak is al gekoppeld of heeft een andere klant, auto of categorie.",
  invalid_task: "Controleer de taak en probeer het opnieuw.",
};
async function call<T>(action: string, payload: Json): Promise<T> {
  const { data, error } = await supabase.rpc("orders", {
    p_action: action,
    p_data: payload,
  });
  if (error) throw new Error(errors[error.message] ?? friendlyError(error));
  return data as unknown as T;
}
export const orders = (customer?: string) =>
  call<OrderRow[]>("list", { customer_id: customer });
export const order = (id: string) => call<Order>("detail", { id });
export const saveOrder = (
  action:
    | "create"
    | "update"
    | "link"
    | "task"
    | "toggle"
    | "remove"
    | "assign"
    | "save_template"
    | "delete_template"
    | "apply_template",
  payload: Json,
) => call<string>(action, payload);
export const priorities = { high: "Hoog", normal: "Normaal", low: "Laag" };
export type Task = {
  assignees?: string[];
  names?: string[];
  label: string;
  done: boolean;
  assignee?: string | null;
  person?: string | null;
  due?: string | null;
  notes?: string;
  priority?: keyof typeof priorities;
};
export type TaskTemplate = {
  id: string;
  name: string;
  revision: number;
  steps: string[];
};
export const taskTemplates = () => call<TaskTemplate[]>("templates", {});
export function assigned(t?: Task) {
  return t?.assignees ?? (t?.assignee ? [t.assignee] : []);
}
export function canTick(t: Task, user?: string) {
  const ids = assigned(t);
  return !ids.length || (!!user && ids.includes(user));
}
export const tasks = () =>
  call<
    (Task &
      Pick<Order, "id" | "number" | "title" | "revision" | "status"> & {
        index: number;
      })[]
  >("tasks", {});
