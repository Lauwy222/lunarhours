export function supportsPasskeys(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof window.PublicKeyCredential === "function" &&
    typeof window.navigator.credentials?.get === "function" &&
    typeof window.navigator.credentials?.create === "function"
  );
}

export function passkeyError(error: unknown, fallback: string): string {
  const e = error as {
    name?: string;
    cause?: { name?: string };
    code?: string;
    status?: number;
  } | null;
  const name = e?.cause?.name ?? e?.name;
  if (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    e?.code === "ERROR_CEREMONY_ABORTED"
  )
    return "De passkey is niet bevestigd. Probeer het opnieuw of gebruik je wachtwoord.";
  if (
    name === "InvalidStateError" ||
    e?.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED"
  )
    return "Deze passkey is al gekoppeld. Kies een ander apparaat of een andere wachtwoordmanager.";
  if (name === "SecurityError" || e?.code === "ERROR_INVALID_RP_ID")
    return "Open https://hrs.lunarcustoms.com rechtstreeks in je browser om een passkey te gebruiken.";
  if (e?.status === 429) return "Te veel pogingen. Probeer het later opnieuw.";
  if (e?.code === "reauthentication_needed" || e?.code === "session_not_found")
    return "Log opnieuw in en probeer het daarna nog eens.";
  return fallback;
}
