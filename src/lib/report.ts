import type { Category, Entry, Profile, Weights } from "../data/models";
import { local, minutes } from "./time";

export function summarize(entries: Entry[], profiles: Profile[]) {
  const ids = new Set(entries.map((e) => e.user_id));
  const rows = profiles
    .filter((p) => p.is_active || ids.has(p.id))
    .map((p) => {
      const own = entries.filter((e) => e.user_id === p.id);
      const byCategory: Record<Category, number> = {
        customer: 0,
        internal: 0,
        private: 0,
      };
      for (const e of own)
        byCategory[e.category as Category] += minutes(e.started_at, e.ended_at);
      return {
        id: p.id,
        name: p.display_name,
        minutes: Object.values(byCategory).reduce((a, b) => a + b, 0),
        days: new Set(own.map((e) => local(e.started_at).toISODate())).size,
        byCategory,
      };
    });
  const total = rows.reduce((sum, r) => sum + r.minutes, 0);
  return {
    total,
    workers: rows.filter((r) => r.minutes > 0).length,
    rows: rows.map((r) => ({
      ...r,
      share: total ? (r.minutes / total) * 100 : 0,
    })),
  };
}

/** Integer arithmetic through the largest-remainder allocation, stable ties by UUID. */
export function allocate(
  rows: ReturnType<typeof summarize>["rows"],
  weights: Weights,
) {
  const units = rows.map((r) => ({
    id: r.id,
    units:
      BigInt(r.byCategory.customer) * BigInt(weights.customer_weight) +
      BigInt(r.byCategory.internal) * BigInt(weights.internal_weight) +
      BigInt(r.byCategory.private) * BigInt(weights.private_weight),
  }));
  const total = units.reduce((sum, r) => sum + r.units, 0n);
  const pool = weights.pool_cents === null ? null : BigInt(weights.pool_cents);
  const result = units.map((r) => ({
    ...r,
    weightedMinutes: Number(r.units) / 100,
    share: total ? (Number(r.units) / Number(total)) * 100 : 0,
    cents: pool === null ? null : total ? (pool * r.units) / total : 0n,
    remainder: pool !== null && total ? (pool * r.units) % total : 0n,
  }));
  if (pool !== null && total > 0n) {
    let remaining = pool - result.reduce((sum, r) => sum + (r.cents ?? 0n), 0n);
    const ranked = [...result].sort((a, b) =>
      a.remainder === b.remainder
        ? a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
    for (const row of ranked) {
      if (!remaining) break;
      row.cents = (row.cents ?? 0n) + 1n;
      remaining--;
    }
  }
  return result;
}
export function parseCents(input: string): number | null {
  if (!input.trim()) return null;
  const normalized = input.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized))
    throw new Error("Voer een positief bedrag in met maximaal twee decimalen.");
  const [whole, fraction = ""] = normalized.split(".");
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(value) || value > 9000000000000)
    throw new Error("Dit bedrag is te groot.");
  return value;
}
export const euros = (cents: number | bigint) =>
  (Number(cents) / 100).toLocaleString("nl-NL", {
    style: "currency",
    currency: "EUR",
  });
