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
  const requestedWrite = params.get("write") === "1";
  async function decide(decision: string, write = false) {
    setBusy(true);
    try {
      const result = await fetch("/authorize", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session?.access_token,
        },
        body: JSON.stringify({ handle, decision, write }),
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
  if (!profile || !handle)
    return (
      <Notice error>
        Start de koppeling vanuit ChatGPT en log in met je eigen account.
      </Notice>
    );
  return (
    <>
      <PageTitle
        title="ChatGPT koppelen"
        description={`${profile.role === "admin" ? "Administrator" : "Teamlid"} · 30 dagen toegang`}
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
        {requestedWrite && (
          <>
            <h3>Met schrijfrechten</h3>
            <p>
              ChatGPT kan namens jou je beschikbaarheid doorgeven, toegestane
              taken afvinken of heropenen en voorraad bijboeken of verbruiken.
            </p>
            {profile.role === "admin" && (
              <p>
                Als beheerder kun je ook interne shifts plannen, klantafspraken
                afronden of heropenen, werkorders wijzigen, taken aanmaken en
                toewijzen, materialen reserveren en voorraad corrigeren.
              </p>
            )}
          </>
        )}
        <p>
          Accountgegevens, rollen en inloginstellingen kunnen nooit via deze
          koppeling worden aangepast. Titels en taken zijn leesbaar. Aparte
          contact- en prijsvelden blijven afgeschermd.
        </p>
        <p>
          Dit vervangt je vorige koppeling. Je kunt toegang altijd intrekken via
          Mijn profiel.
        </p>
        <Notice error>{error}</Notice>
        <div className="crm-actions">
          {requestedWrite && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => void decide("approve", true)}
            >
              Lezen en schrijven toestaan
            </button>
          )}
          <button
            className={requestedWrite ? undefined : "primary"}
            disabled={busy}
            onClick={() => void decide("approve")}
          >
            Alleen lezen toestaan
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
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const state = useLoad(async () => {
    const r = await supabase.rpc("mcp_account", { act: "status" });
    if (r.error) throw r.error;
    return r.data as { expires: string | null; can_write: boolean };
  }, []);
  async function revoke() {
    if (!window.confirm("De toegang van ChatGPT direct intrekken?")) return;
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
        Koppel in ChatGPT via OAuth. Kies alleen lezen of ook schrijven voor
        agenda, werkorders en garagevoorraad binnen je eigen rechten.
        Accountwijzigingen zijn uitgesloten. Start de koppeling opnieuw om je
        keuze te wijzigen.
      </p>
      <code style={{ overflowWrap: "anywhere" }}>
        https://hrs.lunarcustoms.com/mcp
      </code>
      <Notice error>{error || state.error}</Notice>
      {state.data &&
        (state.data.expires ? (
          <>
            <p>
              {state.data.can_write ? "Lezen en schrijven" : "Alleen lezen"} tot{" "}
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
          <p>Geen toegang verleend.</p>
        ))}
    </section>
  );
}
