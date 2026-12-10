import { createClient } from "npm:@supabase/supabase-js@2.110.0";
import { normalizeBarcode, parseFoodResponse, type FoodSuggestion } from "../_shared/food.ts";

const origins = new Set(["https://hrs.lunarcustoms.com", "http://127.0.0.1:5173", "http://localhost:5173"]);
const cache = new Map<string, { product: FoodSuggestion | null; expires: number }>();
const requests: number[] = [];
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = { "Content-Type": "application/json", "Cache-Control": "no-store", Vary: "Origin" };
  if (origins.has(origin)) Object.assign(headers, { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" });
  const reply = (status: number, message: string, product: FoodSuggestion | null = null) => new Response(JSON.stringify({ message, product }), { status, headers });
  if (origin && !origins.has(origin)) return reply(403, "Geen toegang.");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, "Gebruik POST.");
  try {
    const bearer = req.headers.get("authorization");
    if (!bearer?.startsWith("Bearer ")) return reply(401, "Log opnieuw in.");
    const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: bearer } }, auth: { persistSession: false, autoRefreshToken: false } });
    const [user, claims] = await Promise.all([caller.auth.getUser(bearer.slice(7)), caller.auth.getClaims(bearer.slice(7))]);
    if (user.error || claims.error || !user.data.user || claims.data?.claims.sub !== user.data.user.id) return reply(401, "Log opnieuw in.");
    const { data: profile, error } = await caller.from("profiles").select("role,is_active").eq("id", user.data.user.id).single();
    if (error || !profile?.is_active || (profile.role === "admin" && claims.data.claims.aal !== "aal2")) return reply(403, "Geen toegang.");
    const text = await req.text();
    if (text.length > 1000) return reply(400, "Ongeldige barcode.");
    let input: unknown;
    try { input = JSON.parse(text); } catch { return reply(400, "Ongeldige barcode."); }
    const raw = input && typeof input === "object" && "barcode" in input ? input.barcode : null;
    const barcode = typeof raw === "string" ? normalizeBarcode(raw) : null;
    if (!barcode) return reply(400, "Ongeldige EAN/UPC-barcode.");
    const hit = cache.get(barcode);
    if (hit && hit.expires > Date.now()) return reply(200, hit.product ? "Product herkend." : "Product onbekend.", hit.product);
    while (requests.length && requests[0] < Date.now() - 60000) requests.shift();
    if (requests.length >= 10) return reply(429, "Even wachten: productherkenning is tijdelijk beperkt.");
    requests.push(Date.now());
    const code = barcode.startsWith("0") ? barcode.slice(1) : barcode;
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=code,product_name,product_name_nl,brands,quantity,categories_tags`, {
      headers: { "User-Agent": "LUNARHRS/0.1 (https://hrs.lunarcustoms.com)", Accept: "application/json" },
      signal: AbortSignal.timeout(8000), redirect: "error",
    });
    if (!response.ok && response.status !== 404) return reply(503, "Productherkenning is tijdelijk niet beschikbaar. Probeer later of vul het product zelf in.");
    const product = response.status === 404 ? null : parseFoodResponse(await response.json(), barcode);
    if (cache.size >= 256) cache.delete(cache.keys().next().value!);
    cache.set(barcode, { product, expires: Date.now() + (product ? 86400000 : 300000) });
    return reply(200, product ? "Product herkend. Controleer naam en categorie." : "Geen product gevonden. Je kunt het handmatig toevoegen.", product);
  } catch { return reply(503, "Productherkenning is tijdelijk niet beschikbaar. Je kunt het product handmatig toevoegen."); }
});
