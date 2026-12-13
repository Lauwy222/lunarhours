import { it, expect } from "vitest";
import { result, proposed } from "../src/lib/operations";
it("reken per order in centen en rond het arbeidsloon een keer af", () => {
  const settings = {
    sale_vat: 21,
    material_vat: 9,
    hourly_cents: 1001,
    other_cents: 99,
  };
  expect(result(12100, 1090, 30, settings)).toEqual({
    revenue: 10000,
    netMaterials: 1000,
    labour: 501,
    cost: 1600,
    profit: 8400,
    margin: 84,
  });
  expect(result(0, 1090, 60, settings)).toMatchObject({
    margin: null,
    profit: -2100,
  });
  expect(
    result(12100, 1090, 60, { ...settings, other_cents: null }),
  ).toBeNull();
  expect(result(null, 0, 0, settings)).toBeNull();
  expect(result(12100, 0, 0, null)).toBeNull();
});
it("vult uitsluitend de vrije voorraad op of onder de grens aan", () => {
  const rule = { minimum: 3, target: 10 };
  expect(proposed(4, rule)).toBe(0);
  expect(proposed(3, rule)).toBe(7);
  expect(proposed(0, rule)).toBe(10);
  expect(proposed(0, null)).toBe(0);
});
