import type { Json } from "./database.types";
import { supabase } from "./client";

export async function desk<T>(act: string, d: Json = {}): Promise<T> {
  const { data, error } = await supabase.rpc("customer_desk", { act, d });
  if (error)
    throw new Error(
      "Vernieuw de agenda en controleer de afspraak. Alleen open werkorders kunnen worden aangepast.",
    );
  return data as unknown as T;
}
export async function connections() {
  const { data, error } = await supabase.functions.invoke<{
    mail: boolean;
    moneybird: boolean;
  }>("booking-services", { body: { action: "status" } });
  if (error || !data) throw new Error("Koppeling niet beschikbaar.");
  return data;
}
export async function sendBooking(
  id: string,
  revision: number,
  email: string,
  request: string,
) {
  const { data, error } = await supabase.functions.invoke<{
    sent?: boolean;
    recorded?: boolean;
    problem?: string;
  }>("booking-services", {
    body: { action: "send_booking", id, revision, email, request },
  });
  if (data?.problem === "recent")
    throw new Error(
      "Er is zojuist een mail aangevraagd. Wacht een minuut en controleer de geschiedenis.",
    );
  if (data?.problem)
    throw new Error(
      "Controleer het adres en vernieuw de afspraak. Alleen aankomende afspraken met ingeschakelde mail kunnen worden verstuurd.",
    );
  if (error || !data?.recorded || !data.sent)
    throw new Error(
      "Verzending niet bevestigd. Controleer de mailgeschiedenis voordat je opnieuw verstuurt.",
    );
}
