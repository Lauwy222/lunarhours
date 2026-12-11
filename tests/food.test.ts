import { describe, expect, it } from "vitest";
import { catalogCode, classifyFood, normalizeBarcode, parseFoodResponse } from "../supabase/functions/_shared/food";

describe("Eten en drinken", () => {
  it("herkent dezelfde UPC op scanners met en zonder voorloopnul", () => {
    expect(normalizeBarcode("036000291452")).toBe("00036000291452");
    expect(normalizeBarcode("0 036000 291452")).toBe(normalizeBarcode("036000291452"));
    expect(catalogCode(normalizeBarcode("96385074")!)).toBe("96385074");
    expect(catalogCode(normalizeBarcode("3017620422003")!)).toBe("3017620422003");
    for (const bad of ["00000000", "123", "3017620422004", "https://example.com"]) {
      expect(normalizeBarcode(bad)).toBeNull();
    }
  });
  it("geeft een Nederlandse naam en de specifiekste categorie", () => {
    const code = "3017620422003";
    const product = { product_name_nl: "Energiedrank", product_name: "Energy drink", brands: "Test", quantity: "250 ml",
      categories_tags: ["en:beverages", "en:sodas", "en:energy-drinks"] };
    const body = { status: 1, code, product };
    expect(parseFoodResponse(body, normalizeBarcode(code)!)).toMatchObject({ name: "Test Energiedrank 250 ml", category: "energy_drink" });
    expect(parseFoodResponse(body, normalizeBarcode("96385074")!)).toBeNull();
    expect(parseFoodResponse({ ...body, status: 0 }, normalizeBarcode(code)!)).toBeNull();
    expect(classifyFood(["en:beverages", "en:waters"])).toBe("water");
    expect(classifyFood(["en:snacks", "en:plant-based-foods"])).toBe("snack");
    expect(classifyFood([], "Cola zero")).toBe("soft_drink");
    expect(classifyFood(null)).toBe("other");
  });
});
