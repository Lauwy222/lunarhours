import { describe, it, expect } from "vitest";
import {
  matches,
  duplicateContact,
  appointmentUrl,
} from "../src/data/workshop";
const c = {
  id: "customer",
  name: "Test Klant",
  email: "name@example.test",
  phone: "06 12 34 56 78",
  company: "Voorbeeld BV",
  archived: false,
  vehicles: [
    {
      id: "v",
      make: "Mazda",
      model: "3",
      plate: "XX-11-XX",
      year: 2019,
      archived: false,
    },
  ],
};
describe("Klantdossier", () => {
  it("finds registrations, companies, phone numbers and cars", () => {
    for (const term of [
      "xx11xx",
      "mazda",
      "Mazda 3",
      "2019",
      "0612345678",
      "voorbeeld",
      "Klant",
      "NAME@example.test",
    ])
      expect(matches(c, term)).toBe(true);
    expect(matches(c, "onbekend")).toBe(false);
  });
  it("warns for duplicate identifying details without matching empty fields", () => {
    const record = { name: "Anders", email: "", phone: "" };
    expect(duplicateContact(c, { ...record, phone: "06-12345678" })).toBe(true);
    expect(duplicateContact(c, { ...record, email: "Name@example.test" })).toBe(
      true,
    );
    expect(duplicateContact({ ...c, email: "", phone: "" }, record)).toBe(
      false,
    );
  });
  it("links to the correct Amsterdam date without putting client information in the URL", () => {
    expect(
      appointmentUrl({
        starts: "2027-01-19T23:15:00Z",
        id: "abcd",
        title: "Test Klant",
      }),
    ).toBe("/agenda?view=day&day=2027-01-20&shift=abcd");
  });
});
