export function validPublicConfiguration(
  url: string | undefined,
  key: string | undefined,
): boolean {
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    // The host is also used as an exact CSP source in the built Worker.
    if (!/^[a-z0-9.:[\]-]+$/i.test(parsed.hostname)) return false;
    const local =
      parsed.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !local) return false;
    if (key.startsWith("sb_publishable_")) return true;
    // The local Supabase CLI can still expose a legacy anon JWT.
    if (local && key.startsWith("eyJ")) {
      const claims = JSON.parse(
        atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      ) as { role?: string };
      return claims.role === "anon";
    }
  } catch {
    return false;
  }
  return false;
}
