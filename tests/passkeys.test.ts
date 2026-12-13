import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Shell } from "../src/components/Shell";
import { Login } from "../src/auth/pages";
import { passkeyError } from "../src/auth/passkeys";
import { offerAutofill, registerHere } from "../src/auth/devicePasskey";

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
    expect(html.toLowerCase()).toContain('autocomplete="username webauthn"');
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

function fixture() {
  class Key {
    static isConditionalMediationAvailable = vi.fn(async () => true);
    id = "fixture";
    rawId = new Uint8Array([255, 254]).buffer;
    getClientExtensionResults() {
      return {};
    }
    response = {
      clientDataJSON: this.rawId,
      signature: this.rawId,
      authenticatorData: this.rawId,
      userHandle: null,
    };
  }
  vi.stubGlobal("PublicKeyCredential", Key);
  const credentials = {
    get: vi.fn(async (options: CredentialRequestOptions) =>
      Object.assign(new Key(), { options }),
    ),
    create: vi.fn(async (options: CredentialCreationOptions) =>
      Object.assign(new Key(), {
        options,
        response: {
          attestationObject: new ArrayBuffer(4),
          clientDataJSON: new ArrayBuffer(1),
        },
      }),
    ),
  };
  vi.stubGlobal("navigator", { credentials });
  const start = async () => ({
    data: {
      challenge_id: "c",
      options: {
        challenge: "__4",
        rpId: "example.test",
        user: { id: "__4" },
        authenticatorSelection: { userVerification: "required" },
        excludeCredentials: [{ id: "__4", type: "public-key" }],
      },
    },
  });
  const api = {
    startAuthentication: vi.fn(start),
    startRegistration: vi.fn(start),
    verifyAuthentication: vi.fn(async () => ({ data: { session: {} } })),
    verifyRegistration: vi.fn(async () => ({ error: null })),
  };
  return {
    Key,
    api: api as unknown as Parameters<typeof registerHere>[0],
    credentials,
  };
}
it("vraagt een vindbare lokale passkey met behoud van verificatie en uitsluitingen", async () => {
  const { api, credentials } = fixture();
  await registerHere(api);
  expect(credentials.create.mock.calls[0][0].publicKey).toMatchObject({
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "required",
      userVerification: "required",
    },
    excludeCredentials: [{ id: new Uint8Array([255, 254]) }],
  });
  expect(api.verifyRegistration).toHaveBeenCalledWith(
    expect.objectContaining({
      challengeId: "c",
      credential: expect.objectContaining({
        response: expect.objectContaining({ attestationObject: "AAAAAA" }),
      }),
    }),
  );
});
it("gebruikt alleen conditioneel invullen en verifieert de gekozen passkey", async () => {
  const { api, credentials } = fixture(),
    select = vi.fn();
  await offerAutofill(api, new AbortController().signal, select);
  expect(credentials.get.mock.calls[0][0]).toMatchObject({
    mediation: "conditional",
    publicKey: { rpId: "example.test", challenge: new Uint8Array([255, 254]) },
  });
  expect(select).toHaveBeenCalledOnce();
  expect(api.verifyAuthentication).toHaveBeenCalledWith(
    expect.objectContaining({
      challengeId: "c",
      credential: expect.objectContaining({
        response: expect.objectContaining({ signature: "__4" }),
      }),
    }),
  );
});
it("opent geen venster bij ontbrekende ondersteuning en negeert late resultaten", async () => {
  const { Key, api, credentials } = fixture(),
    controller = new AbortController(),
    select = vi.fn();
  Key.isConditionalMediationAvailable.mockResolvedValueOnce(false);
  await offerAutofill(api, controller.signal, select);
  expect(api.startAuthentication).not.toHaveBeenCalled();
  credentials.get.mockImplementationOnce(async (options) => {
    controller.abort();
    return Object.assign(new Key(), { options });
  });
  await offerAutofill(api, controller.signal, select);
  expect(select).not.toHaveBeenCalled();
  expect(api.verifyAuthentication).not.toHaveBeenCalled();
});
