import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../data/client";
import { local } from "../lib/time";
import { Loading, Notice } from "../components/ui";

type Info = {
  starts: string;
  ends?: string;
  title: string;
  work: string;
  submitted: boolean;
};
export default function CustomerChange() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [info, setInfo] = useState<Info | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const invalid =
    "Deze link is niet meer geldig. Neem contact op met Lunar Customs via contact@lunarcustoms.com.";
  useEffect(() => {
    let active = true;
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setError(invalid);
      return;
    }
    void supabase
      .rpc("customer_link", { p_token: token, p_message: null })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) setError(invalid);
        else setInfo(data as unknown as Info);
      });
    return () => {
      active = false;
    };
  }, [token]);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!info || busy || info.submitted) return;
    const message = String(
      new FormData(e.currentTarget).get("request") ?? "",
    ).trim();
    if (!message) {
      setError("Beschrijf wat je wilt aanpassen.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("customer_link", {
        p_token: token,
        p_message: message,
      });
      if (error || !data) throw new Error();
      setInfo(data as unknown as Info);
    } catch {
      setError(
        "Je verzoek is niet bevestigd. Controleer je verbinding of mail contact@lunarcustoms.com.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-card">
      <div className="panel ops">
        <p className="eyebrow">LUNAR CUSTOMS</p>
        <h1>Je afspraak</h1>
        <Notice error>{error}</Notice>
        {!info && !error && <Loading />}
        {info && (
          <>
            <strong>
              {info.ends && "Brengen · "}
              {local(info.starts)
                .setLocale("nl")
                .toFormat("cccc d LLLL yyyy 'om' HH:mm")}{" "}
              uur
            </strong>
            {info.ends && (
              <strong>
                Ophalen ·{" "}
                {local(info.ends)
                  .setLocale("nl")
                  .toFormat("cccc d LLLL yyyy 'om' HH:mm")}{" "}
                uur
              </strong>
            )}
            <div className="crm-note">
              <strong>{info.title}</strong>
              <p>{info.work}</p>
            </div>
            {info.submitted ? (
              <Notice>
                Je verzoek is ontvangen. We nemen contact met je op. Tot onze
                bevestiging blijft de bestaande afspraak gelden.
              </Notice>
            ) : (
              <form className="ops-change" onSubmit={send}>
                <label>
                  Wat wil je aanpassen aan de werkzaamheden?
                  <textarea
                    name="request"
                    required
                    rows={5}
                    maxLength={1500}
                    placeholder="Bijvoorbeeld meer sterren of een andere kleur bekleding"
                  />
                </label>
                <small>
                  Datum en tijd blijven staan. Wij bekijken je verzoek en nemen
                  contact met je op over de mogelijkheden en eventuele extra
                  kosten.
                </small>
                <button className="primary" disabled={busy}>
                  {busy ? "Versturen…" : "Wijziging aanvragen"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
