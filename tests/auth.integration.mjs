// Real Supabase Auth/JWT tests. NEVER targets the hosted project.
// Requires a fresh, disposable local Supabase stack and .tmp/local-status.json.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
let url, key, service, a, b, admin, adminAal1, aid, bid, adminId;
function sql(query) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_lunarhours",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-tA",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: query, encoding: "utf8" },
  ).trim();
}
function ok(result) {
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}
function denied(result) {
  assert.ok(
    result.error || !result.data || result.data.length === 0,
    "Request must not expose or mutate a row",
  );
}
function uuid(value) {
  assert.match(value, /^[0-9a-f-]{36}$/);
  return value;
}
function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "").toUpperCase()]
    .map((c) => {
      const index = alphabet.indexOf(c);
      assert.ok(index >= 0);
      return index.toString(2).padStart(5, "0");
    })
    .join("");
  const bytes = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", bytes).update(counter).digest(),
    offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(
    6,
    "0",
  );
}
async function user(name, role = "member") {
  const email = `${name}-${randomUUID()}@lunarhrs.test`,
    password = `Test-${randomUUID()}!`;
  const created = ok(
    await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    }),
  );
  const id = uuid(created.user.id);
  // Bootstrap ONLY inside the fixed local container. No service-role role grants.
  sql(
    `update public.profiles set is_active=true,role='${role}' where id='${id}';`,
  );
  const client = createClient(url, key, options);
  const signed = ok(await client.auth.signInWithPassword({ email, password }));
  return { client, id, token: signed.session.access_token };
}
before(async () => {
  assert.equal(
    process.env.LUNARHRS_TEST_DISPOSABLE,
    "1",
    "Explicit disposable-test flag required",
  );
  const status = JSON.parse(
    readFileSync(".tmp/local-status.json", "utf8").replace(/^\uFEFF/, ""),
  );
  url = status.API_URL;
  key = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  assert.equal(
    url,
    "http://127.0.0.1:54321",
    "Only the fixed local test URL is allowed",
  );
  assert.ok(
    key && status.SERVICE_ROLE_KEY,
    "Local status must contain API keys",
  );
  assert.equal(
    sql("select count(*) from public.profiles;"),
    "0",
    "Use a fresh local stack; existing data is not disposable by default",
  );
  service = createClient(url, status.SERVICE_ROLE_KEY, options);
  const ua = await user("member-a"),
    ub = await user("member-b"),
    ud = await user("admin", "admin");
  a = ua.client;
  aid = ua.id;
  b = ub.client;
  bid = ub.id;
  admin = ud.client;
  adminId = ud.id;
  adminAal1 = createClient(url, key, {
    ...options,
    global: { headers: { Authorization: `Bearer ${ud.token}` } },
  });
});

