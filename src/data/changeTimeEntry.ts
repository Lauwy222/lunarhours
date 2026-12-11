import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import type { Entry } from "./models";

type EditableFields = Pick<Entry, "started_at" | "ended_at" | "description" | "notes" | "category" | "customer_reference">;

export function changeTimeEntry(
  client: SupabaseClient<Database>,
  loaded: Pick<Entry, "id" | "updated_at">,
  change: EditableFields | "delete",
) {
  const table = client.from("time_entries");
  const mutation = change === "delete" ? table.delete() : table.update(change);
  return mutation.eq("id", loaded.id).eq("updated_at", loaded.updated_at)
    .select("id").maybeSingle();
}
