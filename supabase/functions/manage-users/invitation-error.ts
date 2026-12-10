export const existingAccount = {
  status: 409,
  message: "Dit account bestaat al. Controleer de status in het overzicht.",
};

export function invitationError(error: { code?: string; status?: number }) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit")
    return {
      status: 429,
      message: "De verzendlimiet is bereikt. Wacht tot de limiet is verlopen en controleer het overzicht voordat je opnieuw uitnodigt.",
    };
  if (error.code === "email_exists" || error.code === "user_already_exists")
    return existingAccount;
  if (error.code === "email_address_not_authorized")
    return {
      status: 422,
      message: "De maildienst staat verzending naar dit adres niet toe. Controleer de toegestane ontvangers en SMTP-instellingen.",
    };
  return {
    status: 502,
    message: "De maildienst heeft de uitnodiging niet bevestigd. Controleer het accountoverzicht en de e-mailconfiguratie.",
  };
}
