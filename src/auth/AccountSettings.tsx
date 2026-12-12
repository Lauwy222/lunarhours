import { useState, type FormEvent } from "react";
import { useAuth } from "./AuthProvider";
import { supabase } from "../data/client";
import { Notice } from "../components/ui";

export function AccountSettings() {
  const { session, refresh } = useAuth();
  const email = session?.user.email ?? "";
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [feedback, setFeedback] = useState("");
  const [code, setCode] = useState(false);
  const [mode, setMode] = useState<"email" | "password" | null>(null);
  function show(next: typeof mode) {
    setMode(next);
    setCode(false);
    setFeedback("");
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (key: string) => String(fields.get(key) ?? "");
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      if (mode === "email") {
        const next = value("email").trim();
        if (next.toLowerCase() === email.toLowerCase()) {
          setError("Dit is al je huidige e-mailadres.");
          return;
        }
        const { data, error } = await supabase.auth.updateUser(
          { email: next },
          { emailRedirectTo: window.location.origin + "/profile" },
        );
        if (error) throw error;
        setFeedback(
          data.user?.email?.toLowerCase() === next.toLowerCase()
            ? "Je e-mailadres is gewijzigd."
            : "Controleer je oude en nieuwe mailbox en volg de bevestigingslinks om de wijziging af te ronden.",
        );
      } else {
        const password = value("new");
        if (password.length < 12 || password !== value("repeat")) {
          setError(
            "Vul twee keer hetzelfde nieuwe wachtwoord van minimaal 12 tekens in.",
          );
          return;
        }
        if (password === value("current")) {
          setError("Kies een ander wachtwoord dan je huidige wachtwoord.");
          return;
        }
        const { error } = await supabase.auth.updateUser({
          password,
          current_password: value("current"),
          ...(code ? { nonce: value("nonce").trim() } : {}),
        });
        if (error?.code === "reauthentication_needed") {
          const verify = await supabase.auth.reauthenticate();
          if (verify.error) throw verify.error;
          setCode(true);
          setFeedback(
            "Vul de controlecode uit je e-mail in en sla opnieuw op.",
          );
          return;
        }
        if (error) throw error;
        setFeedback("Je wachtwoord is gewijzigd.");
      }
      form.reset();
      setMode(null);
      setCode(false);
      await refresh();
    } catch (e) {
      const err = e as { status?: number; code?: string };
      setError(
        err.status === 429
          ? "Te veel aanvragen. Probeer het later opnieuw."
          : mode === "email"
            ? "De wijziging is niet bevestigd. Controleer het adres en je mailbox."
            : "Wachtwoord wijzigen mislukt. Controleer je huidige wachtwoord en eventuele code, of log opnieuw in.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (busy || !email) return;
    setError("");
    setFeedback("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
      setFeedback("Controleer je mailbox voor een herstellink.");
    } catch {
      setError("Herstellink aanvragen mislukt. Probeer het later opnieuw.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel form-panel account-settings">
      <h2>Inloggegevens</h2>
      <p>{email}</p>
      {!mode ? (
        <div className="crm-actions">
          <button onClick={() => show("email")}>E-mailadres wijzigen</button>
          <button onClick={() => show("password")}>Wachtwoord wijzigen</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            {mode === "email" ? (
              <label>
                Nieuw e-mailadres
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                />
              </label>
            ) : (
              <>
                <input type="hidden" autoComplete="username" value={email} />
                <label>
                  Huidig wachtwoord
                  <input
                    type="password"
                    autoComplete="current-password"
                    name="current"
                    required
                  />
                </label>
                <div className="crm-fields">
                  <label>
                    Nieuw wachtwoord (minimaal 12 tekens)
                    <input
                      required
                      type="password"
                      autoComplete="new-password"
                      name="new"
                      minLength={12}
                    />
                  </label>
                  <label>
                    Herhaal nieuw wachtwoord
                    <input
                      required
                      type="password"
                      autoComplete="new-password"
                      name="repeat"
                      minLength={12}
                    />
                  </label>
                </div>
                {code && (
                  <label>
                    Controlecode
                    <input
                      required
                      autoComplete="one-time-code"
                      name="nonce"
                      inputMode="numeric"
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void reset()}
                >
                  Herstellink aanvragen
                </button>
              </>
            )}
            <div className="crm-actions">
              <button className="primary">
                {busy
                  ? "Bezig…"
                  : mode === "email"
                    ? "Wijziging aanvragen"
                    : "Wachtwoord opslaan"}
              </button>
              <button type="button" onClick={() => show(null)}>
                Annuleren
              </button>
            </div>
          </fieldset>
        </form>
      )}
      <Notice error>{error}</Notice>
      <Notice>{feedback}</Notice>
    </section>
  );
}
