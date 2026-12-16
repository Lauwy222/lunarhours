import { createClient } from "npm:@supabase/supabase-js@2.110.0";
import nodemailer from "npm:nodemailer@10.6.7";
import { message, sender, teamMessage, type Delivery } from "./mail.ts";
import {
  listDocuments,
  moneybird,
  searchContacts,
  summary,
} from "./moneybird.ts";

const env = (key: string) => Deno.env.get(key) ?? "";
const url = env("SUPABASE_URL"),
  password = env("LUNAR_SMTP_PASSWORD"),
  mb = env("MONEYBIRD_TOKEN"),
  administration = env("MONEYBIRD_ADMINISTRATION_ID");
const origin = "https://hrs.lunarcustoms.com";
const headers = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers });
function mailer() {
  const host = env("LUNAR_SMTP_HOST") || "smtp.gmail.com";
  return nodemailer.createTransport({
    host,
    port: 465,
    secure: true,
    auth: {
      user: env("LUNAR_SMTP_USER").trim() || sender,
      pass: host === "smtp.gmail.com" ? password.replace(/\s/g, "") : password,
    },
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}
function smtpHint(error: unknown) {
  const e = error as { message?: string; response?: string };
  const server = String(e.response || e.message || "");
  if (/application.specific|app.?password|InvalidSecondFactor/i.test(server))
    return "app_password";
  if (/web browser|web login|browser login|WebLoginRequired/i.test(server))
    return "browser";
  if (/credentials not accepted|badcredentials/i.test(server))
    return "credentials";
  return "unknown";
}
async function dispatch(proof: string, probe: boolean) {
  const db = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  async function call(act: string, d: Record<string, unknown> = {}) {
    const { data, error } = await db.rpc("mail_worker", {
      act,
      d: { ...d, proof },
    });
    if (error) throw new Error("Denied");
    return data;
  }
  await call("check", { ready: false });
  const configured = {
    mail: !!password,
    moneybird: !!mb && !!administration,
    administrationVerified: false,
  };
  if (probe && configured.moneybird) {
    try {
      const res = await fetch(
        "https://moneybird.com/api/v2/administrations.json",
        {
          headers: { Authorization: "Bearer " + mb },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        },
      );
      if (res.ok)
        configured.administrationVerified = (await res.json()).some(
          (a: { id: string }) => String(a.id) === administration,
        );
    } catch {
      /* no record details in diagnostics */
    }
  }
  if (probe && !password) return json(configured);
  if (!password) return json({ sent: 0 }, 503);
  const smtp = mailer();
  try {
    try {
      await smtp.verify();
    } catch (e) {
      const failure = e as {
        code?: string;
        responseCode?: number;
        message?: string;
      };
      const reason = String(failure.message ?? "");
      const code = String(failure.code ?? "");
      if (probe)
        return json({
          ...configured,
          verified: false,
          code: /^E[A-Z_]{1,22}$/.test(code) ? code : "unknown",
          smtpStatus: Number(failure.responseCode) || null,
          hint: smtpHint(failure),
          defaultUser:
            !env("LUNAR_SMTP_USER").trim() ||
            env("LUNAR_SMTP_USER").trim() === sender,
          unsupported: /not implemented|not supported/i.test(reason),
          denied: /permission|forbidden/i.test(reason),
          timeout: /timeout/i.test(reason),
        });
      return json({ sent: 0 }, 503);
    }
    await call("check", { ready: true });
    if (probe) return json({ ...configured, verified: true });
    const stop = Date.now() + 45000;
    let sent = 0;
    while (Date.now() < stop && sent < 12) {
      const row = (await call("claim")) as Delivery | null;
      if (!row) break;
      try {
        const info = await smtp.sendMail(message(row));
        if (!info.accepted?.length) throw new Error("Rejected");
      } catch {
        await call("finish", { id: row.id, status: "uncertain" });
        break;
      }
      await call("finish", { id: row.id, status: "sent" });
      sent++;
    }
    return json({ sent });
  } finally {
    smtp.close();
  }
}
async function availability(
  actor: string,
  d: { id: string; revision: number; pending: boolean; signature?: string },
) {
  if (!password) return json({ problem: "smtp" });
  if (
    typeof d.id !== "string" ||
    !Number.isInteger(d.revision) ||
    typeof d.pending !== "boolean" ||
    (d.signature !== undefined &&
      (typeof d.signature !== "string" || !/^[a-f0-9]{64}$/.test(d.signature)))
  )
    return json({}, 400);
  const service = createClient(url, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const smtp = d.signature ? mailer() : null;
  try {
    if (smtp) {
      try {
        await smtp.verify();
      } catch {
        return json({ problem: "smtp" });
      }
    }
    const { data, error } = await service.rpc("team_availability", {
      p_actor: actor,
      p_event: d.id,
      p_revision: d.revision,
      p_pending: d.pending,
      p_confirm: d.signature ?? null,
    });
    if (error || !data)
      return json({
        problem: error?.message === "recent_request" ? "recent" : "stale",
      });
    if (!smtp)
      return json({
        signature: data.signature,
        skipped: data.skipped,
        people: data.people.map((p: { name: string; added: boolean }) => ({
          name: p.name,
          added: p.added,
        })),
      });
    const failed: string[] = [];
    let sent = 0;
    for (const person of data.people) {
      try {
        const info = await smtp.sendMail(teamMessage(data, person.email));
        if (!info.accepted?.length) throw new Error("Rejected");
        sent++;
      } catch {
        failed.push(person.name);
      }
    }
    return json({ sent, failed });
  } finally {
    smtp?.close();
  }
}
Deno.serve(async (req) => {
  if (req.headers.has("origin") && req.headers.get("origin") !== origin)
    return json({}, 403);
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({}, 405);
  try {
    const raw = await req.text();
    if (raw.length > 1024) return json({}, 400);
    const d = JSON.parse(raw);
    if (typeof d.proof === "string" && /^[a-f0-9]{64}$/.test(d.proof))
      return await dispatch(d.proof, d.probe === true);
    const bearer = req.headers.get("Authorization");
    if (!bearer?.startsWith("Bearer ")) return json({}, 401);
    const db = createClient(url, env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: bearer } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const jwt = bearer.slice(7);
    const [user, claims] = await Promise.all([
      db.auth.getUser(jwt),
      db.auth.getClaims(jwt),
    ]);
    if (
      user.error ||
      claims.error ||
      !user.data.user ||
      claims.data?.claims.sub !== user.data.user.id ||
      claims.data.claims.aal !== "aal2"
    )
      return json({}, 403);
    const profile = await db
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.data.user.id)
      .single();
    if (profile.data?.role !== "admin" || !profile.data.is_active)
      return json({}, 403);
    if (d.action === "availability")
      return await availability(user.data.user.id, d);
    if (d.action === "verify" && password) {
      const smtp = mailer();
      try {
        await smtp.verify();
        return json({ verified: true });
      } catch (e) {
        return json({
          verified: false,
          hint: smtpHint(e),
          smtpStatus:
            Number((e as { responseCode?: number }).responseCode) || null,
        });
      } finally {
        smtp.close();
      }
    }
    if (d.action === "status")
      return json({ mail: !!password, moneybird: !!mb && !!administration });
    if (!mb || !administration) return json({}, 400);
    if (d.action === "contacts")
      return json(await searchContacts(mb, administration, d.query));
    if (!["documents", "summary", "import"].includes(d.action))
      return json({}, 400);
    const { data: order, error } = await db.rpc("orders", {
      p_action: "detail",
      p_data: { id: d.order },
    });
    if (error || !order || order.id !== d.order) return json({}, 403);
    if (d.action === "documents")
      return json(
        await listDocuments(mb, administration, d.kind, d.contactId, d.page),
      );
    const selection =
      "contactId" in d || "documentId" in d
        ? { contactId: d.contactId, documentId: d.documentId }
        : undefined;
    if (d.action === "summary")
      return json(
        await summary(mb, administration, d.kind, d.number, selection),
      );
    const bytes = await moneybird(
      mb,
      administration,
      d.kind,
      d.number,
      selection,
    );
    return new Response(bytes, {
      headers: {
        ...headers,
        "Content-Type": "application/pdf",
        "Content-Disposition": "attachment; filename=document.pdf",
      },
    });
  } catch {
    return json({ error: "Niet beschikbaar" }, 400);
  }
});
