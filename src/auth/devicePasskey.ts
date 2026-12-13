import type { SupabaseClient } from "@supabase/supabase-js";

type Api = SupabaseClient["auth"]["passkey"];
type Verified = Parameters<Api["verifyRegistration"]>[0]["credential"];

// Older Safari versions lack the WebAuthn JSON conversion methods.
function decode(value: string) {
  return Uint8Array.from(
    atob(value.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
}
function encode(data: ArrayBuffer) {
  let binary = "";
  for (const byte of new Uint8Array(data)) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
function descriptor(d: PublicKeyCredentialDescriptorJSON) {
  return {
    ...d,
    id: decode(d.id),
    type: "public-key" as const,
    transports: d.transports as AuthenticatorTransport[] | undefined,
  };
}
function serialize(result: Credential | null) {
  if (!(result instanceof PublicKeyCredential))
    throw new DOMException("Cancelled", "NotAllowedError");
  if (result.toJSON) return result.toJSON() as Verified;
  const r = result.response;
  const response =
    "attestationObject" in r
      ? {
          attestationObject: encode(
            (r as AuthenticatorAttestationResponse).attestationObject,
          ),
          transports: (r as AuthenticatorAttestationResponse).getTransports?.(),
        }
      : assertion(r as AuthenticatorAssertionResponse);
  return {
    id: result.id,
    rawId: encode(result.rawId),
    type: "public-key",
    authenticatorAttachment: result.authenticatorAttachment ?? undefined,
    clientExtensionResults: result.getClientExtensionResults(),
    response: { clientDataJSON: encode(r.clientDataJSON), ...response },
  } as Verified;
}
function assertion(r: AuthenticatorAssertionResponse) {
  return {
    authenticatorData: encode(r.authenticatorData),
    signature: encode(r.signature),
    userHandle: r.userHandle ? encode(r.userHandle) : undefined,
  };
}

export async function registerHere(api: Api) {
  const { data, error } = await api.startRegistration();
  if (!data) throw error;
  const o = data.options as PublicKeyCredentialCreationOptionsJSON;
  const publicKey =
    PublicKeyCredential.parseCreationOptionsFromJSON?.(o) ??
    ({
      ...o,
      challenge: decode(o.challenge),
      user: { ...o.user, id: decode(o.user.id) },
      excludeCredentials: o.excludeCredentials?.map(descriptor),
    } as PublicKeyCredentialCreationOptions);
  publicKey.authenticatorSelection = {
    ...publicKey.authenticatorSelection,
    authenticatorAttachment: "platform",
    residentKey: "required",
    requireResidentKey: true,
  };
  const localOptions = { ...publicKey, hints: ["client-device"] };
  const credential = serialize(
    await navigator.credentials.create({ publicKey: localOptions }),
  );
  return api.verifyRegistration({ challengeId: data.challenge_id, credential });
}

// Never show an unsolicited modal. Ignore background errors until a passkey was chosen.
export async function offerAutofill(
  api: Api,
  signal: AbortSignal,
  onSelect: () => void,
) {
  if (
    !(await PublicKeyCredential.isConditionalMediationAvailable?.()) ||
    signal.aborted
  )
    return;
  const { data } = await api.startAuthentication();
  if (!data || signal.aborted) return;
  const o = data.options as PublicKeyCredentialRequestOptionsJSON;
  const publicKey =
    PublicKeyCredential.parseRequestOptionsFromJSON?.(o) ??
    ({
      ...o,
      challenge: decode(o.challenge),
      allowCredentials: o.allowCredentials?.map(descriptor),
    } as PublicKeyCredentialRequestOptions);
  const result = await navigator.credentials.get({
    publicKey,
    mediation: "conditional",
    signal,
  });
  if (!result || signal.aborted) return;
  onSelect();
  const verified = await api.verifyAuthentication({
    challengeId: data.challenge_id,
    credential: serialize(result),
  });
  if (!verified.data?.session) throw verified.error;
}
