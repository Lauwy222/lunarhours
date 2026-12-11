import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { Weights } from "./models";

type WeightFields = Pick<Weights, "customer_weight" | "internal_weight" | "private_weight" | "pool_cents">;

export async function saveMonthlyWeights(
  client: SupabaseClient<Database>,
  month: string,
  loadedVersion: string | null,
  fields: WeightFields,
): Promise<"saved" | "conflict"> {
  const table = client.from("monthly_weights");
  if (loadedVersion === null) {
    const { error } = await table.insert({ ...fields, month });
    if (error?.code === "23505") return "conflict";
    if (error) throw error;
    return "saved";
  }

  const { data, error } = await table.update(fields)
    .eq("month", month)
    .eq("updated_at", loadedVersion)
    .select("month")
    .maybeSingle();
  if (error) throw error;
  return data ? "saved" : "conflict";
}
