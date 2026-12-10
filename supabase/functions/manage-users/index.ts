import { existingAccount, invitationError } from "./invitation-error.ts";
import { createClient } from "npm:@supabase/supabase-js@2.110.0";

const origins = new Set([
  "https://hrs.lunarcustoms.com",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
]);
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (origins.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] =
      "authorization, apikey, content-type, x-client-info";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
  }
  const reply = (
    status: number,
    message: string,
    extra: Record<string, unknown> = {},
  ) => new Response(JSON.stringify({ message, ...extra }), { status, headers });
  if (origin && !origins.has(origin)) return reply(403, "Geen toegang.");
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, "Gebruik POST.");
  try {
    const bearer = req.headers.get("authorization");
    if (!bearer?.startsWith("Bearer ")) return reply(401, "Log opnieuw in.");
    const token = bearer.slice(7);
    const url = Deno.env.get("SUPABASE_URL")!;
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: bearer } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Both server validity and cryptographically verified AAL, never decoded-only claims.
    const [user, claims] = await Promise.all([
      caller.auth.getUser(token),
      caller.auth.getClaims(token),
    ]);
    if (
      user.error ||
      claims.error ||
      !user.data.user ||
      claims.data?.claims.sub !== user.data.user.id
    )
      return reply(401, "Log opnieuw in.");
    if (claims.data.claims.aal !== "aal2")
      return reply(403, "Tweestapsverificatie is verplicht.");
    const profile = await caller
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.data.user.id)
      .single();
    if (
      profile.error ||
      profile.data.role !== "admin" ||
      !profile.data.is_active
    )
      return reply(403, "Geen toegang.");

    const text = await req.text();
    if (text.length > 8000) return reply(400, "Verzoek te groot.");
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, "Ongeldige invoer.");
    }
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      !["list", "invite", "deactivate", "reactivate"].includes(
        String(body.action),
      )
    )
      return reply(400, "Onbekende actie.");
    // The secret client is constructed only AFTER live role/status/AAL validation.
    const service = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    async function* accountPages() {
      for (let page = 1; ; page++) {
        const { data, error } = await service.auth.admin.listUsers({ page, perPage: 500 });
        if (error) throw error;
        yield data.users;
        if (data.users.length < 500) return;
      }
    }

    if (body.action === "list") {
      const accounts: { id: string; email: string }[] = [];
      for await (const users of accountPages()) {
        accounts.push(...users.map((u) => ({ id: u.id, email: u.email ?? "" })));
      }
      return reply(200, "Accounts geladen.", { accounts });
    }
    if (body.action === "invite") {
      const email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        !name ||
        name.length > 120
      )
        return reply(400, "Controleer naam en e-mailadres.");
      for await (const users of accountPages()) {
        if (users.some((u) => u.email?.toLowerCase() === email)) {
          return reply(existingAccount.status, existingAccount.message);
        }
      }
      const invitation = await service.auth.admin.inviteUserByEmail(email, {
        redirectTo: (origins.has(origin) ? origin : "https://hrs.lunarcustoms.com") + "/auth/callback",
      });
      if (invitation.error) {
        const { status, message } = invitationError(invitation.error);
        return reply(status, message);
      }
      if (!invitation.data.user)
        return reply(502, "Accountaanmaak niet bevestigd. Controleer het overzicht voordat je opnieuw uitnodigt.");
      const id = invitation.data.user.id;
      const activated = await service
        .from("profiles")
        .update({ display_name: name, is_active: true })
        .eq("id", id)
        .eq("role", "member")
        .select("id")
        .single();
      if (activated.error) {
        return reply(
          500,
          "Account aangemaakt. Activatie niet bevestigd. Controleer het overzicht en heractiveer zo nodig het bestaande teamlid.",
        );
      }
      return reply(200, "Uitnodiging verstuurd.");
    }
    if (typeof body.user_id !== "string" || !uuid.test(body.user_id))
      return reply(400, "Ongeldig account.");
    const target = await service
      .from("profiles")
      .select("id,role")
      .eq("id", body.user_id)
      .single();
    if (target.error || target.data.role !== "member")
      return reply(403, "Alleen teamlidaccounts mogen worden gewijzigd.");
    if (body.action === "deactivate") {
      const blocked = await service
        .from("profiles")
        .update({ is_active: false })
        .eq("id", body.user_id)
        .eq("role", "member")
        .select("id")
        .single();
      if (blocked.error) return reply(500, "Deactiveren is niet gelukt.");
      const ban = await service.auth.admin.updateUserById(body.user_id, {
        ban_duration: "876000h",
      });
      if (ban.error)
        return reply(
          200,
          "Datatoegang is geblokkeerd. Loginblokkade is niet bevestigd; controleer dit in Supabase.",
        );
      return reply(
        200,
        "Account gedeactiveerd. Ook bestaande sessies hebben geen datatoegang meer.",
      );
    }
    const unban = await service.auth.admin.updateUserById(body.user_id, {
      ban_duration: "none",
    });
    if (unban.error)
      return reply(
        500,
        "Heractiveren is niet gelukt; datatoegang blijft geblokkeerd.",
      );
    const restored = await service
      .from("profiles")
      .update({ is_active: true })
      .eq("id", body.user_id)
      .eq("role", "member")
      .select("id")
      .single();
    if (restored.error)
      return reply(
        500,
        "Datatoegang blijft geblokkeerd. Probeer heractiveren opnieuw.",
      );
    return reply(200, "Account geheractiveerd.");
  } catch {
    return reply(
      500,
      "Actie niet afgerond. Controleer het accountoverzicht voordat je opnieuw probeert.",
    );
  }
});
