import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { rpc, callback, origin, bridge } from "./mcp.js";

const fail = (status = 400) =>
  new Response(
    "Deze koppeling is ongeldig of verlopen. Start opnieuw vanuit ChatGPT.",
    { status, headers: { "cache-control": "no-store" } },
  );
const scopes = ["lunar:read", "lunar:write", "offline_access"];
async function consent(req, env) {
  const oauth = env.OAUTH_PROVIDER;
  if (req.method === "GET") {
    const auth = await oauth.parseAuthRequest(req);
    if (
      !callback(auth.redirectUri) ||
      auth.responseType !== "code" ||
      auth.codeChallengeMethod !== "S256" ||
      !auth.codeChallenge ||
      auth.scope.some((s) => !scopes.includes(s))
    )
      return fail();
    const details = await oauth.describeConsent(auth);
    const form = await oauth.beginConsent(auth);
    const params = new URLSearchParams({
      handle: form.handle,
      write: auth.scope.includes("lunar:write") ? "1" : "0",
      app: details.clientName.slice(0, 100),
    });
    form.headers.set("Location", origin + "/connect?" + params);
    return new Response(null, { status: 302, headers: form.headers });
  }
  if (
    req.method !== "POST" ||
    req.headers.get("Origin") !== origin ||
    !req.headers.get("content-type")?.includes("application/json")
  )
    return fail(403);
  const { handle, decision, write } = await req.json();
  if (typeof handle !== "string" || handle.length > 600) return fail();
  if (decision === "deny") {
    const denied = await oauth.denyConsent(req, handle);
    const redirect = denied.headers.get("Location");
    denied.headers.delete("Location");
    return Response.json({ redirect }, { headers: denied.headers });
  }
  const auth = req.headers.get("Authorization");
  if (decision !== "approve" || !auth?.startsWith("Bearer ")) return fail(403);
  const approved = await oauth.approveConsent(req, handle);
  if (!callback(approved.request.redirectUri)) return fail();
  const requested = approved.request.scope;
  if (
    (requested.length && !requested.includes("lunar:read")) ||
    (write === true && !requested.includes("lunar:write"))
  )
    return fail(403);
  const granted = ["lunar:read"];
  if (write === true) granted.push("lunar:write");
  if (requested.includes("offline_access")) granted.push("offline_access");
  const check = await fetch(bridge, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: JSON.stringify({ action: "mcp_issue", write: write === true }),
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!check.ok) return fail(403);
  const { actor, token } = await check.json();
  if (!actor || !token) return fail(403);
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request,
    userId: actor,
    metadata: { app: "ChatGPT" },
    scope: granted,
    props: { grant: token },
  });
  return Response.json({ redirect: redirectTo }, { headers: approved.headers });
}
const provider = new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: {
    async fetch(req, env, ctx) {
      if (!ctx.auth?.scope.includes("lunar:read") || !ctx.props?.grant)
        return fail(403);
      return rpc(req, ctx.props.grant, ctx.auth.scope.includes("lunar:write"));
    },
  },
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/oauth/token",
  clientRegistrationEndpoint: "/oauth/register",
  clientRegistrationCallback({ clientMetadata }) {
    const urls = clientMetadata.redirect_uris;
    if (!Array.isArray(urls) || !urls.length || !urls.every(callback))
      return {
        code: "invalid_redirect_uri",
        description: "Alleen ChatGPT wordt ondersteund.",
      };
  },
  clientRegistrationTTL: 60 * 60 * 24 * 90,
  accessTokenTTL: 3600,
  refreshTokenTTL: 60 * 60 * 24 * 30,
  scopesSupported: scopes,
  clientIdMetadataDocumentEnabled: false,
  requiredScopes: ["lunar:read", "lunar:write"],
  allowTokenExchangeGrant: false,
  resourceMetadata: {
    resource: origin + "/mcp",
    authorization_servers: [origin],
    resource_name: "Lunar Hours",
  },
  defaultHandler: {
    async fetch(req, env) {
      if (new URL(req.url).pathname === "/authorize") return consent(req, env);
      return fail(404);
    },
  },
});
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (
      !["/authorize", "/mcp"].includes(url.pathname) &&
      !url.pathname.startsWith("/oauth/") &&
      !url.pathname.startsWith("/.well-known/")
    )
      return env.ASSETS.fetch(req);
    if (url.origin !== origin) return fail(404);
    if (
      req.headers.has("origin") &&
      ![origin, "https://chatgpt.com"].includes(req.headers.get("origin"))
    )
      return fail(403);
    try {
      if (
        url.pathname === "/mcp" &&
        req.method === "POST" &&
        !req.headers.has("authorization")
      ) {
        // Only protocol discovery is public. Calls always go through the OAuth provider.
        if (Number(req.headers.get("content-length")) > 16384) return fail(413);
        const input = await req
          .clone()
          .json()
          .catch(() => null);
        if (
          [
            "initialize",
            "ping",
            "notifications/initialized",
            "tools/list",
          ].includes(input?.method)
        )
          return await rpc(req);
      }
      return await provider.fetch(req, env, ctx);
    } catch {
      return fail();
    }
  },
};
