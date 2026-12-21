import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../data/client";
import { useAuth } from "./AuthProvider";
import { passkeyError, supportsPasskeys } from "./passkeys";
import { Loading, Notice } from "../components/ui";

import { offerAutofill } from "./devicePasskey";

function useAgendaDestination() {
  const [params] = useSearchParams();
  if(params.get("destination")==="updates") return "/updates";
  const connect=params.get("connect");
  if(connect?.startsWith("?")) return "/connect"+connect;
  const day = params.get("day") ?? "",
    shift = params.get("shift") ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && /^[0-9a-f-]{36}$/.test(shift)
    ? "/agenda?day=" + day + "&view=day&shift=" + shift
    : "/";
}
export function Login() {
  const destination = useAgendaDestination();
  const { session, loading } = useAuth();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [reset, setReset] = useState(false),
    [pending, setPending] = useState<"form" | "passkey" | null>(null),
    [message, setMessage] = useState("");
  const busy = pending !== null;
  const autofill = useRef<AbortController | null>(null);
  useEffect(() => {
    if (busy || loading || session || reset || !supportsPasskeys()) return;
    let last = 0;
    function offer() {
      if (document.visibilityState === "hidden" || Date.now() - last < 240000)
        return;
      last = Date.now();
      autofill.current?.abort();
      const controller = new AbortController();
      autofill.current = controller;
      let selected = false;
      void offerAutofill(supabase.auth.passkey, controller.signal, () => {
        selected = true;
        setPending("passkey");
        setMessage("");
      })
        .catch((error) => {
          if (selected)
            setMessage(
              passkeyError(
                error,
                "Kies je passkey opnieuw of gebruik je wachtwoord.",
              ),
            );
        })
        .finally(() => {
          if (selected) setPending(null);
        });
    }
    offer();
    document.addEventListener("visibilitychange", offer);
    const timer = window.setInterval(offer, 240000);
    return () => {
      document.removeEventListener("visibilitychange", offer);
      window.clearInterval(timer);
      autofill.current?.abort();
    };
  }, [busy, loading, session, reset]);
  async function signInWithPasskey() {
    if (busy) return;
    autofill.current?.abort();
    setPending("passkey");
    setMessage("");
    try {
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error || !data?.session) throw error;
    } catch (error) {
      setMessage(
        passkeyError(
          error,
          "Inloggen met een passkey is niet gelukt. Probeer je wachtwoord.",
        ),
      );
    } finally {
      setPending(null);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    autofill.current?.abort();
    setPending("form");
    setMessage("");
    try {
      if (reset) {
        await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        setMessage(
          "Als dit e-mailadres bij een account hoort, ontvang je een herstellink.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error)
          setMessage(
            "Inloggen is niet gelukt. Controleer je gegevens of probeer het later opnieuw.",
          );
      }
    } catch {
      setMessage("Verbinding mislukt. Probeer het opnieuw.");
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading />;
  if (session) return <Navigate to={destination} replace />;
  return (
    <div className="login-page">
      <section className="login-story">
        <Link className="brand" to="/">
          LUNAR<span>HRS</span>
          <i>●</i>
        </Link>
        <p className="eyebrow">HET WERK ACHTER DE CUSTOMS</p>
        <h1>
          Mooi werk.
          <br />
          Helder overzicht.
        </h1>
        <p>
          Je werkmomenten, ons team en de voorraad.
          <br />
          Alles op één plek.
        </p>
        <div className="orbit" aria-hidden="true">
          <div />
          <span>LUNAR CUSTOMS</span>
        </div>
        <small>BERKEL EN RODENRIJS · INTERN TEAMPORTAAL</small>
      </section>
      <section className="login-form">
        <div>
          <p className="eyebrow">WELKOM TERUG</p>
          <h2>{reset ? "Wachtwoord herstellen" : "Aan de slag."}</h2>
          <p className="muted">
            {reset
              ? "Ontvang een link op je e-mailadres."
              : "Log in met je persoonlijke teamaccount."}
          </p>
          <form onSubmit={submit}>
            <label>
              E-mailadres
              <input
                type="email"
                name="username"
                autoComplete={reset ? "username" : "username webauthn"}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {!reset && (
              <label>
                Wachtwoord
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            <Notice>{message}</Notice>
            <button className="primary" disabled={busy}>
              {pending === "form"
                ? "Even geduld…"
                : reset
                  ? "Stuur herstellink"
                  : "Inloggen →"}
            </button>
            {!reset && supportsPasskeys() && (
              <>
                <button
                  type="button"
                  className="passkey-login"
                  disabled={busy}
                  onClick={signInWithPasskey}
                >
                  <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="7" cy="12" r="5" />
                    <path d="M12 12h10m-2 0v4m-4-4v3" />
                  </svg>
                  {pending === "passkey"
                    ? "Bevestig op je apparaat…"
                    : "Inloggen met passkey"}
                </button>
                <small className="muted">
                  Op iPhone kun je op het e-mailveld tikken en een passkey uit
                  Wachtwoorden kiezen. Alleen een QR-code? Log in met je
                  wachtwoord en voeg via je naam een passkey toe op dit
                  apparaat.
                </small>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              className="text-button"
              onClick={() => {
                autofill.current?.abort();
                setReset(!reset);
                setMessage("");
              }}
            >
              {reset ? "Terug naar inloggen" : "Wachtwoord vergeten?"}
            </button>
          </form>
          <p className="fine">
            Alleen voor uitgenodigde teamleden van Lunar Customs.
          </p>
        </div>
      </section>
    </div>
  );
}
export function Callback() {
  const { loading, session } = useAuth();
  if (loading) return <Loading />;
  return session ? (
    <Navigate to="/reset-password" replace />
  ) : (
    <div className="auth-card">
      <h1>Link niet geldig</h1>
      <p>
        De link is verlopen of al gebruikt. Vraag een nieuwe herstellink aan.
      </p>
      <Link to="/login">Naar inloggen</Link>
    </div>
  );
}
export function ResetPassword() {
  const { session, loading } = useAuth();
  const [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("De wachtwoorden komen niet overeen.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(
        "Wachtwoord wijzigen is niet gelukt. Gebruik een nieuw wachtwoord van minimaal 12 tekens of vraag een nieuwe link aan.",
      );
      setBusy(false);
    } else window.location.replace("/");
  }
  if (loading) return <Loading />;
  if (!session) return <Callback />;
  return (
    <div className="auth-card">
      <p className="eyebrow">JE TEAMACCOUNT</p>
      <h1>Stel je wachtwoord in</h1>
      <form onSubmit={submit}>
        <label>
          Nieuw wachtwoord
          <input
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label>
          Herhaal wachtwoord
          <input
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        <Notice error>{error}</Notice>
        <button className="primary" disabled={busy}>
          {busy ? "Opslaan…" : "Wachtwoord opslaan"}
        </button>
      </form>
      <Link to="/login">Terug</Link>
    </div>
  );
}
export function Mfa() {
  const destination = useAgendaDestination();
  const { session, profile, aal, loading, refresh, logout } = useAuth();
  const [factor, setFactor] = useState(""),
    [qr, setQr] = useState(""),
    [secret, setSecret] = useState(""),
    [code, setCode] = useState(""),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (active) {
        setFactor(data?.totp.find((f) => f.status === "verified")?.id ?? "");
        setReady(true);
        if (error) setError("Verificatiegegevens laden is niet gelukt.");
      }
    });
    return () => {
      active = false;
    };
  }, []);
  async function enroll() {
    setBusy(true);
    setError("");
    const factors = await supabase.auth.mfa.listFactors();
    for (const f of factors.data?.all ?? [])
      if (f.status === "unverified")
        await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "LUNARHRS",
    });
    if (error) setError("Instellen is niet gelukt. Probeer opnieuw.");
    else {
      setFactor(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    }
    setBusy(false);
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor,
      code,
    });
    if (error) {
      setError("De code is onjuist of verlopen. Probeer de volgende code.");
      setBusy(false);
    } else {
      await refresh();
      navigate(destination, { replace: true });
    }
  }
  if (loading || !ready) return <Loading />;
  if (!session) return <Navigate to="/login" replace />;
  if (profile?.role !== "admin" || aal === "aal2")
    return <Navigate to={destination} replace />;
  return (
    <div className="auth-card">
      <p className="eyebrow">EXTRA BEVEILIGING</p>
      <h1>Tweestapsverificatie</h1>
      <p>Als administrator bevestig je je toegang met een authenticator-app.</p>
      <Notice error>{error}</Notice>
      {!factor ? (
        <button className="primary" disabled={busy} onClick={enroll}>
          Authenticator instellen
        </button>
      ) : (
        <form onSubmit={verify}>
          {qr && (
            <>
              <img
                className="qr"
                src={qr}
                alt="Scan deze QR-code met je authenticator-app"
              />
              <details>
                <summary>Handmatig instellen</summary>
                <code className="secret">{secret}</code>
              </details>
            </>
          )}
          <label>
            Zescijferige code
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Controleren…" : "Bevestigen"}
          </button>
        </form>
      )}
      <button
        className="text-button"
        onClick={() =>
          void logout().catch(() =>
            setError("Uitloggen mislukt. Probeer opnieuw."),
          )
        }
      >
        Uitloggen
      </button>
    </div>
  );
}
