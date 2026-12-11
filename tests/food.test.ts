import { describe, expect, it } from "vitest";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, RGBLuminanceSource } from "@zxing/library";
import { catalogCode, classifyFood, normalizeBarcode, parseFoodResponse } from "../supabase/functions/_shared/food";

describe("Eten en drinken", () => {
  it("leest een EAN-13-beeld en herkent de bijbehorende verpakking als eten", () => {
    // Independent EAN-13 bars for 3017620422003 with quiet zones on both sides.
    const bars = [
      "000000000000", "101", "0001101", "0011001", "0010001", "0000101",
      "0011011", "0001101", "01010", "1011100", "1101100", "1101100",
      "1110010", "1110010", "1000010", "101", "000000000000",
    ].join("");
    const width = bars.length * 3;
    const pixels = Uint8ClampedArray.from({ length: width * 100 }, (_, i) =>
      bars[Math.floor((i % width) / 3)] === "1" ? 0 : 255,
    );
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, width, 100)));
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.ITF]]]);
    const code = new BrowserMultiFormatReader(hints).decodeBitmap(bitmap).getText();
    expect(code).toBe("3017620422003");
    const product = { product_name_nl: "Nutella", brands: "Nutella", quantity: "400 g",
      categories_tags: ["en:breakfasts", "en:spreads", "en:sweet-spreads"] };
    expect(parseFoodResponse({ status: 1, code, product }, normalizeBarcode(code)!))
      .toMatchObject({ name: "Nutella 400 g", category: "food" });
  });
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
