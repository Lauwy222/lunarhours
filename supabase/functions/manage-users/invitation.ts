// Only send fixed messages to the admin. Auth errors can contain SMTP details.
export function invitationFailure(
  error: { status?: number; code?: string; message?: string } | null,
  channel: "email" | "link" = "email",
) {
  const code = error?.code;
  if (code === "email_exists" || code === "user_already_exists")
    return {
      status: 409,
      message:
        "Dit e-mailadres heeft al een account. Controleer het teamoverzicht en heractiveer het teamlid zo nodig.",
    };
  if (
    error?.status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit"
  )
    return {
      status: 429,
      message:
        "De verzendlimiet is bereikt. Wacht even voordat je opnieuw uitnodigt.",
    };
  if (code === "email_address_invalid" || code === "validation_failed")
    return {
      status: 400,
      message: "Controleer het e-mailadres van het teamlid.",
    };
  if (channel === "link")
    return {
      status: 502,
      message:
        "Geen uitnodigingslink ontvangen. Controleer het teamoverzicht en probeer de link opnieuw te maken.",
    };
  if (
    code === "email_address_not_authorized" ||
    code === "email_provider_disabled" ||
    /sending (?:an? )?(?:invite|invitation) (?:email|mail)|smtp|mail delivery|application-specific password/i.test(
      error?.message ?? "",
    )
  )
    return {
      status: 502,
      message:
        "De mailserver kon de uitnodiging niet versturen. Kies ‘Uitnodigingslink maken’ of controleer de SMTP-instellingen van Supabase.",
    };
  return {
    status: 502,
    message:
      "De e-mailuitnodiging is niet bevestigd. Controleer of het teamlid al in de lijst staat. Kies anders ‘Uitnodigingslink maken’ om de link zelf te delen.",
  };
}

// Only an unclaimed invitation can be shared. Never issue a recovery or login
// link for an existing account through the team management screen.
export function invitationUrl(
  email: string,
  user: {
    email?: string;
    email_confirmed_at?: string;
    last_sign_in_at?: string;
  },
  properties?: unknown,
) {
  if (
    user.email?.toLowerCase() !== email ||
    user.email_confirmed_at ||
    user.last_sign_in_at ||
    !properties ||
    typeof properties !== "object" ||
    !("verification_type" in properties) ||
    properties.verification_type !== "invite" ||
    !("hashed_token" in properties) ||
    typeof properties.hashed_token !== "string" ||
    !/^[a-zA-Z0-9_-]{32,160}$/.test(properties.hashed_token)
  )
    return null;
  return "https://hrs.lunarcustoms.com/uitnodiging#" + properties.hashed_token;
}
