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
export async function verifyMail() {
  const { data, error } = await supabase.functions.invoke<{
    verified: boolean;
    hint?: string;
    smtpStatus?: number;
  }>("booking-services", { body: { action: "verify" } });
  if (error || !data)
    throw new Error("De mailverbinding kon niet worden gecontroleerd.");
  return data;
}
