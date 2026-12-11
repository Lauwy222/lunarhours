import { describe, expect, it } from "vitest";
import type { Entry, Profile, Weights } from "../src/data/models";
import { allPages } from "../src/data/pagination";
import {
  localOptions,
  minutes,
  monthBounds,
  resolveEntry,
  resolveLocal,
} from "../src/lib/time";
import { allocate, parseCents, summarize } from "../src/lib/report";
import { csvCell, entriesCsv } from "../src/lib/csv";
import { validPublicConfiguration } from "../src/lib/configuration";

const profile = (id: string, active = true): Profile => ({
  avatar_path: null,
  id,
  display_name: id,
  role: "member",
  is_active: active,
  created_at: "2026-01-01T00:00:00Z",
});
function entry(
  id: string,
  start: string,
  end: string,
  category = "customer",
): Entry {
  return {
    id: crypto.randomUUID(),
    user_id: id,
    started_at: start,
    ended_at: end,
    category,
    description: "Werk",
    notes: null,
    customer_reference: null,
    created_at: start,
    updated_at: start,
  };
}
const settings: Weights = {
  month: "2026-11-01",
  customer_weight: 100,
  internal_weight: 50,
  private_weight: 0,
  pool_cents: 10000,
  updated_by: "admin",
  updated_at: "",
};

describe("publieke configuratie", () => {
  it("weigert secrets en ongeldige externe URLs", () => {
    expect(
      validPublicConfiguration(
        "https://example.supabase.co",
        "sb_secret_forbidden",
      ),
    ).toBe(false);
    expect(validPublicConfiguration("not-a-url", "sb_publishable_test")).toBe(
      false,
    );
    expect(
      validPublicConfiguration(
        "http://external.example",
        "sb_publishable_test",
      ),
    ).toBe(false);
    expect(
      validPublicConfiguration(
        "https://example.supabase.co",
        "sb_publishable_test",
      ),
    ).toBe(true);
  });
  it.each(["https://*.example.com", "https://example.com;unsafe"])(
    "weigert een host die geen exacte CSP-bron is: %s",
    (url) => expect(validPublicConfiguration(url, "sb_publishable_test")).toBe(false),
  );
  it("accepteert uitsluitend anon JWT als lokale ontwikkelsleutel", () => {
    const jwt = (role: string) =>
      `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role }))}.signature`;
    expect(
      validPublicConfiguration("http://127.0.0.1:54321", jwt("anon")),
    ).toBe(true);
    expect(
      validPublicConfiguration("http://127.0.0.1:54321", jwt("service_role")),
    ).toBe(false);
  });
});

