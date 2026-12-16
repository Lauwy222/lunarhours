import { supabase } from "./client";
import type { Json } from "./database.types";
import { local } from "../lib/time";
import type { roofs, vehicleOptions } from "../lib/vehicle";

export type VehicleInfo = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  plate: string;
  archived: boolean;
};
export type Vehicle = VehicleInfo & {
  interior_color: string;
  roof: keyof typeof roofs;
  vehicle_options: (keyof typeof vehicleOptions)[];
  body_type: string;
  first_registration: string | null;
  rdw_variant: string;
  rdw_version: string;
  variant: string;
  color: string;
  vin?: string;
  notes: string;
  revision: number;
};
export type Contact = {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  archived: boolean;
};
export type Customer = Contact & {
  address?: string;
  notes?: string;
  revision: number;
};
export type Listing = Contact & { vehicles: VehicleInfo[] };
export type Appointment = { id: string; title: string; starts: string };
export type Dossier = {
  customer: Customer;
  vehicles: Vehicle[];
  events: (Appointment & {
    ends: string;
    vehicle_id: string | null;
    cancelled: boolean;
    completed?: boolean;
    visit_parent?: string | null;
    visit_end?: string;
    visit_closed?: boolean;
    customer_brief: string;
  })[];
};
export type Material = {
  id: string;
  name: string;
  unit: string;
  free: number;
  held: number;
};
export type Supplies = {
  items: Material[];
  usage: {
    id: string;
    name: string;
    unit: string;
    quantity: number;
    actor: string;
    created: string;
    reversed: boolean;
  }[];
};
export type StockLinks = {
  totals: Record<string, number>;
  holds: (Appointment & { product_id: string; quantity: number })[];
  links: Record<string, Appointment>;
};
export const carName = (v: VehicleInfo) =>
  [v.make, v.model, v.year, v.plate].filter(Boolean).join(" · ");
export const appointmentUrl = (e: Appointment) =>
  "/agenda?view=day&day=" + local(e.starts).toISODate() + "&shift=" + e.id;
export function matches(c: Listing, query: string) {
  const key = (s: string) => s.toLowerCase().replace(/[\s()-]/g, "");
  const values = [
    c.name,
    c.company,
    c.phone,
    c.email,
    ...c.vehicles.flatMap((v) => [carName(v), v.make + " " + v.model, v.plate]),
  ];
  return !query.trim() || values.some((v) => key(v).includes(key(query)));
}
export function duplicateContact(c: Contact, input: Record<string, string>) {
  const phone = (value: string) => value.replace(/\D/g, "");
  return (
    c.name.toLowerCase() === input.name.toLowerCase() ||
    !!(input.email && input.email.toLowerCase() === c.email.toLowerCase()) ||
    !!(phone(input.phone) && phone(input.phone) === phone(c.phone))
  );
}
const messages: Record<string, string> = {
  closed_order:
    "Deze werkorder is afgesloten. Vraag een beheerder om hem te heropenen.",
  vehicle_required: "Voeg een auto toe om deze klant op te slaan.",
  last_vehicle:
    "Voeg eerst een andere auto toe of archiveer het hele klantdossier.",
  access_denied: "Je hebt geen toegang tot dit dossier of deze afspraak.",
  stale_record:
    "Het dossier is veranderd. Vernieuw de pagina en controleer de gegevens.",
  upcoming_event:
    "Er staat nog een afspraak gepland. Rond die eerst af of annuleer hem.",
  stale_event: "De afspraak is gewijzigd of geannuleerd. Vernieuw de agenda.",
  invalid_product: "Dit materiaal is niet meer beschikbaar.",
  reserved_stock: "Onvoldoende vrije voorraad. Controleer de reserveringen.",
  stale_hold:
    "De reservering is gewijzigd. Vernieuw de afspraak en probeer opnieuw.",
  request_conflict: "Deze boeking bestaat al. Controleer het verbruik.",
};
async function call<T>(
  fn: "crm" | "workshop",
  action: string,
  payload: Json = {},
): Promise<T> {
  const { data, error } = await supabase.rpc(fn, {
    p_action: action,
    p_data: payload,
  });
  if (error)
    throw new Error(
      error.code === "23505"
        ? "Dit kenteken of chassisnummer is al gekoppeld."
        : (messages[error.message] ??
            "Actie niet bevestigd. Controleer het overzicht en probeer opnieuw."),
    );
  return data as unknown as T;
}
export const customers = () => call<Listing[]>("crm", "list");
export const dossier = (id: string, eventId?: string | null) =>
  call<Dossier>("crm", "detail", { customer_id: id, event_id: eventId });
export const saveRecord = (
  action:
    "save_customer" | "save_vehicle" | "archive_customer" | "archive_vehicle",
  data: Json,
) => call<string>("crm", action, data);
export const supplies = (id: string) =>
  call<Supplies>("workshop", "detail", { event_id: id });
export const stockLinks = (from: string, until: string) =>
  call<StockLinks>("workshop", "summary", { from, until });
export const bookMaterial = (action: "reserve" | "consume", data: Json) =>
  call<unknown>("workshop", action, data);
