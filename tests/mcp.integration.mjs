// Exercise the real provider with an in-memory KV and a fake Supabase bridge. No network or deploy.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { origin, bridge, callback } from "../worker/mcp.js";
registerHooks({
  resolve(id, context, next) {
    return id === "cloudflare:workers"
      ? {
          shortCircuit: true,
          url: "data:text/javascript,export class WorkerEntrypoint{}",
        }
      : next(id, context);
  },
});
const { default: worker } = await import("../worker/index.js");
const map = new Map();
const env = {
  OAUTH_KV: {
    async get(key, type) {
      const v = map.get(key);
      return !v
        ? null
        : type === "json" || type?.type === "json"
          ? JSON.parse(v)
          : v;
    },
    async put(k, v) {
      map.set(k, v);
    },
    async delete(k) {
      map.delete(k);
    },
    async list({ prefix }) {
      return {
        keys: [...map.keys()]
          .filter((k) => k.startsWith(prefix))
          .map((name) => ({ name })),
        list_complete: true,
      };
    },
  },
};
let queries = 0;
const ctx = () => ({
  waitUntil(p) {
    void p;
  },
  passThroughOnException() {},
});
const call = (path, init) =>
  worker.fetch(new Request(origin + path, init), env, ctx());
const post = (body, headers = {}) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});
test("MCP uses PKCE, consent and read-only tools", async () => {
  globalThis.fetch = async (url, init) => {
    assert.equal(url, bridge);
    const body = JSON.parse(init.body);
    if (body.action === "mcp_issue")
      return Response.json({ actor: "demo", token: "test-read-only" });
    assert.equal(body.action, "mcp_query");
    assert.equal(body.proofKey, "test-read-only");
    queries++;
    return Response.json({ resultaten: [] });
  };
  const metadata = await (
    await call("/.well-known/oauth-authorization-server")
  ).json();
  assert.equal(metadata.registration_endpoint, origin + "/oauth/register");
  const resource = await (
    await call("/.well-known/oauth-protected-resource/mcp")
  ).json();
  assert.equal(resource.resource, origin + "/mcp");
  const rpc = (method, params, token) =>
    call(
      "/mcp",
      post(
        { jsonrpc: "2.0", method, id: 1, params },
        token ? { authorization: "Bearer " + token } : {},
      ),
    );
  const list = (await (await rpc("tools/list")).json()).result.tools;
  assert.deepEqual(
    list.map((t) => t.name),
    ["agenda", "werkorders", "voorraad"],
  );
  assert.ok(list.every((t) => t.annotations.readOnlyHint));
  assert.equal((await rpc("tools/call", { name: "agenda" })).status, 401);
  assert.equal(queries, 0);
  const redirect_uri = "https://chatgpt.com/connector_platform_oauth_redirect";
  assert.equal(
    callback(
      "https://chatgpt.com.example.org/connector_platform_oauth_redirect",
    ),
    false,
  );
  const register = (url) =>
    call(
      "/oauth/register",
      post({
        redirect_uris: [url],
        client_name: "ChatGPT",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
      }),
    );
  assert.equal((await register("https://example.test/")).status, 400);
  const reg = await register(redirect_uri);
  assert.equal(reg.status, 201);
  const { client_id } = await reg.json();
  const verifier = "v".repeat(55);
  const challenge = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  ).toString("base64url");
  const params = {
    client_id,
    redirect_uri,
    response_type: "code",
    resource: origin + "/mcp",
    scope: "lunar:read offline_access",
    state: "example",
    code_challenge: challenge,
    code_challenge_method: "S256",
  };
  const page = await call("/authorize?" + new URLSearchParams(params));
  assert.equal(page.status, 302);
  const handle = new URL(page.headers.get("location")).searchParams.get(
    "handle",
  );
  const cookie = page.headers
    .getSetCookie()
    .map((s) => s.split(";")[0])
    .join("; ");
  const approve = (cookie) =>
    call(
      "/authorize",
      post(
        { handle, decision: "approve" },
        { origin, authorization: "Bearer test-only", cookie },
      ),
    );
  assert.equal((await approve("")).status, 400);
  const response = await approve(cookie);
  assert.equal(response.status, 200);
  const target = new URL((await response.json()).redirect);
  assert.equal(target.origin, "https://chatgpt.com");
  assert.equal(target.searchParams.get("state"), "example");
  const exchange = await call("/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      redirect_uri,
      code: target.searchParams.get("code"),
      grant_type: "authorization_code",
      code_verifier: verifier,
      resource: origin + "/mcp",
    }),
  });
  assert.equal(exchange.status, 200);
  const token = (await exchange.json()).access_token;
  assert.ok(token);
  for (const tool of list)
    assert.equal(
      (await rpc("tools/call", { name: tool.name, arguments: {} }, token))
        .status,
      200,
    );
  assert.equal(queries, 3);
  assert.equal(
    (await (await rpc("tools/call", { name: "delete" }, token)).json()).error
      .code,
    -32602,
  );
  assert.equal(queries, 3);
});
