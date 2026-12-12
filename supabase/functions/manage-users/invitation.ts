// Only send fixed messages to the admin. Auth errors can contain SMTP details.
export function invitationFailure(
  error: { status?: number; code?: string; message?: string } | null,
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
  if (
    code === "email_address_not_authorized" ||
    code === "email_provider_disabled" ||
    /sending (?:an? )?(?:invite|invitation) email|smtp|mail delivery/i.test(
      error?.message ?? "",
    )
  )
    return {
      status: 502,
      message:
        "De mailserver kon de uitnodiging niet versturen. Controleer in Supabase de SMTP-instellingen en bij Gmail het app-wachtwoord.",
    };
  return {
    status: 502,
    message:
      "Uitnodiging niet bevestigd. Controleer het teamoverzicht en de Auth-logboeken in Supabase voordat je opnieuw probeert.",
  };
}
