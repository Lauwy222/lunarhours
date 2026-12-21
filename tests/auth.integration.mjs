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
  return { client, id, token: signed.session.access_token, password };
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
test("only an MFA admin can change another role and changes are audited", async () => {
  const promote = { p_user: bid, p_role: "admin", p_expected_role: "member" };
  for (const actor of [a, b, adminAal1]) {
    assert.ok((await actor.rpc("change_member_role", promote)).error);
  }
  const demote = { p_user: bid, p_role: "member", p_expected_role: "admin" };
  assert.ok((await admin.rpc("change_member_role", { ...demote, p_user: adminId })).error);
  assert.ok((await admin.rpc("change_member_role", { ...promote, p_role: "owner" })).error);
  assert.equal(ok(await admin.rpc("change_member_role", promote)).role, "admin");
  denied(await b.from("stock_products").select("*"));
  assert.ok((await b.rpc("change_member_role", { ...demote, p_user: adminId })).error);
  assert.ok((await admin.rpc("change_member_role", promote)).error);
  assert.equal(ok(await admin.rpc("change_member_role", demote)).role, "member");
  const rows = ok(await admin.from("profile_role_audit").select("*").eq("user_id", bid));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.actor_id === adminId && r.old_role !== r.new_role));
  denied(await b.from("profile_role_audit").select("*"));
  assert.ok((await admin.from("profile_role_audit").delete().eq("user_id", bid)).error);
});
test("private photos and profile changes are limited to the owner", async () => {
  const photos = (client) => client.storage.from("profile-photos");
  const path = `${aid}/${randomUUID()}.png`;
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  const options = { contentType: "image/png" };
  assert.ok((await photos(b).upload(path, image, options)).error);
  ok(await photos(a).upload(path, image, options));
  const update = { p_name: " Testnaam ", p_avatar: path };
  const saved = ok(await a.rpc("update_my_profile", update));
  assert.equal(saved.display_name, "Testnaam");
  assert.equal(saved.avatar_path, path);
  assert.equal(saved.role, "member");
  assert.ok((await b.rpc("update_my_profile", update)).error);
  assert.ok((await adminAal1.rpc("update_my_profile", { ...update, p_avatar: null })).error);
  assert.ok((await photos(b).download(path)).error);
  assert.equal(ok(await photos(a).download(path)).size, image.length);
  assert.ok((await a.rpc("update_my_profile", { p_name: "  ", p_avatar: null })).error);
  assert.equal(ok(await a.rpc("update_my_profile", { ...update, p_avatar: null })).avatar_path, null);
  ok(await photos(a).remove([path]));
  assert.ok((await photos(a).download(path)).error);
});
test("product barcodes are validated, unique and restricted to MFA admins", async () => {
  const product = { p_id: null, p_name: "Test snack", p_unit: "stuk", p_active: true,
    p_barcode: "3017620422003", p_category: "snack", p_source: "openfoodfacts" };
  for (const actor of [a, adminAal1]) assert.ok((await actor.rpc("save_stock_product", product)).error);
  const row = ok(await admin.rpc("save_stock_product", product));
  assert.equal(row.barcode, "03017620422003");
  assert.equal(row.stock_quantity, 0);
  assert.equal(ok(await a.from("stock_products").select("category").eq("barcode", row.barcode).single()).category, "snack");
  const duplicate = { ...product, p_name: "Duplicate", p_barcode: row.barcode };
  assert.equal((await admin.rpc("save_stock_product", duplicate)).error?.code, "23505");
  assert.ok((await admin.rpc("save_stock_product", { ...duplicate, p_barcode: "3017620422004" })).error);
  assert.ok((await admin.rpc("save_stock_product", { ...duplicate, p_barcode: null, p_category: "bad" })).error);
  assert.equal(ok(await admin.from("stock_products").select("id").eq("name", "Duplicate")).length, 0);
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
test("agenda protects invitations, individual availability, revisions and cancellations", async () => {
  const action = (client, p_action, p_data) => client.rpc("agenda_action", { p_action, p_data });
  const id = randomUUID();
  const day = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10);
  const at = hour => day + "T" + hour + ":00:00Z";
  const read = client => client.rpc("agenda_read", {p_from:at("08"),p_until:at("19")});
  const event = {id, title:"Montage", customer:"Test", starts:at("09"), ends:at("17"),
    category:"customer", notes:"", location:"Werkplaats", guests:[aid], owner_id:aid};
  for (const actor of [a, adminAal1]) assert.ok((await action(actor,"create",event)).error);
  assert.equal(ok(await action(admin,"create",event)),id);
  assert.ok((await action(admin,"create",event)).error);
  assert.equal(ok(await read(b)).events.length,0);
  const notice = ok(await read(a)).notices[0];
  assert.equal(notice.kind,"invite");
  ok(await action(b,"read",{id:notice.id}));
  assert.equal(ok(await action(a,"unread",{})),1);
  const response = {id, revision:1, status:"yes",available_from:at("11"),available_to:at("14")};
  assert.ok((await action(b,"respond",{...response,user_id:aid})).error);
  assert.ok((await action(a,"respond",{...response,available_from:at("08")})).error);
  assert.ok((await action(a,"respond",{...response,available_to:at("11")})).error);
  ok(await action(a,"respond",response));
  assert.equal(ok(await action(a,"unread",{})),0);
  const guest = ok(await read(admin)).events[0].guests[0];
  assert.equal(guest.status,"yes");
  assert.equal(Date.parse(guest.available_from),Date.parse(at("11")));
  assert.equal(Date.parse(guest.available_to),Date.parse(at("14")));
  ok(await action(a,"preferences",{weekly:true,tomorrow:true}));
  assert.equal(ok(await read(b)).prefs.weekly,false);
  assert.equal(ok(await read(a)).prefs.tomorrow,true);
  const edit = {...event,revision:1,ends:at("18"),guests:[aid,bid]};
  assert.ok((await action(a,"edit",edit)).error);
  ok(await action(admin,"edit",edit));
  assert.ok((await action(admin,"edit",edit)).error);
  assert.ok((await action(a,"respond",response)).error);
  assert.equal(ok(await read(a)).notices[0].kind,"moved");
  assert.ok(ok(await read(admin)).events[0].guests.every(g=>g.status==="pending" && !g.available_from));
  ok(await action(b,"respond",{...response,revision:2,status:"no",user_id:aid}));
  const guests = ok(await read(a)).events[0].guests;
  assert.equal(guests.find(g=>g.user_id===aid).status,"pending");
  assert.equal(guests.find(g=>g.user_id===bid).available_to,null);
  assert.ok((await action(b,"cancel",{id,revision:2})).error);
  ok(await action(admin,"cancel",{id,revision:2}));
  assert.equal(ok(await read(a)).notices[0].kind,"cancelled");
  assert.ok((await action(a,"respond",{...response,revision:3})).error);
  assert.equal(sql(`select count(*) from private.agenda_history where event_id='${uuid(id)}'`),"5");
});
test("team mail is service-only, preserves answers and locks duplicate requests", async () => {
 const id=randomUUID(), starts="2098-02-25T10:00:00Z",ends="2098-02-25T15:00:00Z";
 const event={id,starts,ends,title:"Team",location:"",notes:"",category:"private",customer:"",guests:[aid]};
 ok(await admin.rpc("agenda_action",{p_action:"create",p_data:event}));
 ok(await a.rpc("agenda_action",{p_action:"respond",p_data:{id,revision:1,status:"yes",available_from:starts,available_to:ends}}));
 const ask=(client,changes={})=>client.rpc("team_availability",{p_actor:adminId,p_event:id,p_revision:1,p_pending:false,p_confirm:null,...changes});
 for(const client of [a,admin,adminAal1]) assert.ok((await ask(client)).error);
 assert.ok((await ask(service,{p_actor:aid})).error);
 const view=ok(await ask(service)), pending=ok(await ask(service,{p_pending:true}));
 assert.equal(view.people.length,pending.people.length+1);
 assert.ok(view.people.every(p=>!("email" in p)));
 assert.ok(view.people.some(p=>p.added));
 assert.ok((await ask(service,{p_confirm:pending.signature})).error);
 const batches=await Promise.all([1,2].map(()=>ask(service,{p_confirm:view.signature})));
 assert.equal(batches.filter(r=>!r.error).length,1);
 assert.ok(batches.find(r=>!r.error).data.people.some(p=>p.id===bid&&p.email));
 assert.equal((await ask(service,{p_revision:2})).error.message,"recent_request");
 const entry=ok(await b.rpc("agenda_read",{p_from:starts,p_until:ends})).events.find(x=>x.id===id);
 assert.equal(entry.guests.find(g=>g.user_id===aid).status,"yes");
 ok(await b.rpc("agenda_action",{p_action:"respond",p_data:{id,revision:2,status:"maybe",available_from:starts,available_to:ends}}));
 ok(await admin.rpc("agenda_action",{p_action:"cancel",p_data:{id,revision:2}}));
 assert.equal((await ask(service,{p_revision:3})).error.message,"stale_event");
});
test("customer records, linked vehicles, reservations, actual usage and reversals", async () => {
  const rpc=(client,name)=>(p_action,p_data={})=>client.rpc(name,{p_action,p_data});
  const crm=rpc(admin,"crm"), act=rpc(admin,"agenda_action"), stock=rpc(admin,"workshop");
  for(const client of [a,adminAal1,createClient(url,key,options)]) assert.ok((await rpc(client,"crm")("list")).error);
  const customer={name:"Test BV",company:"Test",email:"test@example.test",phone:"123",address:"Test",notes:"Private"};
  const vehicle={make:"Mazda",model:"3",variant:"GT",year:2019,plate:"XX-11-XX",vin:"TEST",color:"red",notes:"Blue lighting",
    roof:"panorama_sliding",interior_color:"Cognac",vehicle_options:["shade","ambient"],first_registration:"2020-01-03",body_type:"sedan",rdw_variant:"AB",rdw_version:"123"};
  assert.equal((await crm("save_customer",customer)).error.message,"vehicle_required");
  const customer_id=ok(await crm("save_customer",{...customer,vehicle}));
  const first=ok(await crm("detail",{customer_id})).vehicles[0];
  const vehicle_id=first.id;
  assert.equal((await crm("archive_vehicle",{customer_id,vehicle_id,revision:first.revision})).error.message,"last_vehicle");
  assert.ok((await crm("save_customer",{...customer,name:"Duplicate",vehicle})).error);
  assert.ok((await crm("save_customer",{...customer,vehicle:{...vehicle,plate:"",vin:"",roof:"unknown-type"}})).error);
  assert.equal(ok(await crm("list")).length,1);
  const other=ok(await crm("save_customer",{...customer,name:"Other",vehicle:{...vehicle,plate:"",vin:""}}));
  const car={...vehicle,customer_id};
  assert.ok((await crm("save_vehicle",{...car,plate:"xx11xx",vin:""})).error);
  const extra=ok(await crm("save_vehicle",{...car,model:"6",plate:"",vin:"",vehicle_options:[],interior_color:"Zwart"}));
  const another=ok(await crm("detail",{customer_id})).vehicles.find(v=>v.id===extra);
  ok(await crm("save_vehicle",{...another,customer_id,vehicle_id:extra,roof:"solid",interior_color:"Beige"}));
  const event={id:randomUUID(),title:"Tint",customer_id,vehicle_id,category:"customer",customer_brief:"Rear windows",
    location:"Test",notes:"",guests:[aid],starts:"2098-01-21T09:00:00Z",ends:"2098-01-21T14:00:00Z"};
  assert.ok((await act("create",{...event,customer_id:other})).error);
  ok(await act("create",event));
  const second=randomUUID();
  ok(await act("create",{...event,id:second}));
  const e=ok(await a.rpc("agenda_read",{p_from:"2098-01-21T00:00:00Z",p_until:"2098-01-22T00:00:00Z"})).events[0];
  assert.equal(e.customer,customer.name);
  assert.equal(e.customer_brief,event.customer_brief);
  assert.match(e.vehicle,/Mazda/);
  const link={customer_id,event_id:event.id};
  assert.ok((await rpc(b,"crm")("detail",link)).error);
  assert.ok((await rpc(a,"crm")("detail",{...link,customer_id:other})).error);
  const view=ok(await rpc(a,"crm")("detail",link));
  assert.equal(view.vehicles.length,1);
  assert.equal(view.vehicles[0].roof,"panorama_sliding");
  assert.equal(view.vehicles[0].interior_color,"Cognac");
  assert.deepEqual(view.vehicles[0].vehicle_options.sort(),["ambient","shade"]);
  assert.equal(view.vehicles[0].rdw_version,"123");
  assert.equal(view.vehicles[0].variant,"GT");
  assert.equal(view.vehicles[0].first_registration,"2020-01-03");
  assert.equal(view.vehicles[0].vin,undefined);
  assert.equal(view.customer.notes,undefined);
  assert.equal(view.events.length,1);
  const full=ok(await crm("detail",link));
  assert.equal(full.vehicles.length,2);
  assert.equal(full.vehicles.find(v=>v.id===extra).interior_color,"Beige");
  assert.equal(full.events.length,2);
  assert.ok((await crm("archive_customer",{customer_id,revision:full.customer.revision})).error);
  const material=ok(await admin.rpc("save_stock_product",{p_id:null,p_name:"Test fibres",p_unit:"stuk",p_active:true,p_barcode:null,p_category:"fibres",p_source:null}));
  const move=(kind,delta)=>admin.rpc("move_stock",{p_id:randomUUID(),p_product:material.id,p_kind:kind,p_delta:delta});
  ok(await move("add",100));
  const base={event_id:event.id,revision:1,product_id:material.id,quantity:80,expected:0};
  assert.ok((await rpc(a,"workshop")("reserve",base)).error);
  const pair=[base,{...base,event_id:second}];
  const results=await Promise.all(pair.map(p=>stock("reserve",p)));
  assert.equal(results.filter(r=>!r.error).length,1);
  const hold=pair[results.findIndex(r=>!r.error)];
  const project={title:"Folie",scope:"Test",status:"working",owner_id:aid,customer_id,vehicle_id,planned_minutes:60};
  const orders=(p_action,p_data)=>admin.rpc("orders",{p_action,p_data});
  const calendar=ok(await admin.rpc("agenda_read",{p_from:"2098-01-21T00:00:00Z",p_until:"2098-01-22T00:00:00Z"})).events;
  const job=calendar.find(row=>row.id===hold.event_id).work_order_id;
  assert.ok(job);
  assert.equal(new Set(calendar.map(row=>row.work_order_id)).size,2);
  assert.ok((await orders("create",{...project,event_id:hold.event_id})).error);
  assert.equal(ok(await orders("detail",{id:job})).events[0].held[0].qty,80);
  assert.ok((await orders("link",{id:job,revision:1,event_id:hold.event_id})).error);
  assert.equal((await orders("update",{...project,id:job,status:"done",revision:1})).error.message,"outstanding_holds");
  assert.ok((await move("consume",-21)).error);
  assert.equal(ok(await stock("detail",hold)).items.find(i=>i.id===material.id).free,20);
  assert.ok(ok(await stock("detail",hold)).items.every(i=>i.name!=="Test snack"));
  const use={...hold,quantity:65,expected:80,request_id:randomUUID()};
  assert.ok((await rpc(b,"workshop")("consume",use)).error);
  ok(await rpc(a,"workshop")("consume",use));
  ok(await rpc(a,"workshop")("consume",use));
  assert.equal(ok(await stock("detail",hold)).items.find(i=>i.id===material.id).free,35);
  assert.equal(ok(await stock("detail",hold)).usage.length,1);
  assert.equal(ok(await orders("detail",{id:job})).events[0].used[0].qty,65);
  ok(await admin.rpc("move_stock",{p_id:randomUUID(),p_product:material.id,p_kind:"reverse",p_delta:65,p_notes:"Test reversal",p_reverses:use.request_id}));
  assert.equal(ok(await stock("detail",hold)).usage[0].reversed,true);
  assert.equal(ok(await orders("detail",{id:job})).events[0].used.length,0);
  ok(await stock("reserve",hold));
  ok(await act("cancel",{id:hold.event_id,revision:1}));
  assert.equal(ok(await stock("detail",hold)).items.find(i=>i.id===material.id).free,100);
  assert.equal(ok(await orders("detail",{id:job})).status,"cancelled");
  assert.ok((await stock("reserve",hold)).error);
});
test("work orders isolate costs, hours, tasks, private photos and linked appointments",async()=>{
  const call=(client,action,data={})=>client.rpc("orders",{p_action:action,p_data:data});
  const base={title:"Interne klus",scope:"Licht",status:"planned",owner_id:aid,planned_minutes:120,sale_cents:65000,material_cents:10000};
  for(const client of [a,adminAal1,createClient(url,key,options)]) assert.ok((await call(client,"create",base)).error);
  const id=ok(await call(admin,"create",base));
  assert.ok((await call(b,"detail",{id})).error);
  const first=ok(await call(a,"detail",{id}));
  assert.match(first.number,/^LC-\d{4}-\d{3,}$/);
  assert.equal(first.sale_cents,undefined);
  assert.equal(first.material_cents,undefined);
  assert.equal(first.history,undefined);
  assert.equal(ok(await call(a,"list"))[0].sale_cents,undefined);
  assert.ok((await call(a,"update",{...base,id,revision:1})).error);
  ok(await call(admin,"task",{id,label:"Controleren",revision:1}));
  assert.ok((await call(a,"toggle",{id,index:0,revision:1})).error);
  ok(await call(a,"toggle",{id,index:0,revision:2}));
  const entry={work_order_id:id,user_id:aid,started_at:"2020-07-07T10:00:00Z",ended_at:"2020-07-07T11:30:00Z",category:"internal",description:"Montage"};
  assert.ok((await b.from("time_entries").insert({...entry,user_id:bid})).error);
  assert.ok((await a.from("time_entries").insert({...entry,category:"customer"})).error);
  ok(await a.from("time_entries").insert(entry));
  const path=id+"/before-"+randomUUID()+".jpg";
  const photos=client=>client.storage.from("order-photos");
  const image=Buffer.from([255,216,255,224,255,217]);
  assert.ok((await photos(b).upload(path,image,{contentType:"image/jpeg"})).error);
  ok(await photos(a).upload(path,image,{contentType:"image/jpeg"}));
  assert.equal(ok(await photos(admin).download(path)).size,image.length);
  assert.ok((await photos(b).download(path)).error);
  const event={id:randomUUID(),title:"Montage",category:"internal",customer:"",location:"Test",notes:"",guests:[bid],starts:"2098-01-28T09:00:00Z",ends:"2098-01-28T14:00:00Z",work_order_id:id};
  const act=(p_action,p_data)=>admin.rpc("agenda_action",{p_action,p_data});
  assert.ok((await act("create",{...event,category:"private"})).error);
  ok(await act("create",event));
  assert.equal(ok(await call(b,"detail",{id})).events.length,1);
  assert.equal(ok(await call(b,"detail",{id})).hours.length,0);
  assert.ok((await act("edit",{...event,revision:1,category:"private"})).error);
  ok(await act("cancel",{id:event.id,revision:1}));
  assert.ok((await call(b,"detail",{id})).error);
  assert.ok((await photos(b).download(path)).error);
  ok(await call(admin,"update",{...base,id,status:"done",revision:3}));
  const detail=ok(await call(admin,"detail",{id}));
  assert.equal(detail.tasks[0].done,true);
  assert.equal(detail.events[0].cancelled,true);
  assert.equal(detail.sale_cents,65000);
  assert.equal(detail.actual,90);
  assert.ok(detail.history.length>=5);
  assert.ok((await a.from("time_entries").insert({...entry,started_at:"2020-07-07T12:00:00Z",ended_at:"2020-07-07T13:00:00Z"})).error);
});
const ops=(client,p_action,p_data={})=>client.rpc("operations",{p_action,p_data});
const jobs=(client,p_action,p_data={})=>client.rpc("orders",{p_action,p_data});
test("one server clock per user, pauses, midnight split, overlap rollback and private finance",async()=>{
 const base={title:"Kloktest",scope:"Licht",status:"planned",owner_id:aid,planned_minutes:120,sale_cents:65000,material_cents:10000};
 const id=ok(await jobs(admin,"create",base));
 const input={order:id,category:"internal",description:"Montage"};
 for(const c of [adminAal1,createClient(url,key,options)]) assert.ok((await ops(c,"clock")).error);
 assert.ok((await ops(b,"start",input)).error);
 assert.ok((await ops(a,"start",{...input,category:"customer"})).error);
 const starts=await Promise.all([ops(a,"start",input),ops(a,"start",input)]);
 assert.equal(starts.filter(x=>!x.error).length,1);
 let revision=ok(await ops(a,"clock")).clock.revision;
 assert.equal(ok(await ops(b,"clock")).clock,null);
 assert.ok((await jobs(admin,"update",{...base,id,status:"done",revision:1})).error);
 const shift=()=>sql(`update private.clocks set running=date_trunc('minute',now())-interval '15 minutes' where user_id='${uuid(aid)}'`);
 shift();
 const newer=ok(await ops(a,"pause",{revision}));
 assert.ok((await ops(a,"resume",{revision})).error);
 assert.equal(ok(await ops(a,"clock")).clock.running,null);
 revision=ok(await ops(a,"resume",{revision:newer}));
 shift();
 assert.equal((await ops(a,"stop",{revision})).error.code,"23P01");
 assert.equal(ok(await ops(a,"clock")).clock.revision,revision);
 assert.equal(ok(await jobs(a,"detail",{id})).actual,0);
 // Fixed wall-clock fixture spans midnight and the spring DST gap, with a pause.
 sql(`update private.clocks set running=null,spans='[["2017-03-25T22:30:00Z","2017-03-25T23:30:00Z"],["2017-03-26T00:30:00Z","2017-03-26T01:30:00Z"]]' where user_id='${uuid(aid)}'`);
 ok(await ops(a,"stop",{revision}));
 assert.equal(ok(await ops(a,"clock")).clock,null);
 const detail=ok(await jobs(a,"detail",{id}));
 assert.equal(detail.actual,120);assert.equal(detail.hours.length,3);
 const finance={id,revision:1,booked:"2026-12-13",sale_vat:21,material_vat:0,other:0,hourly:1250};
 for(const c of [a,adminAal1,createClient(url,key,options)]){
   for(const action of ["finance","save_finance","purchasing","supplier","rule"])assert.ok((await ops(c,action,finance)).error);
 }
 const version=ok(await ops(admin,"save_finance",finance));
 assert.ok((await ops(admin,"save_finance",finance)).error);
 ok(await ops(admin,"save_finance",{...finance,version,hourly:1500}));
 const row=ok(await ops(admin,"finance")).find(o=>o.id===id);
 assert.equal(row.actual,120);assert.equal(row.settings.hourly_cents,1500);
});
test("supplier, minimum, private pricing and assignment with revocation",async()=>{
 const supplier=ok(await ops(admin,"supplier",{name:"Vendor",contact:"Test"}));
 const product=ok(await admin.rpc("save_stock_product",{p_id:null,p_name:"Inkooptest",p_unit:"stuk",p_active:true,p_barcode:null,p_category:"fibres",p_source:null}));
 const rule={id:product.id,supplier:supplier.id,minimum:3,target:5,price:105,sku:"F01",reference:"SET"};
 ok(await ops(admin,"rule",rule));
 assert.ok((await ops(admin,"rule",rule)).error);
 const items=ok(await ops(admin,"purchasing")).items;
 assert.equal(items.find(i=>i.id===product.id).rule.price,105);
 const id=ok(await jobs(admin,"create",{title:"Taaktest",scope:"",status:"planned",owner_id:aid,planned_minutes:60,sale_cents:4545}));
 const task={id,revision:1,label:"Test",assignee:bid,due:"2027-01-15",priority:"high"};
 assert.ok((await jobs(a,"task",task)).error);
 assert.ok((await jobs(b,"detail",{id})).error);
 ok(await jobs(admin,"task",task));
 assert.equal(ok(await jobs(b,"detail",{id})).sale_cents,undefined);
 assert.equal(ok(await jobs(b,"tasks")).find(t=>t.id===id).priority,"high");
 assert.ok((await jobs(a,"toggle",{id,revision:2,index:0})).error);
 assert.ok((await jobs(b,"assign",{...task,revision:2,index:0,assignee:aid})).error);
 ok(await jobs(b,"toggle",{id,revision:2,index:0}));
 ok(await jobs(admin,"assign",{...task,revision:3,index:0,assignee:aid}));
 assert.ok((await jobs(b,"detail",{id})).error);
 assert.equal(ok(await jobs(a,"tasks")).find(t=>t.id===id).done,true);
});

test("shared tasks, private templates and independent copies",async()=>{
 const id=ok(await jobs(admin,"create",{title:"Shared",scope:"",status:"planned",owner_id:adminId,planned_minutes:60,sale_cents:9000}));
 const draft={name:"Montage",steps:["Hemel eruit","Sterren plaatsen"]};
 for(const client of [a,adminAal1]){
   for(const action of ["templates","save_template","apply_template","delete_template"])
     assert.ok((await jobs(client,action,{...draft,id,revision:1})).error);
 }
 assert.ok(ok(await jobs(admin,"templates")).some(t=>t.name==="Sterrenhemel"));
 const tid=ok(await jobs(admin,"save_template",draft));
 assert.ok((await jobs(admin,"save_template",draft)).error);
 const payload={id,revision:1,steps:draft.steps,assignees:[aid,bid,aid]};
 assert.ok((await jobs(admin,"apply_template",{...payload,assignees:[aid,randomUUID()]})).error);
 assert.ok((await jobs(admin,"apply_template",{...payload,steps:["Good"," "]})).error);
 ok(await jobs(admin,"apply_template",payload));
 assert.ok((await jobs(admin,"apply_template",payload)).error);
 for(const c of [a,b]){
   const detail=ok(await jobs(c,"detail",{id}));
   assert.equal(detail.sale_cents,undefined);
   assert.deepEqual(detail.tasks.map(t=>t.label),draft.steps);
   assert.equal(detail.tasks[0].assignees.length,2);
   assert.equal(ok(await jobs(c,"tasks")).filter(t=>t.id===id).length,2);
 }
 ok(await jobs(b,"toggle",{id,revision:2,index:0}));
 assert.equal(ok(await jobs(a,"detail",{id})).tasks[0].done,true);
 ok(await jobs(admin,"assign",{id,revision:3,index:0,label:"Hemel eruit",assignees:[aid]}));
 assert.ok((await jobs(b,"toggle",{id,revision:4,index:0})).error);
 ok(await jobs(admin,"assign",{id,revision:4,index:1,label:"Sterren plaatsen",assignees:[]}));
 assert.ok((await jobs(b,"detail",{id})).error);
 ok(await jobs(admin,"save_template",{...draft,id:tid,revision:1,steps:["Nieuwe stap"]}));
 assert.ok((await jobs(admin,"delete_template",{id:tid,revision:1})).error);
 ok(await jobs(admin,"delete_template",{id:tid,revision:2}));
 assert.deepEqual(ok(await jobs(admin,"detail",{id})).tasks.map(t=>t.label),draft.steps);
});

test("bookings, protected PDF files, reminder timing, change links and admin review",async()=>{
 const anon=createClient(url,key,options);
 const customer={name:"Mailtest",company:"",email:"owner@example.test",phone:"",address:"",notes:"intern"};
 const vehicle={make:"Mazda",model:"3",variant:"GT",year:2019,plate:"MX-11-ZZ",vin:"",color:"red",notes:"",roof:"solid",interior_color:"",vehicle_options:[],first_registration:"",body_type:"",rdw_variant:"",rdw_version:""};
 const crm=(p_action,p_data)=>admin.rpc("crm",{p_action,p_data});
 const customer_id=ok(await crm("save_customer",{...customer,vehicle}));
 const vehicle_id=ok(await crm("detail",{customer_id})).vehicles[0].id;
 const id=randomUUID(),event={id,title:"Sterren",customer_id,vehicle_id,category:"customer",customer_brief:"intern",customer_work:"330 sterren",notes:"Privé",location:"Werkplaats",guests:[aid],starts:"2098-03-31T09:00:00Z",ends:"2098-03-31T13:00:00Z"};
 const act=(p_action,p_data)=>admin.rpc("agenda_action",{p_action,p_data});
 const read=async()=>ok(await admin.rpc("agenda_read",{p_from:"2098-03-31T00:00:00Z",p_until:"2098-04-01T00:00:00Z"})).events[0];
 ok(await act("create",event));
 const job=(await read()).work_order_id;
 const order=async()=>ok(await jobs(admin,"detail",{id:job}));
 assert.equal((await order()).planned_minutes,240);
 const future=await read();
 assert.equal((await act("finish",{id,revision:1,work_order_id:job,order_revision:future.order_revision})).error.message,"visit_not_started");
 assert.equal((await act("edit",{...event,revision:1,ends:"2098-03-31T14:00:00Z"})).error.message,"fixed_booking");
 ok(await a.rpc("agenda_action",{p_action:"respond",p_data:{id,revision:1,status:"yes",available_from:event.starts,available_to:event.ends}}));
 ok(await act("edit",{...event,revision:1,title:"Sterrenhemel"}));
 assert.equal((await order()).title,"Sterrenhemel");
 assert.equal((await read()).guests[0].status,"yes");
 const pdf=job+"/invoice/INV-2026.pdf",file=new Blob(["%PDF-1.4 test"],{type:"application/pdf"});
 for(const client of [anon,a,adminAal1])assert.ok((await client.storage.from("order-pdfs").upload(pdf,file)).error);
 ok(await admin.storage.from("order-pdfs").upload(pdf,file));
 assert.ok((await admin.storage.from("order-pdfs").upload(pdf,file,{upsert:true})).error);
 for(const client of [anon,a,adminAal1])assert.ok((await client.storage.from("order-pdfs").download(pdf)).error);
 assert.equal((await ok(await admin.storage.from("order-pdfs").download(pdf)).text()),"%PDF-1.4 test");
 const due=dt=>sql(`select days from private.reminder_due('${dt}'::timestamp at time zone 'Europe/Amsterdam') where eid='${uuid(id)}'`);
 assert.equal(due("2098-03-24 09:59"),"");
 assert.equal(due("2098-03-24 10:00"),"7");assert.equal(due("2098-03-30 10:00"),"1");
 assert.equal((await order()).events[0].customer_work,"330 sterren");
 assert.ok((await service.rpc("mail_worker",{act:"claim",d:{proof:"wrong"}})).error);
 // Simulate the cron hour only in this rolled-back, disposable transaction. No outbound call.
 const simulated=sql(`begin;
 insert into private.mail_config(endpoint,nonce_hash,expires) values('https://example.invalid',private.fingerprint('fixture'),now()+interval '1 minute');
 alter function private.reminder_due(timestamptz) rename to real_due;
 create function private.reminder_due(at_time timestamptz) returns table(eid uuid,days integer) language sql as
 $$ select * from private.real_due('2098-03-24 10:00'::timestamp at time zone 'Europe/Amsterdam') where eid='${uuid(id)}' $$;
 set local role service_role;
 select public.mail_worker('claim','{"proof":"fixture"}')->>'work';
 select public.mail_worker('claim','{"proof":"fixture"}')='null'::jsonb;
 rollback;`);
 assert.match(simulated,/330 sterren\nt\nROLLBACK/);
 const token=(randomUUID()+randomUUID()).replaceAll("-","");
 sql(`insert into private.customer_delivery(event_id,days,recipient_hash,link_hash,status) values('${uuid(id)}',7,private.fingerprint('owner@example.test'),private.fingerprint('${token}'),'sent')`);
 assert.equal(due("2098-03-24 10:00"),"");
 const link=(p_message=null,p_token=token)=>anon.rpc("customer_link",{p_token,p_message});
 assert.ok((await link(null,"0".repeat(64))).error);
 const customerView=ok(await link());
 assert.deepEqual(Object.keys(customerView).sort(),["starts","submitted","title","work"]);
 assert.equal(customerView.work,event.customer_work);
 assert.equal(ok(await link("Graag 660 sterren")).submitted,true);
 ok(await link("Duplicate"));
 assert.equal((await read()).title,"Sterrenhemel");
 const desk=(client,act,d={id})=>client.rpc("customer_desk",{act,d});
 for(const c of [a,adminAal1,anon]){
  assert.ok((await desk(c,"pending",{})).error);
  assert.ok((await desk(c,"detail")).error);
  assert.ok((await c.rpc("mail_worker",{act:"claim",d:{}})).error);
 }
 const pendingForEvent=async()=>ok(await desk(admin,"pending",{})).filter(row=>row.id===id);
 assert.deepEqual((await pendingForEvent()).map(row=>row.title),["Sterrenhemel"]);
 const requests=ok(await desk(admin,"detail")).requests;
 assert.equal(requests.length,1);
 const approval={request:requests[0].id,id,title:"660 sterren",work:"Inclusief modules",revision:2};
 ok(await desk(admin,"accept",approval));
 assert.deepEqual(await pendingForEvent(),[]);
 assert.ok((await desk(admin,"accept",approval)).error);
 assert.equal((await order()).title,"660 sterren");
 assert.equal((await read()).guests[0].status,"yes");
 assert.equal(Date.parse((await read()).starts),Date.parse(event.starts));
 ok(await act("cancel",{id,revision:3}));
 assert.ok((await link()).error);
 assert.equal(due("2098-03-30 10:00"),"");

 // The visit and its order close together. Use a current shift to exercise early finish.
 const now=Date.now(),visit=randomUUID(),starts=new Date(now-3600000).toISOString(),ends=new Date(now+3600000).toISOString();
 ok(await act("create",{...event,id:visit,starts,ends,guests:[aid,bid]}));
 const getVisit=async(client=admin)=>ok(await client.rpc("agenda_read",{p_from:starts,p_until:ends})).events.find(x=>x.id===visit);
 const row=await getVisit(),oid=row.work_order_id;
 const input={id:visit,revision:row.revision,work_order_id:oid,order_revision:row.order_revision};
 const visitAction=(client,p_action,p_data=input)=>client.rpc("agenda_action",{p_action,p_data});
 for(const client of [anon,adminAal1,a,b])assert.ok((await visitAction(client,"finish")).error);
 ok(await visitAction(a,"respond",{...input,status:"yes",available_from:starts,available_to:ends}));
 const otherView=await getVisit(b);
 assert.ok(otherView.guests.some(g=>g.user_id===aid&&g.status==="yes"&&Date.parse(g.available_from)===Date.parse(starts)));
 assert.equal(otherView.order_revision,undefined);
 assert.equal((await act("finish",{...input,order_revision:99})).error.message,"stale_event");
 const product=ok(await admin.rpc("save_stock_product",{p_id:null,p_name:"Afhandeling",p_unit:"stuk",p_active:true,p_barcode:null,p_category:"fibres",p_source:null}));
 ok(await admin.rpc("move_stock",{p_id:randomUUID(),p_product:product.id,p_kind:"add",p_delta:2}));
 const reserve=(quantity,expected)=>admin.rpc("workshop",{p_action:"reserve",p_data:{event_id:visit,revision:row.revision,product_id:product.id,quantity,expected}});
 ok(await reserve(2,0));
 assert.equal((await act("finish",input)).error.message,"outstanding_holds");
 ok(await reserve(0,2));
 ok(await ops(a,"start",{order:oid,category:"customer",description:"Visit test"}));
 assert.equal((await act("finish",input)).error.message,"open_clock");
 ok(await ops(a,"discard",{revision:ok(await ops(a,"clock")).clock.revision}));
 const results=await Promise.all([act("finish",{...input,sale_cents:8888}),act("finish",input)]);
 assert.equal(results.filter(r=>!r.error).length,1);
 const closed=await getVisit(),finishedJob=ok(await jobs(admin,"detail",{id:oid}));
 assert.equal(closed.completed,true);
 assert.equal(finishedJob.status,"done");
 assert.equal(finishedJob.sale_cents,null);
 assert.ok(ok(await crm("detail",{customer_id})).events.find(e=>e.id===visit).completed);
 assert.equal((await getVisit(b)).completed,true);
 const after={...input,revision:closed.revision,order_revision:closed.order_revision};
 assert.ok((await visitAction(a,"respond",{...after,status:"no"})).error);
 assert.ok((await act("cancel",after)).error);
 assert.ok((await service.rpc("team_availability",{p_actor:adminId,p_event:visit,p_revision:after.revision,p_pending:false,p_confirm:null})).error);
 assert.ok((await visitAction(a,"reopen",after)).error);
 ok(await act("reopen",after));
 assert.equal((await getVisit()).completed,false);
 assert.equal(ok(await jobs(admin,"detail",{id:oid})).status,"working");
 assert.ok((await getVisit()).guests.some(g=>g.user_id===aid&&g.status==="yes"));

 const root=randomUUID(), days=[
   {title:"Sterren leggen",starts:"2098-04-03T08:00:00Z",ends:"2098-04-03T16:00:00Z",guests:[bid]},
   {title:"Installatie",starts:"2098-04-04T08:00:00Z",ends:"2098-04-04T14:00:00Z",guests:[aid,bid]}
 ];
 const booking={...event,id:root,day_task:"Interieur eruit",starts:"2098-04-02T08:00:00Z",ends:"2098-04-02T16:00:00Z",extra_days:days};
 assert.ok((await act("create",{...booking,extra_days:[days[1],days[0]]})).error);
 ok(await act("create",booking));
 const plan=async client=>ok(await client.rpc("agenda_read",{p_from:"2098-04-02T00:00:00Z",p_until:"2098-04-05T00:00:00Z"})).events;
 const shifts=await plan(admin);
 assert.equal(shifts.length,3);assert.equal((await plan(b)).length,2);
 assert.deepEqual(shifts.map(x=>x.day_number),[1,2,3]);
 assert.equal(new Set(shifts.map(x=>x.work_order_id)).size,1);
 assert.equal(Date.parse(shifts[0].visit_end),Date.parse(days[1].ends));
 assert.deepEqual(shifts.map(x=>x.reminders),[true,false,false]);
 assert.equal(ok(await jobs(admin,"detail",{id:shifts[0].work_order_id})).planned_minutes,22*60);
 const second=shifts[1];
 ok(await b.rpc("agenda_action",{p_action:"respond",p_data:{id:second.id,revision:1,status:"yes",available_from:second.starts,available_to:second.ends}}));
 assert.equal((await plan(b))[1].guests.find(g=>g.user_id===bid).status,"pending");
 const req={p_actor:adminId,p_event:root,p_revision:shifts[0].revision,p_request:randomUUID(),p_email:customer.email,p_result:null};
 for(const client of [anon,admin,a])assert.ok((await client.rpc("manual_booking_mail",req)).error);
 assert.ok((await service.rpc("manual_booking_mail",{...req,p_email:"wrong@example.test"})).error);
 const outgoing=ok(await service.rpc("manual_booking_mail",req));
 assert.equal(Date.parse(outgoing.ends),Date.parse(days[1].ends));
 assert.equal(outgoing.title,event.title);
 assert.equal(ok(await link(null,outgoing.token)).ends,outgoing.ends);
 assert.equal(ok(await service.rpc("manual_booking_mail",{...req,p_result:"sent"})),true);
 assert.ok((await service.rpc("manual_booking_mail",{...req,p_request:randomUUID()})).error);
 assert.equal(ok(await desk(admin,"detail",{id:root})).deliveries[0].status,"sent");
 assert.equal(sql(`select count(*) from private.reminder_due('2098-04-02 10:00'::timestamp at time zone 'Europe/Amsterdam') where eid='${uuid(second.id)}'`),"0");
 ok(await act("edit",{...days[0],category:"customer",id:second.id,revision:1,title:"Draad trekken",location:"Werkplaats",notes:""}));
 assert.equal(ok(await jobs(admin,"detail",{id:shifts[0].work_order_id})).title,event.title);
 ok(await act("cancel",{id:second.id,revision:2}));
 const remaining=(await plan(admin)).filter(x=>!x.cancelled);
 assert.equal(remaining.length,2);
 ok(await act("cancel",{id:root,revision:remaining[0].revision}));
 assert.ok((await plan(admin)).every(x=>x.cancelled));
});

test("own account settings rotate password and request confirmed email change", async () => {
  const {client,id,password:current_password}=await user("settings");
  const original=ok(await client.auth.getUser()).user.email;
  const password="Temporary-"+randomUUID()+"!";
  ok(await client.auth.updateUser({password,current_password}));
  const fresh=createClient(url,key,options);
  assert.equal(ok(await fresh.auth.signInWithPassword({email:original,password})).user.id,id);
  const next="settings-"+randomUUID()+"@lunarhrs.test";
  const pending=ok(await fresh.auth.updateUser({email:next})).user;
  assert.equal(pending.id,id);
  // Local Auth can auto-confirm email changes. Hosted Auth may require confirmation.
  if(pending.email!==next){
    assert.equal(pending.email,original);
    assert.equal(pending.new_email,next);
  }
});
test("manage-users requires MFA and can invite two members through local SMTP", async () => {
  const invite = (client, email) => client.functions.invoke("manage-users", {
    body: { action: "invite", name: "Garage test", email },
  });
  const email = () => `invitation-${randomUUID()}@lunarhrs.test`;
  const refused = await invite(adminAal1, email());
  assert.equal(refused.response?.status, 403);
  assert.equal((await refused.response.json()).source, "manage-users");
  for (const address of [email(), email()]) {
    const result = await invite(admin, address);
    if (result.error) assert.fail((await result.response?.json())?.message ?? result.error.message);
    assert.equal(result.response?.status, 200);
    assert.equal(result.data.message, "Uitnodiging verstuurd.");
    assert.equal(sql(`select count(*) from public.profiles p join auth.users u on u.id=p.id
      where u.email='${address}' and p.role='member' and p.is_active and p.display_name='Garage test';`), "1");
  }
});

test("admin creates a single-use invitation without email delivery",async()=>{
  const address = `link-${randomUUID()}@lunarhrs.test`;
  const invite = (client,email=address)=>client.functions.invoke("manage-users",{body:{action:"invite_link",name:"Team test",email}});
  for(const client of [a,adminAal1])assert.equal((await invite(client)).response?.status,403);
  const response=await invite(admin);
  if(response.error)assert.fail((await response.response?.json())?.message??"No invitation");
  const pending=async()=>ok(await admin.functions.invoke("manage-users",{body:{action:"list"}})).accounts.find(a=>a.email===address)?.pending;
  assert.equal(await pending(),true);
  const renewed=await invite(admin);
  if(renewed.error)assert.fail((await renewed.response?.json())?.message??"No renewed invitation");
  const link=new URL(renewed.data.link);
  assert.ok(link.hash!==new URL(response.data.link).hash);
  assert.equal(link.origin+link.pathname,"https://hrs.lunarcustoms.com/uitnodiging");
  assert.equal(link.search,"");
  const accepted=createClient(url,key,options);
  assert.ok((await accepted.auth.verifyOtp({type:"invite",token_hash:new URL(response.data.link).hash.slice(1)})).error);
  const payload={type:"invite",token_hash:link.hash.slice(1)};
  const session=ok(await accepted.auth.verifyOtp(payload));
  assert.equal(await pending(),false);
  assert.equal(session.user.email,address);
  const me=ok(await accepted.from("profiles").select("role,display_name,is_active").single());
  assert.deepEqual(me,{role:"member",display_name:"Team test",is_active:true});
  assert.ok((await createClient(url,key,options).auth.verifyOtp(payload)).error);
  assert.equal((await invite(admin)).response?.status,409);
});

test("multi-person registration is atomic and only available to admins with MFA",async()=>{
  const base={started_at:"2021-08-03T08:00:00Z",ended_at:"2021-08-03T09:00:00Z",category:"internal",description:"Teamwerk"};
  const insert=(client,ids)=>client.from("time_entries").insert(ids.map(user_id=>({...base,user_id}))).select("id");
  for(const client of [a,adminAal1])assert.ok((await insert(client,[aid,bid])).error);
  assert.equal(ok(await insert(admin,[aid,bid])).length,2);
  assert.equal((await insert(admin,[adminId,aid])).error?.code,"23P01");
  assert.equal(ok(await admin.from("time_entries").select("id").eq("started_at",base.started_at)).length,2);
});

test("deactivation invalidates data access for an already issued member JWT", async () => {
  ok(await service.from("profiles").update({ is_active: false }).eq("id", aid));
  assert.ok((await a.rpc("agenda_action",{p_action:"unread",p_data:{}})).error);
  assert.ok((await a.rpc("crm",{p_action:"list",p_data:{}})).error);
  assert.ok((await a.rpc("workshop",{p_action:"summary",p_data:{}})).error);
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

test("release feed is private, published once, and mail claims cannot repeat",async()=>{
 const anon=createClient(url,key,options);
 denied(await anon.rpc("platform_feed"));
 assert.ok((await adminAal1.rpc("platform_feed")).error);
 const version="2026-12-21.1";
 assert.ok((await a.rpc("platform_feed")).error);
 const initial=ok(await b.rpc("platform_feed"));
 assert.ok(!initial.some(r=>r.version===version));
 const proof=randomUUID();
 sql(`update private.platform_updates set proof_hash=private.fingerprint('${uuid(proof)}'),expires=now()+interval '10 minutes' where version='${version}'`);
 const worker=(client,act,extra={})=>client.rpc("update_worker",{act,d:{proof,...extra}});
 for(const c of [a,b,admin,anon])assert.ok((await worker(c,"pending")).error);
 assert.ok((await worker(service,"pending",{proof:"wrong"})).error);
 assert.ok((await worker(service,"publish",{version:"bad"})).error);
 assert.ok((await worker(service,"claim")).error);
 ok(await worker(service,"publish",{version}));
 const total=ok(await admin.rpc("platform_feed")).find(r=>r.version===version).mail.total;
 assert.ok(total>=2);
 assert.equal(sql(`select count(*) from private.update_mail where member='${uuid(aid)}'`),"0");
 assert.equal(ok(await b.rpc("platform_feed")).find(r=>r.version===version).mail,undefined);
 const claimed=await Promise.all([worker(service,"claim"),worker(service,"claim")]);
 const rows=claimed.map(ok);
 assert.notEqual(rows[0].id,rows[1].id);
 for(const row of rows)assert.equal(ok(await worker(service,"finish",{id:row.id,state:"sent"})),true);
 assert.equal(ok(await worker(service,"finish",{id:rows[0].id,state:"sent"})),false);
 ok(await worker(service,"publish",{version}));
 const mail=ok(await admin.rpc("platform_feed")).find(r=>r.version===version).mail;
 assert.equal(mail.sent,2);
 assert.equal(mail.total,total);
});

test("MCP legacy consent stays read-only and administrators require MFA",async()=>{
 const anon=createClient(url,key,options);
 for(const c of [anon,a,adminAal1])assert.ok((await c.rpc("mcp_account",{act:"issue"})).error);
 const creds=ok(await admin.rpc("mcp_account",{act:"issue"}));
 const call=(tool,args={},c=service)=>c.rpc("mcp_query",{tool,args,proof:creds.token});
 for(const c of [anon,a,admin])assert.ok((await call("agenda",{},c)).error);
 assert.ok((await call("update")).error);
 assert.ok((await call("agenda",{van:"2026-12-01",tot:"2027-01-31"})).error);
 for(const tool of ["agenda","werkorders","voorraad"]){
   const data=ok(await call(tool));
   assert.ok(Array.isArray(data.resultaten));
   assert.doesNotMatch(JSON.stringify(data),/"(email|notes|sale_cents|material_cents|phone|customer_id|vin|plate|scope)":/);
 }
 assert.ok(ok(await admin.rpc("mcp_account",{act:"status"})).expires);
 ok(await admin.rpc("mcp_account",{act:"revoke"}));
 assert.ok((await call("agenda")).error);
});

test("all historical changes stay private and outside the team mail queue",async()=>{
 const rows=ok(await admin.rpc("platform_feed"));
 const team=ok(await b.rpc("platform_feed"));
 const history=rows.filter(row=>row.archived);
 assert.equal(history.length,20);
 assert.ok(history.every(row=>!row.mail && row.commits.length>0));
 assert.ok(team.every(row=>row.mail===undefined));
 assert.equal(team.filter(row=>row.github_pr===47).length,1);
 assert.equal(rows.find(row=>row.github_pr===47).mail.sent,2);
 assert.ok(!rows.some(row=>row.version==="2026-12-21.2"));
 assert.deepEqual(rows.map(row=>row.published),rows.map(row=>row.published).sort((a,b)=>Date.parse(b)-Date.parse(a)));
 const sources=rows.flatMap(row=>row.commits.map(c=>c.sha));
 assert.equal(sources.length,54);
 assert.equal(new Set(sources).size,54);
 assert.ok(sources.includes("231ebf55ac901f44796b435dbef731e9bc5d3798"));
 assert.ok(sources.some(s=>s.startsWith("a7aa7db")));
 assert.equal(sql("select count(*) from private.update_mail where version like 'github-%'"),"0");
 assert.equal(sql("select has_table_privilege('authenticated','private.github_history','select')"),"f");
 assert.equal(sql("select has_function_privilege('authenticated','private.platform_feed_before_history()','execute')"),"f");
});

test("MCP writes honor delegation, membership, assignment, stock holds and revisions",async()=>{
 const member=await user("mcp-member"), other=await user("mcp-other");
 sql("update public.profiles set display_name='MCP Test' where id='"+member.id+"'");
 const issue=async(c,act="issue_write")=>{
   const {token}=ok(await c.rpc("mcp_account",{act}));
   return (tool,args={})=>service.rpc("mcp_query",{tool,args,proof:token});
 };
 const adm=await issue(admin), read=await issue(member.client,"issue"), outsider=await issue(other.client);
 const shift={id:randomUUID(),titel:"MCP planning",van:"2097-01-03T10:00:00+01:00",tot:"2097-01-03T14:00:00+01:00",team:["MCP Test"]};
 const filter={van:"2097-01-03",zoek:"MCP planning"};
 for(const tool of ["mcp_account","profiles","role","password","preferences","account","update_user","invite","mcp_write"]){
   denied(await adm(tool,{role:"admin"}));
 }
 denied(await adm("shift_plannen",{...shift,email:"x@example.test"}));
 denied(await outsider("shift_plannen",shift));
 ok(await adm("shift_plannen",shift));
 const response={id:shift.id,revisie:1,antwoord:"yes"};
 denied(await read("beschikbaarheid_doorgeven",response));
 const team=await issue(member.client);
 denied(await read("agenda",filter));
 assert.equal(ok(await member.client.rpc("mcp_account",{act:"status"})).can_write,true);
 assert.equal(ok(await outsider("agenda",filter)).resultaten.length,0);
 denied(await outsider("beschikbaarheid_doorgeven",response));
 denied(await team("beschikbaarheid_doorgeven",{...response,user_id:adminId}));
 ok(await team("beschikbaarheid_doorgeven",response));
 assert.equal(ok(await team("agenda",filter)).resultaten[0].mijn_antwoord,"yes");
 const id=ok(await admin.rpc("orders",{p_action:"create",p_data:{title:"MCP testorder",scope:"Licht",status:"planned",owner_id:adminId,planned_minutes:60}}));
 const orders=async(c)=>ok(await c("werkorders",{zoek:"MCP testorder"})).resultaten;
 assert.equal((await orders(team)).length,0);
 ok(await adm("werkorder_wijzigen",{id,revisie:1,status:"working"}));
 const task={id,revisie:2,taak:"Monteren",team:shift.team};
 denied(await team("taak_toevoegen",task));
 ok(await adm("taak_toevoegen",task));
 assert.equal((await orders(outsider)).length,0);
 const order=(await orders(team))[0];
 const toggle={id,revisie:order.revisie,taaknummer:order.taken[0].taaknummer,klaar:true};
 denied(await outsider("taak_status",toggle));
 denied(await team("werkorder_wijzigen",{id,revisie:order.revisie,status:"waiting"}));
 ok(await team("taak_status",toggle));
 denied(await team("taak_status",toggle));
 assert.equal((await orders(team))[0].taken[0].klaar,true);
 const product=ok(await admin.rpc("save_stock_product",{p_id:null,p_name:"MCP fibres",p_unit:"stuk",p_active:true,p_barcode:null,p_category:"fibres",p_source:null}));
 const add={artikel_id:product.id,verzoek_id:randomUUID(),soort:"aanvullen",wijziging:12};
 ok(await team("voorraad_boeken",add));ok(await team("voorraad_boeken",add));
 denied(await team("voorraad_boeken",{...add,soort:"correctie",reden:"Test",verzoek_id:randomUUID()}));
 const hold={id:shift.id,revisie:1,artikel_id:product.id,soort:"reserveren",aantal:6,gereserveerd:0,verzoek_id:randomUUID()};
 denied(await team("materiaal_boeken",hold));
 ok(await adm("materiaal_boeken",hold));
 const consume={...hold,soort:"verbruik",gereserveerd:6,verzoek_id:randomUUID()};
 denied(await outsider("materiaal_boeken",consume));
 ok(await team("materiaal_boeken",consume));ok(await team("materiaal_boeken",consume));
 assert.equal(ok(await team("voorraad",{zoek:"MCP fibres"})).resultaten[0].vrij,6);
 assert.equal(sql("select actor_id from public.stock_movements where id='"+consume.verzoek_id+"'"),member.id);
 sql("update public.profiles set role='admin' where id='"+member.id+"'; update public.profiles set is_active=false where id='"+other.id+"'");
 denied(await team("agenda",filter));denied(await outsider("voorraad"));
 denied(await member.client.rpc("mcp_account",{act:"issue_write"}));
 ok(await admin.rpc("mcp_account",{act:"revoke"}));
 denied(await adm("werkorders"));
});
