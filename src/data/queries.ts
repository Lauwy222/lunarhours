import { allPages, supabase, type Entry, type Profile } from "./client";
import { monthBounds } from "../lib/time";

export async function entriesForMonth(
  month: string,
  user?: string,
): Promise<Entry[]> {
  const { start, end } = monthBounds(month);
  return allPages((from, to) => {
    let query = supabase
      .from("time_entries")
      .select("*")
      .gte("started_at", start)
      .lt("started_at", end)
      .order("started_at", { ascending: false })
      .order("id");
    if (user) query = query.eq("user_id", user);
    return query.range(from, to);
  });
}
export async function profiles(): Promise<Profile[]> {
  return allPages((from, to) =>
    supabase
      .from("profiles")
      .select("*")
      .order("display_name")
      .order("id")
      .range(from, to),
  );
}
