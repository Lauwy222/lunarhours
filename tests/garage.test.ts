import { describe, it, expect } from "vitest";
import { garageCategories, garageMatch } from "../src/lib/garage";
describe("Garagevoorraad", () => {
  it("herkent fibres, fibers, artikelnaam, categorie en barcode", () => {
    const product = { name: "16 FIBERS", category: "fibres", barcode: null };
    for (const q of ["fibres", "16 fibers", "16-fibres", "FIBER"])
      expect(garageMatch(product, q)).toBe(true);
    expect(
      garageMatch(
        { name: "Ster-Aanstuur", category: "starlight", barcode: null },
        "sterrenhemel",
      ),
    ).toBe(true);
    expect(
      garageMatch(
        { name: "Verlengkabel", category: "wiring", barcode: "0031234" },
        "31234",
      ),
    ).toBe(true);
    expect(garageMatch(product, "folie")).toBe(false);
  });
  it("houdt voeding buiten de garagecategorieën", () => {
    expect(Object.keys(garageCategories)).toEqual([
      "fibres",
      "starlight",
      "wiring",
      "lighting",
      "film",
      "trim",
      "part",
      "material",
    ]);
  });
});
