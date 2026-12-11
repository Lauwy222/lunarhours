import type { SupabaseClient } from "@supabase/supabase-js";

export async function requestPasswordRecovery(
  auth: Pick<SupabaseClient["auth"], "resetPasswordForEmail">,
  email: string,
  origin: string,
): Promise<string> {
  const { error } = await auth.resetPasswordForEmail(email.trim(), {
    redirectTo: origin + "/reset-password",
  });
  if (error?.status === 429)
    return "Er zijn te veel aanvragen. Probeer het later opnieuw.";
  if (error && (!error.status || error.status >= 500))
    return "Wachtwoordherstel is tijdelijk niet beschikbaar. Probeer het later opnieuw.";
  // Auth can also return an account-specific 4xx. Keep the public reply neutral.
  return "Als dit e-mailadres bij een account hoort, ontvang je een herstellink.";
}