describe("Amsterdam tijd en maandgrenzen", () => {
  it("telt losse momenten op zonder pauze en telt één werkdag", () => {
    const r = summarize(
      [
        entry("a", "2026-11-10T08:00Z", "2026-11-10T11:30Z"),
        entry("a", "2026-11-10T13:00Z", "2026-11-10T16:00Z"),
      ],
      [profile("a")],
    );
    expect(r.total).toBe(390);
    expect(r.rows[0].days).toBe(1);
  });
  it("zet lokale maandgrenzen inclusief DST om naar UTC", () => {
    expect(monthBounds("2026-03")).toEqual({
      start: "2026-02-28T23:00:00.000Z",
      end: "2026-03-31T22:00:00.000Z",
    });
  });
  it("houdt werk tot volgende middernacht in de startmaand", () => {
    const r = resolveEntry("2026-11-30", "23:00", "", true);
    expect(minutes(r.started_at, r.ended_at)).toBe(60);
    expect(r.ended_at).toBe(monthBounds("2026-11").end);
  });
  it("weigert niet-bestaande zomertijd", () => {
    expect(localOptions("2026-03-29", "02:30")).toEqual([]);
    expect(() => resolveLocal("2026-03-29", "02:30")).toThrow();
  });
  it("vraagt expliciete offset bij dubbele tijd", () => {
    expect(localOptions("2026-10-25", "02:30").map((o) => o.offset)).toEqual([
      "+02:00",
      "+01:00",
    ]);
    expect(() => resolveLocal("2026-10-25", "02:30")).toThrow(/twee keer/);
  });
  it("rekent met echte tijd tijdens wintertijd", () => {
    const r = resolveEntry(
      "2026-10-25",
      "02:30",
      "02:30",
      false,
      "+02:00",
      "+01:00",
    );
    expect(minutes(r.started_at, r.ended_at)).toBe(60);
  });
  it("weigert nulduur, negatieve duur, toekomstige tijd en genormaliseerde ongeldige datum", () => {
    expect(() => resolveEntry("2026-11-10", "12:00", "12:00", false)).toThrow();
    expect(() => resolveEntry("2026-11-10", "12:00", "11:00", false)).toThrow();
    expect(() =>
      resolveEntry(
        "2026-11-10",
        "12:00",
        "13:00",
        false,
        undefined,
        undefined,
        0,
      ),
    ).toThrow(/toekomstige/);
    expect(localOptions("2026-02-30", "12:00")).toEqual([]);
    expect(localOptions("2026-11-10", "24:00")).toEqual([]);
  });
});
describe("urenrapportage en verdeling", () => {
  const rows = [70, 60, 40, 30].map((h, i) => ({
    id: String(i),
    name: String(i),
    minutes: h * 60,
    days: 1,
    byCategory: { customer: h * 60, internal: 0, private: 0 },
    share: h / 2,
  }));
  it("verdeelt 70/60/40/30 uur naar 35/30/20/15%", () => {
    const r = allocate(rows, settings);
    expect(r.map((x) => x.share)).toEqual([35, 30, 20, 15]);
    expect(r.map((x) => x.cents)).toEqual([3500n, 3000n, 2000n, 1500n]);
  });
  it("telt 30 klant + 10 intern + 5 privé als 35 gewogen uren", () => {
    const result = allocate(
      [
        {
          id: "a",
          name: "A",
          minutes: 2700,
          days: 1,
          share: 100,
          byCategory: { customer: 1800, internal: 600, private: 300 },
        },
      ],
      settings,
    );
    expect(result[0].weightedMinutes).toBe(2100);
  });
  it("verdeelt restcenten stabiel op ID met exact totaal", () => {
    const equal = ["c", "a", "b"].map((id) => ({
      ...rows[0],
      id,
      byCategory: { customer: 1, internal: 0, private: 0 },
    }));
    const result = allocate(equal, settings);
    expect(result.map((r) => [r.id, r.cents])).toEqual([
      ["c", 3333n],
      ["a", 3334n],
      ["b", 3333n],
    ]);
    expect(result.reduce((s, r) => s + r.cents!, 0n)).toBe(10000n);
  });
  it("deelt niets uit als alle gewichten nul zijn", () => {
    const result = allocate(rows, {
      ...settings,
      customer_weight: 0,
      internal_weight: 0,
    });
    expect(result.every((r) => r.share === 0 && r.cents === 0n)).toBe(true);
  });
  it("toont geen bedragen als geen bedrag is ingesteld", () => {
    expect(
      allocate(rows, { ...settings, pool_cents: null }).every(
        (r) => r.cents === null,
      ),
    ).toBe(true);
  });
  it("neemt actieve nuluren en historische inactieve werkers mee", () => {
    const result = summarize(
      [entry("old", "2026-11-10T08:00Z", "2026-11-10T09:00Z")],
      [profile("new"), profile("old", false), profile("absent", false)],
    );
    expect(result.rows.map((r) => r.id)).toEqual(["new", "old"]);
    expect(result.total).toBe(60);
    expect(result.workers).toBe(1);
  });
  it("geeft nulpercentages voor een lege maand", () => {
    expect(summarize([], [profile("a")]).rows[0].share).toBe(0);
  });
  it("leest geld in gehele centen zonder stil afronden", () => {
    expect(parseCents("100,05")).toBe(10005);
    expect(parseCents("")).toBeNull();
    expect(parseCents("0")).toBe(0);
    expect(() => parseCents("-1")).toThrow();
    expect(() => parseCents("1.001")).toThrow();
  });
});
describe("veilige, volledige exports", () => {
  it.each([
    "=SUM(A1)",
    "+test",
    "-test",
    "@test",
    "\ttest",
    "\rtest",
    "  =1+1",
  ])("neutraliseert %j", (value) => {
    expect(csvCell(value)).toMatch(/^"'/);
  });
  it("escapet quotes, puntkomma en nieuwe regel", () => {
    expect(csvCell('a;"b"\nc')).toBe('"a;""b""\nc"');
  });
  it("gebruikt BOM en komma voor decimale uren", () => {
    const csv = entriesCsv(
      [entry("a", "2026-11-10T08:00Z", "2026-11-10T09:30Z")],
      [profile("a")],
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"1,50"');
  });
  it("haalt ook rijen na de API-limiet op", async () => {
    const source = Array.from({ length: 1250 }, (_, i) => i);
    let calls = 0;
    const result = await allPages<number>(async (from, to) => {
      calls++;
      return { data: source.slice(from, to + 1), error: null };
    });
    expect(result).toHaveLength(1250);
    expect(calls).toBe(3);
  });
  it("levert geen stil afgekapt resultaat bij een fout op pagina twee", async () => {
    await expect(
      allPages<number>(async (from) => ({
        data: from ? null : Array(500).fill(1),
        error: from ? new Error("failed") : null,
      })),
    ).rejects.toThrow();
  });
});
