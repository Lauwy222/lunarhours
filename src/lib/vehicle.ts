export const roofs = {
  "": "Nog onbekend",
  solid: "Dicht dak",
  panorama: "Vast panoramadak",
  sliding: "Schuifdak",
  tilting: "Kanteldak",
  panorama_sliding: "Panoramadak met schuifdak",
  convertible: "Cabriolet",
  other: "Anders",
};
export const vehicleOptions = {
  shade: "Zonnescherm in dak",
  roof_rails: "Dakrails",
  black_headliner: "Zwarte hemel",
  star_headliner: "Sterrenhemel",
  ambient: "Sfeerverlichting",
  heated_seats: "Stoelverwarming",
};
export const plateKey = (value: string) =>
  value.toUpperCase().replace(/[\s-]/g, "");

export async function lookupPlate(plate: string, signal: AbortSignal) {
  const key = plateKey(plate);
  if (!/^[A-Z0-9]{6}$/.test(key))
    throw new Error(
      "Vul voor RDW een Nederlands kenteken van zes letters en cijfers in.",
    );
  const url = new URL("https://opendata.rdw.nl/resource/m9d7-ebf2.json");
  url.searchParams.set("kenteken", key);
  url.searchParams.set(
    "$select",
    "kenteken,merk,handelsbenaming,datum_eerste_toelating,eerste_kleur,variant,uitvoering,inrichting",
  );
  let rows: unknown;
  try {
    const response = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new Error();
    rows = await response.json();
  } catch {
    throw new Error(
      "RDW is nu niet bereikbaar. Probeer het opnieuw of vul de auto handmatig in.",
    );
  }
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.kenteken !== key)
    throw new Error(
      "Geen voertuig gevonden. Controleer het kenteken of vul de auto handmatig in.",
    );
  const row = rows[0];
  const value = (name: string, max = 120) => {
    const field = row[name];
    if (
      typeof field !== "string" ||
      field.length > max ||
      /^(?:N\.V\.T\.?|NIET GEREGISTREERD|ONBEKEND|NIET VAN TOEPASSING)$/i.test(
        field.trim(),
      )
    )
      return "";
    return field.trim();
  };
  const date = String(row.datum_eerste_toelating ?? "");
  const iso = date.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  return {
    make: value("merk", 60),
    model: value("handelsbenaming", 80),
    color: value("eerste_kleur", 60),
    body_type: value("inrichting", 80),
    rdw_variant: value("variant"),
    rdw_version: value("uitvoering"),
    first_registration:
      /^\d{8}$/.test(date) &&
      Number.isFinite(Date.parse(iso)) &&
      new Date(iso).toISOString().startsWith(iso)
        ? iso
        : "",
  };
}
