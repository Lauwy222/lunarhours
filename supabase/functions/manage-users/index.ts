import { createClient } from "npm:@supabase/supabase-js@2.110.0";
import { invitationFailure, invitationUrl } from "./invitation.ts";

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
  ) =>
    new Response(
      JSON.stringify({ source: "manage-users", message, ...extra }),
      { status, headers },
    );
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
      !["list", "invite", "invite_link", "deactivate", "reactivate"].includes(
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

    if (body.action === "list") {
      const accounts: { id: string; email: string; pending: boolean }[] = [];
      for (let page = 1; ; page++) {
        const { data, error } = await service.auth.admin.listUsers({
          page,
          perPage: 500,
        });
        if (error) return reply(500, "Accounts laden is niet gelukt.");
        accounts.push(
          ...data.users.map((u) => ({
            id: u.id,
            email: u.email ?? "",
            pending: Boolean(
              u.invited_at && !u.email_confirmed_at && !u.last_sign_in_at,
            ),
          })),
        );
        if (data.users.length < 500) break;
      }
      return reply(200, "Accounts geladen.", { accounts });
    }
    if (body.action === "invite" || body.action === "invite_link") {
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
      const manual = body.action === "invite_link";
      let existingId: string | undefined;
      if (manual) {
        for (let page = 1; ; page++) {
          const result = await service.auth.admin.listUsers({
            page,
            perPage: 500,
          });
          if (result.error)
            return reply(
              503,
              "Het team kon niet worden gecontroleerd. Probeer opnieuw.",
            );
          const found = result.data.users.find(
            (u) => u.email?.toLowerCase() === email,
          );
          if (found) {
            if (
              !found.invited_at ||
              found.email_confirmed_at ||
              found.last_sign_in_at
            )
              return reply(
                409,
                "Dit account bestaat al. Gebruik het teamoverzicht.",
              );
            const target = await service
              .from("profiles")
              .select("role,is_active")
              .eq("id", found.id)
              .single();
            if (
              target.error ||
              target.data.role !== "member" ||
              !target.data.is_active
            )
              return reply(409, "Controleer eerst de status van dit teamlid.");
            existingId = found.id;
            break;
          }
          if (result.data.users.length < 500) break;
        }
      }
      const invitation = manual
        ? await service.auth.admin.generateLink({ type: "invite", email })
        : await service.auth.admin.inviteUserByEmail(email, {
            redirectTo: "https://hrs.lunarcustoms.com/auth/callback",
          });
      if (invitation.error || !invitation.data.user) {
        const failure = invitationFailure(
          invitation.error,
          manual ? "link" : "email",
        );
        return reply(failure.status, failure.message);
      }
      const invited = invitation.data.user;
      const id = invited.id;
      const link =
        "properties" in invitation.data
          ? invitationUrl(email, invited, invitation.data.properties)
          : null;
      if (manual && !link)
        return reply(
          409,
          "Er is geen nieuwe uitnodiging beschikbaar voor dit account.",
        );
      if (existingId) {
        if (existingId !== id)
          return reply(409, "Controleer het teamoverzicht.");
        return reply(
          200,
          "De uitnodigingslink is vernieuwd. De eerdere link vervalt.",
          { link },
        );
      }
      const activated = await service
        .from("profiles")
        .update({ display_name: name, is_active: true })
        .eq("id", id)
        .eq("role", "member")
        .select("id")
        .single();
      if (activated.error) {
        await service
          .from("profiles")
          .update({ is_active: false })
          .eq("id", id)
          .eq("role", "member");
        return reply(
          500,
          "Account aangemaakt, maar niet geactiveerd. Controleer het inactieve account voordat je heractiveert.",
        );
      }
      return manual
        ? reply(200, "Uitnodigingslink gemaakt. Er is geen e-mail verzonden.", {
            link,
          })
        : reply(200, "Uitnodiging verstuurd.");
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
