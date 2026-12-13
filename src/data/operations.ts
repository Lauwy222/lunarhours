import { supabase, friendlyError } from "./client";
import type { Json } from "./database.types";
import { csvCell, downloadCsv } from "../lib/csv";
const messages: Record<string, string> = {
  stale_clock:
    "De prikklok is ondertussen gewijzigd. Controleer de huidige stand.",
  short_clock:
    "Er is nog geen minuut geregistreerd. Hervat de klok of annuleer.",
  stale_record:
    "De gegevens zijn ondertussen gewijzigd. Vernieuw de pagina en controleer je invoer.",
  invalid_owner: "Kies een actief teamlid.",
};
export async function operation<T>(
  action: string,
  payload: Json = {},
): Promise<T> {
  const { data, error } = await supabase.rpc("operations", {
    p_action: action,
    p_data: payload,
  });
  if (error) throw new Error(messages[error.message] ?? friendlyError(error));
  return data as unknown as T;
}
export function csv(name: string, rows: (string | number | null)[][]) {
  downloadCsv(
    "\uFEFF" +
      rows
        .map((row) => row.map((cell) => csvCell(String(cell ?? ""))).join(";"))
        .join("\r\n"),
    name,
  );
}
