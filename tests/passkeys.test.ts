import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Shell } from "../src/components/Shell";
import { Login } from "../src/auth/pages";
import { passkeyError } from "../src/auth/passkeys";

vi.mock("../src/auth/AuthProvider", () => ({
  useAuth: () => ({
    session: null,
    loading: false,
    profile: { display_name: "Test Lid", role: "member", avatar_path: null },
  }),
}));

afterEach(() => vi.unstubAllGlobals());

function render(component: typeof Shell | typeof Login) {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(component)),
  );
}

describe("Profiel en inloggen", () => {
  it("linkt alleen de naam en avatar naar het profiel en houdt uitloggen apart", () => {
    const html = render(Shell);
    expect(html.match(/href="\/profile"/g)).toHaveLength(1);
    expect(html.match(/<nav\b.*?<\/nav>/)?.[0]).not.toContain("/profile");
    const link = html.match(/<a [^>]*href="\/profile"[^>]*>.*?<\/a>/)?.[0];
    expect(link).toContain('class="avatar');
    expect(link).toContain("<strong>Test Lid</strong>");
    expect(link).not.toContain("Uitloggen");
    expect(html).toContain('aria-label="Uitloggen"');
  });

  it("biedt de passkey aan zonder de wachtwoordvelden te hoeven versturen", () => {
    vi.stubGlobal("window", {
      isSecureContext: true,
      PublicKeyCredential: class {},
      navigator: { credentials: { create: vi.fn(), get: vi.fn() } },
    });
    const html = render(Login);
    expect(html).toContain('type="button" class="passkey-login"');
    expect(html).toContain("Inloggen met passkey");
    expect(html).toContain('type="password"');
    expect(html).toContain("Wachtwoord vergeten?");
  });

  it("houdt wachtwoord en herstel beschikbaar zonder WebAuthn", () => {
    const html = render(Login);
    expect(html).not.toContain("Inloggen met passkey");
    expect(html).toContain('type="password"');
    expect(html).toContain("Wachtwoord vergeten?");
  });

  it("herkent afbreken, dubbele registratie en een verkeerd domein", () => {
    expect(passkeyError({ cause: { name: "NotAllowedError" } }, "")).toContain(
      "niet bevestigd",
    );
    expect(
      passkeyError({ code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" }, ""),
    ).toContain("al gekoppeld");
    expect(passkeyError({ name: "SecurityError" }, "")).toContain(
      "hrs.lunarcustoms.com",
    );
    expect(
      passkeyError({ message: "private details" }, "Probeer opnieuw"),
    ).toBe("Probeer opnieuw");
  });
});
