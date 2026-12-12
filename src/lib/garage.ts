export const garageCategories: Record<string, string> = {
  fibres: "Fibres",
  starlight: "Sterrenhemels en modules",
  wiring: "Kabels en connectoren",
  lighting: "Led- en sfeerverlichting",
  film: "Folie en tint",
  trim: "Interieur en bekleding",
  part: "Overige onderdelen",
  material: "Overige materialen",
};
export function garageMatch(
  product: { name: string; category: string; barcode: string | null },
  term: string,
) {
  const key = (value: string) =>
    value
      .toLowerCase()
      .replace(/fibers?/g, "fibre")
      .replace(/fibres/g, "fibre")
      .replace(/[-\s]/g, "");
  return [
    product.name,
    product.barcode ?? "",
    garageCategories[product.category] ?? "",
  ].some((s) => key(s).includes(key(term)));
}