test("anonymous access and public signup are blocked", async () => {
  const anon = createClient(url, key, options);
  denied(await anon.from("profiles").select("*"));
  assert.ok(
    (
      await anon.auth.signUp({
        email: `blocked-${randomUUID()}@lunarhrs.test`,
        password: randomUUID(),
      })
    ).error,
  );
});
test("real member JWT isolates entries and protects owner/role columns", async () => {
  const fields = {
    user_id: aid,
    started_at: "2020-11-10T08:00:00Z",
    ended_at: "2020-11-10T09:00:00Z",
    category: "customer",
    description: "Integration test",
  };
  const own = ok(await a.from("time_entries").insert(fields).select().single());
  denied(await b.from("time_entries").select("*").eq("id", own.id));
  denied(
    await b
      .from("time_entries")
      .update({ description: "Forbidden" })
      .eq("id", own.id)
      .select(),
  );
  denied(await b.from("time_entries").delete().eq("id", own.id).select());
  assert.ok(
    (await b.from("time_entries").insert({ ...fields, user_id: aid })).error,
  );
  assert.ok(
    (await a.from("time_entries").update({ user_id: bid }).eq("id", own.id))
      .error,
  );
  assert.ok(
    (await a.from("profiles").update({ role: "admin" }).eq("id", aid)).error,
  );
  assert.equal(
    ok(
      await a
        .from("time_entries")
        .select("description")
        .eq("id", own.id)
        .single(),
    ).description,
    "Integration test",
  );
});
test("admin AAL1 is blocked; verified TOTP produces actual AAL2 access", async () => {
  denied(await adminAal1.from("time_entries").select("*"));
  assert.ok(
    (
      await adminAal1.rpc("manage_product", {
        p_id: null,
        p_name: "Denied",
        p_unit: "stuk",
        p_active: true,
      })
    ).error,
  );
  const factor = ok(
    await admin.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Local integration only",
    }),
  );
  ok(
    await admin.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totp(factor.totp.secret),
    }),
  );
  assert.equal(
    ok(await admin.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel,
    "aal2",
  );
  assert.equal(ok(await admin.from("profiles").select("id")).length, 3);
  assert.equal(ok(await admin.from("time_entries").select("id")).length, 1);
});
test("an AAL2 admin can invite three different members and retries preserve existing accounts", async () => {
  const invite = (client, email, name) => client.functions.invoke("manage-users", {
    body: { action: "invite", email, name },
  });
  const emails = Array.from({ length: 3 }, () => `invite-${randomUUID()}@lunarhrs.test`);
  for (const client of [a, adminAal1]) {
    const { error } = await invite(client, emails[0], "Unauthorized");
    assert.equal(error?.context?.status, 403);
  }
  for (const [index, email] of emails.entries()) {
    ok(await invite(admin, email, `Invited member ${index}`));
  }
  const accounts = ok(await service.auth.admin.listUsers()).users;
  for (const [index, email] of emails.entries()) {
    const matches = accounts.filter((user) => user.email === email);
    assert.equal(matches.length, 1);
    const profile = ok(await service.from("profiles").select("display_name,is_active,role")
      .eq("id", matches[0].id).single());
    assert.deepEqual(profile, { display_name: `Invited member ${index}`, is_active: true, role: "member" });
  }
  const id = accounts.find((u) => u.email === emails[0]).id;
  ok(await service.from("profiles").update({ is_active: false }).eq("id", id));
  const retry = await invite(admin, emails[0].toUpperCase(), "Duplicate");
  assert.equal(retry.error?.context?.status, 409);
  assert.match((await retry.error.context.json()).message, /bestaat al/);
  const profile = ok(await service.from("profiles").select("display_name,is_active").eq("id", id).single());
  assert.deepEqual(profile, { display_name: "Invited member 0", is_active: false });
});
test("simultaneous overlapping inserts accept exactly one request", async () => {
  const fields = {
    user_id: aid,
    started_at: "2020-11-11T08:00:00Z",
    ended_at: "2020-11-11T09:00:00Z",
    category: "internal",
    description: "Race test",
  };
  const results = await Promise.all([
    a.from("time_entries").insert(fields),
    a.from("time_entries").insert(fields),
  ]);
  assert.equal(results.filter((r) => !r.error).length, 1);
  assert.equal(results.find((r) => r.error)?.error.code, "23P01");
});
test("last-item concurrency, idempotency, cross-actor conflict and reversal", async () => {
  const product = ok(
    await admin.rpc("manage_product", {
      p_id: null,
      p_name: "Local test drink",
      p_unit: "blikje",
      p_active: true,
    }),
  );
  ok(
    await admin.rpc("move_stock", {
      p_id: randomUUID(),
      p_product: product.id,
      p_kind: "adjust",
      p_delta: 1,
      p_notes: "Initial test stock",
    }),
  );
  const request = {
    p_id: randomUUID(),
    p_product: product.id,
    p_kind: "consume",
    p_delta: -1,
  };
  const [ra, rb] = await Promise.all([
    a.rpc("move_stock", request),
    b.rpc("move_stock", { ...request, p_id: randomUUID() }),
  ]);
  assert.equal([ra, rb].filter((r) => !r.error).length, 1);
  const original = ra.error ? rb.data : ra.data,
    winner = ra.error ? b : a,
    other = ra.error ? a : b;
  ok(await winner.rpc("move_stock", { ...request, p_id: original.id }));
  assert.ok(
    (await other.rpc("move_stock", { ...request, p_id: original.id })).error,
  );
  assert.equal(
    ok(
      await admin
        .from("stock_products")
        .select("stock_quantity")
        .eq("id", product.id)
        .single(),
    ).stock_quantity,
    0,
  );
  const reversal = {
    p_id: randomUUID(),
    p_product: product.id,
    p_kind: "reverse",
    p_delta: 1,
    p_notes: "Reverse test consumption",
    p_reverses: original.id,
  };
  assert.ok((await winner.rpc("move_stock", reversal)).error);
  ok(await admin.rpc("move_stock", reversal));
  assert.ok(
    (await admin.rpc("move_stock", { ...reversal, p_id: randomUUID() })).error,
  );
  assert.equal(
    ok(
      await winner.from("stock_movements").select("id").eq("id", reversal.p_id),
    ).length,
    1,
  );
  const rows = ok(
    await admin
      .from("stock_movements")
      .select("delta")
      .eq("product_id", product.id),
  );
  assert.equal(
    rows.reduce((sum, r) => sum + r.delta, 0),
    1,
  );
  assert.equal(
    ok(
      await admin
        .from("stock_products")
        .select("stock_quantity")
        .eq("id", product.id)
        .single(),
    ).stock_quantity,
    1,
  );
});
test("deactivation invalidates data access for an already issued member JWT", async () => {
  ok(await service.from("profiles").update({ is_active: false }).eq("id", aid));
  denied(await a.from("profiles").select("*"));
  denied(await a.from("time_entries").select("*"));
  assert.ok(
    (
      await a
        .from("time_entries")
        .insert({
          user_id: aid,
          started_at: "2020-11-12T08:00:00Z",
          ended_at: "2020-11-12T09:00:00Z",
          category: "internal",
          description: "Blocked",
        })
    ).error,
  );
  assert.ok(
    ok(await admin.from("time_entries").select("id").eq("user_id", aid))
      .length > 0,
  );
  assert.equal(
    ok(
      await service
        .from("profiles")
        .select("is_active")
        .eq("id", adminId)
        .single(),
    ).is_active,
    true,
  );
});
