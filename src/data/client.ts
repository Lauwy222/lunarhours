import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { validPublicConfiguration } from "../lib/configuration";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = validPublicConfiguration(url, key);
export const supabase = createClient<Database>(
  configured ? url : "https://unconfigured.supabase.co",
  configured ? key : "unconfigured",
  {
    auth: {
      experimental: { passkey: true },
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

export { categories } from "./models";
export type {
  Profile,
  Entry,
  Weights,
  Product,
  Movement,
  Category,
} from "./models";
export { allPages } from "./pagination";

export function friendlyError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (e?.message === "invalid_order") return "Kies een toegankelijke, open werkorder van dezelfde categorie.";
  if (e?.message?.includes("reserved_stock")) return "Een deel van de voorraad is gereserveerd. Controleer de vrije voorraad en de afspraken.";
  if (e?.message?.includes("own_role_locked")) return "Je kunt je eigen rol niet wijzigen.";
  if (e?.message?.includes("last_admin")) return "Er moet minstens één actieve administrator blijven.";
  if (e?.message?.includes("role_changed")) return "De rol is ondertussen gewijzigd. Controleer het vernieuwde overzicht.";
  if (e?.message?.includes("inactive_target")) return "Heractiveer dit teamlid voordat je de rol wijzigt.";
  if (e?.message?.includes("invalid_barcode")) return "De barcode is ongeldig. Controleer alle cijfers.";
  if (e?.message?.includes("invalid_avatar")) return "Upload een eigen profielfoto en probeer opnieuw.";
  if (e?.code === "23P01")
    return "Dit werkmoment overlapt een bestaande registratie.";
  if (e?.message?.includes("insufficient_stock"))
    return "Er is onvoldoende voorraad voor deze mutatie.";
  if (e?.message?.includes("unit_locked"))
    return "De eenheid kan na de eerste mutatie niet meer worden gewijzigd.";
  if (e?.code === "23505")
    return "Deze naam, barcode of dit verzoek bestaat al. Controleer het overzicht.";
  if (e?.code === "42501")
    return "Geen toegang. Controleer je account en eventuele tweestapsverificatie.";
  if (e?.code === "23514")
    return "Controleer je invoer: datum, tijd, categorie en aantallen moeten geldig zijn.";
  if (e?.code === "PGRST116") return "Dit onderdeel is niet gevonden of je hebt geen toegang.";
  if (e?.code === "PGRST301" || e?.code === "PGRST303") return "Je sessie is verlopen. Log opnieuw in.";
  if (e?.message && /failed to fetch|networkerror|load failed|network request failed/i.test(e.message))
    return "Het portaal kon de server niet bereiken. Controleer je verbinding.";
  return "De actie kon niet worden bevestigd. Controleer het overzicht voordat je het opnieuw probeert.";
}
