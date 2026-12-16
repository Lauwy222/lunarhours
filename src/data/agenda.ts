import type { Json } from "./database.types";
import { supabase } from "./client";
import type { Schedule } from "../lib/agenda";

export async function schedule(from: string, until: string) {
  const { data, error } = await supabase.rpc("agenda_read", {
    p_from: from,
    p_until: until,
  });
  if (error || !data) throw error ?? new Error("Agenda niet beschikbaar");
  return data as unknown as Schedule;
}
export async function agendaAction(
  action:
    | "read"
    | "unread"
    | "cancel"
    | "create"
    | "edit"
    | "respond"
    | "finish"
    | "reopen",
  payload: Json = {},
) {
  const { data, error } = await supabase.rpc("agenda_action", {
    p_action: action,
    p_data: payload,
  });
  if (error) {
    const messages: Record<string, string> = {
      invalid_day:
        "Kies voor elke extra werkdag een latere datum met geldige tijden.",
      fixed_booking: "De datum en tijd van een klantafspraak staan vast.",
      open_clock:
        "Er loopt nog een kloksessie op deze werkorder. Laat eerst iedereen uitklokken.",
      outstanding_holds:
        "Er staan nog materialen gereserveerd. Boek het werkelijke verbruik of geef de reserveringen vrij bij Materialen en onderdelen.",
      visit_not_started:
        "Je kunt deze afspraak vanaf de geplande starttijd afronden.",
      pending_changes:
        "Behandel eerst het openstaande wijzigingsverzoek bij Klantmails.",
      closed_order: "Heropen de werkorder om wijzigingen aan te brengen.",
      order_mismatch:
        "De klant, auto en categorie moeten overeenkomen met de werkorder.",
      invalid_order: "De werkorder is gesloten of niet beschikbaar.",
      linked_stock:
        "Deze afspraak heeft voorraadkoppelingen. Behoud de klant en auto of maak een nieuwe afspraak.",
      invalid_vehicle: "Selecteer een actieve auto van deze klant.",
      invalid_customer:
        "Deze klant is niet meer actief. Kies een andere klant.",
      stale_event:
        "De afspraak is gewijzigd of geannuleerd. Vernieuw de agenda en controleer de tijden.",
      event_ended: "Deze shift is al afgelopen.",
      invalid_availability: "Kies een geldig tijdvak binnen de shift.",
      invalid_guests:
        "Kies actieve teamleden en controleer wie verantwoordelijk is.",
      access_denied: "Je hebt geen toegang tot deze actie.",
    };
    throw new Error(
      messages[error.message] ??
        "Opslaan is niet bevestigd. Vernieuw de agenda en controleer de afspraak.",
    );
  }
  if (action !== "unread") window.dispatchEvent(new Event("agenda-update"));
  return data;
}
