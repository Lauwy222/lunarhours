export function result(
  sale: number | null,
  materials: number | null,
  minutes: number,
  settings: {
    sale_vat: number;
    material_vat: number;
    other_cents: number | null;
    hourly_cents: number | null;
  } | null,
) {
  if (
    !settings ||
    sale == null ||
    materials == null ||
    settings.other_cents == null ||
    settings.hourly_cents == null
  )
    return null;
  const revenue = Math.round((sale * 100) / (100 + settings.sale_vat));
  const netMaterials = Math.round(
    (materials * 100) / (100 + settings.material_vat),
  );
  const labour = Math.round((settings.hourly_cents * minutes) / 60);
  const cost = labour + netMaterials + settings.other_cents,
    profit = revenue - cost;
  return {
    revenue,
    netMaterials,
    labour,
    cost,
    profit,
    margin: revenue ? (profit / revenue) * 100 : null,
  };
}

export function proposed(
  free: number,
  rule: { minimum: number; target: number } | null,
) {
  return rule && free <= rule.minimum ? Math.max(0, rule.target - free) : 0;
}
