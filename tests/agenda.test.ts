import { describe, it, expect } from "vitest";
import {
  attending,
  confirmed,
  period,
  slot,
  span,
  toUtc,
  uniqueMinutes,
  type Shift,
} from "../src/lib/agenda";

describe("Agenda in Amsterdam", () => {
  it("starts weeks on Monday even across a DST change", () => {
    const spring = period("2027-03-28", "week"),
      autumn = period("2027-10-31", "week");
    expect(spring.begin.toISODate()).toBe("2027-03-22");
    expect(spring.end.diff(spring.begin, "hours").hours).toBe(167);
    expect(autumn.end.diff(autumn.begin, "hours").hours).toBe(169);
    expect(() => toUtc("2027-03-28T02:15")).toThrow();
    expect(() => toUtc("2027-10-31T02:15")).toThrow();
    expect(toUtc("2027-10-31T02:15", "+01:00")).not.toBe(
      toUtc("2027-10-31T02:15", "+02:00"),
    );
  });
  it("accepts a part of a shift and refuses reversed and out-of-bounds intervals", () => {
    const t = (hour: string) => toUtc("2027-01-21T" + hour + ":00");
    const shift = slot(t("10"), t("18"));
    expect(slot(t("12"), t("16"), shift).ends).toBe(t("16"));
    expect(() => slot(t("09"), t("13"), shift)).toThrow();
    expect(() => slot(t("12"), t("19"), shift)).toThrow();
    expect(() => slot(t("12"), t("12"), shift)).toThrow();
    expect(() => slot(t("16"), t("15"), shift)).toThrow();
  });
  it("clips overnight shifts to this week and counts only my confirmed time once", () => {
    const { from, until } = period("2027-01-04", "week");
    const starts = toUtc("2027-01-03T22:00"),
      ends = toUtc("2027-01-04T02:00");
    const guest = {
      name: "Test",
      user_id: "me",
      status: "yes" as const,
      available_from: starts,
      available_to: ends,
    };
    const e: Shift = {
      id: "test",
      title: "Test",
      customer: "Test",
      category: "customer",
      location: "",
      notes: "",
      owner_id: null,
      starts,
      ends,
      revision: 1,
      cancelled: false,
      guests: [guest],
    };
    const times = confirmed(
      [
        e,
        { ...e, cancelled: true },
        { ...e, guests: [{ ...guest, status: "maybe" }] },
        { ...e, guests: [{ ...guest, user_id: "other" }] },
      ],
      "me",
      from,
      until,
    );
    expect(times).toHaveLength(1);
    expect(uniqueMinutes([...times, ...times])).toBe(120);
    expect(span(starts, ends)).toContain("4 jan");
    const roster: Shift = {
      ...e,
      guests: [
        { ...guest, name: "Later", available_from: toUtc("2027-01-03T23:30") },
        { ...guest, status: "maybe" },
        { ...guest, status: "pending" },
        { ...guest, status: "no" },
        { ...guest, name: "Eerder" },
      ],
    };
    expect(attending(roster).map((g) => g.name)).toEqual(["Eerder", "Later"]);
    expect(attending({ ...roster, cancelled: true })).toEqual([]);
    expect(roster.guests[0].name).toBe("Later");
  });
});
