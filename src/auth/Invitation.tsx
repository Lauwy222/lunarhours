import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { supabase } from "../data/client";
import { Loading, Notice } from "../components/ui";

export function Invitation() {
  const { loading, session } = useAuth();
  const [token] = useState(() => window.location.hash.slice(1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (window.location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
  }, []);
  async function accept() {
    if (busy || session) return;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        type: "invite",
        token_hash: token,
      });
      if (error || !data.session) {
        setError(
          "Deze link is verlopen of al gebruikt. Vraag je beheerder om een nieuwe uitnodiging.",
        );
        setBusy(false);
        return;
      }
      window.location.replace("/reset-password");
    } catch {
      setError(
        "De uitnodiging kon niet worden gecontroleerd. Probeer opnieuw.",
      );
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  return (
    <section className="auth-card">
      <p className="eyebrow">LUNAR CUSTOMS</p>
      <h1>Je teamuitnodiging</h1>
      {session && !busy ? (
        <p>
          Je bent al ingelogd. Open de uitnodiging in een privévenster als je
          een ander account wilt activeren.
        </p>
      ) : !/^[a-zA-Z0-9_-]{32,160}$/.test(token) ? (
        <p>Open de volledige link die je van de beheerder ontving.</p>
      ) : (
        <>
          <p>Accepteer de uitnodiging en stel daarna je eigen wachtwoord in.</p>
          <button className="primary" disabled={busy} onClick={accept}>
            {busy ? "Controleren…" : "Uitnodiging accepteren"}
          </button>
        </>
      )}
      <Notice error>{error}</Notice>
      <Link to="/login">Naar inloggen</Link>
    </section>
  );
}
