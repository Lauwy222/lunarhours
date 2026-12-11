export const foodCategories = {
  water: "Water", soft_drink: "Frisdrank", energy_drink: "Energiedrank",
  coffee_tea: "Koffie & thee", drink: "Overige dranken", snack: "Snacks",
  food: "Eten", other: "Nog indelen",
} as const;
export type FoodCategory = keyof typeof foodCategories;
export type FoodSuggestion = { barcode: string; name: string; category: FoodCategory; source: "openfoodfacts" };

export function normalizeBarcode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "");
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) || /^0+$/.test(code)) return null;
  const canonical = code.padStart(14, "0");
  const sum = [...canonical].reduce((n, digit, i) => n + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return sum % 10 === 0 ? canonical : null;
}
export function catalogCode(gtin: string): string {
  if (gtin.startsWith("000000")) return gtin.slice(-8);
  return gtin.startsWith("0") ? gtin.slice(1) : gtin;
}
export function classifyFood(tags: unknown, name = ""): FoodCategory {
  const values = Array.isArray(tags) ? tags.filter((t): t is string => typeof t === "string") : [];
  const has = (...words: string[]) => words.some((word) => values.includes(`en:${word}`));
  if (has("energy-drinks") || /\b(energy drinks?|energiedrank|red bull|monster energy)\b/i.test(name)) return "energy_drink";
  if (has("waters", "mineral-waters", "spring-waters")) return "water";
  if (has("coffees", "teas", "coffee-drinks", "iced-teas", "iced-coffees")) return "coffee_tea";
  if (has("sodas", "soft-drinks", "carbonated-drinks", "colas", "lemonades") || /\b(cola|sinas|frisdrank|sprite|fanta)\b/i.test(name)) return "soft_drink";
  if (has("beverages", "drinks")) return "drink";
  if (has("snacks", "sweet-snacks", "salty-snacks", "biscuits", "chocolates", "crisps") || /\b(chips|koekjes|repen|snickers|chocoladereep|snoep)\b/i.test(name)) return "snack";
  if (/\b(bronwater|mineraalwater|spa blauw|spa rood)\b/i.test(name)) return "water";
  if (has("foods", "meals", "sandwiches", "fruits", "dairies", "breads", "cereals-and-potatoes",
    "plant-based-foods", "breakfasts", "spreads", "sweet-spreads", "breakfast-cereals", "soups", "cheeses")) return "food";
  return "other";
}
export function parseFoodResponse(data: unknown, barcode: string): FoodSuggestion | null {
  if (!data || typeof data !== "object") return null;
  const body = data as Record<string, unknown>;
  if (body.status !== 1 || typeof body.code !== "string" || normalizeBarcode(body.code) !== barcode || !body.product || typeof body.product !== "object") return null;
  const product = body.product as Record<string, unknown>;
  const clean = (value: unknown) => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120) : "";
  let name = clean(product.product_name_nl) || clean(product.product_name);
  if (!name) return null;
  const brand = clean(product.brands).split(",")[0];
  const quantity = clean(product.quantity);
  if (brand && !name.toLowerCase().includes(brand.toLowerCase())) name = `${brand} ${name}`;
  if (quantity && !name.toLowerCase().includes(quantity.toLowerCase())) name += ` ${quantity}`;
  return { barcode, name: name.slice(0, 120), category: classifyFood(product.categories_tags, name), source: "openfoodfacts" };
}
