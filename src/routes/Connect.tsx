import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../data/client";
import { Notice, PageTitle, useLoad } from "../components/ui";

export default function Connect() {
  const [params] = useSearchParams();
  const { profile, session } = useAuth();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const handle = params.get("handle");
  async function decide(decision: string) {
    setBusy(true);
    try {
      const result = await fetch("/authorize", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session?.access_token,
        },
        body: JSON.stringify({ handle, decision }),
      });
      if (!result.ok) throw Error();
      const { redirect } = await result.json();
      if (new URL(redirect).origin !== "https://chatgpt.com") throw Error();
      window.location.assign(redirect);
    } catch {
      setError(
        "Deze aanvraag is ongeldig of verlopen. Start de koppeling opnieuw vanuit ChatGPT.",
      );
      setBusy(false);
    }
  }
  if (profile?.role !== "admin" || !handle)
    return (
      <Notice error>
        Start de koppeling vanuit ChatGPT en log in met een beheerdersaccount.
      </Notice>
    );
  return (
    <>
      <PageTitle
        title="ChatGPT koppelen"
        description="Alleen lezen · 30 dagen toegang"
      />
      <section className="panel form-panel">
        <h2>Toegang geven aan ChatGPT?</h2>
        <p>Aangevraagde appnaam (zelf opgegeven) · {params.get("app")}</p>
        <p>
          De toestemming gaat naar <strong>chatgpt.com</strong>. Ga alleen
          verder als je deze koppeling zelf hebt gestart.
        </p>
        <ul>
          <li>Agenda met werkzaamheden, collega’s en aanwezigheidstijden</li>
          <li>Werkorders met voertuigmodel, status en taken</li>
          <li>Garagevoorraad met aantallen en reserveringen</li>
        </ul>
        <p>
          ChatGPT kan niets aanpassen. De koppeling deelt geen aparte contact-
          of prijsvelden. Tekst in titels en taken is wel leesbaar.
        </p>
        <p>
          Dit vervangt je vorige koppeling. Je kunt toegang altijd intrekken via
          Mijn profiel.
        </p>
        <Notice error>{error}</Notice>
        <div className="crm-actions">
          <button
            className="primary"
            disabled={busy}
            onClick={() => void decide("approve")}
          >
            Leestoegang geven
          </button>
          <button disabled={busy} onClick={() => void decide("deny")}>
            Weigeren
          </button>
        </div>
        <Link to="/profile">Terug naar mijn profiel</Link>
      </section>
    </>
  );
}
export function McpAccess() {
  const { profile } = useAuth();
  return profile?.role === "admin" ? <AccessSettings /> : null;
}
function AccessSettings() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const state = useLoad(async () => {
    const r = await supabase.rpc("mcp_account", { act: "status" });
    if (r.error) throw r.error;
    return r.data as { expires: string | null };
  }, []);
  async function revoke() {
    if (!window.confirm("De leestoegang van ChatGPT direct intrekken?")) return;
    setBusy(true);
    try {
      const r = await supabase.rpc("mcp_account", { act: "revoke" });
      if (r.error) throw r.error;
      setError("");
      state.reload();
    } catch {
      setError("Intrekken mislukt. Probeer het opnieuw.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel form-panel">
      <h2>ChatGPT · MCP</h2>
      <p>
        Alleen leestoegang tot de agenda, werkorders en garagevoorraad. Start de
        koppeling in ChatGPT met OAuth.
      </p>
      <code style={{ overflowWrap: "anywhere" }}>
        https://hrs.lunarcustoms.com/mcp
      </code>
      <Notice error>{error || state.error}</Notice>
      {state.data &&
        (state.data.expires ? (
          <>
            <p>
              Toegang verleend tot{" "}
              {new Date(state.data.expires).toLocaleString("nl-NL", {
                timeZone: "Europe/Amsterdam",
              })}
              .
            </p>
            <button
              className="danger"
              disabled={busy}
              onClick={() => void revoke()}
            >
              Toegang intrekken
            </button>
          </>
        ) : (
          <p>Geen leestoegang verleend.</p>
        ))}
    </section>
  );
}
