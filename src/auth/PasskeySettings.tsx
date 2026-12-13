import { registerHere } from "./devicePasskey";
import { useState } from "react";
import { supabase } from "../data/client";
import { Notice, useLoad } from "../components/ui";
import { passkeyError, supportsPasskeys } from "./passkeys";

const date = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Amsterdam",
});

async function listPasskeys() {
  const { data, error } = await supabase.auth.passkey.list();
  if (error || !Array.isArray(data))
    throw error ?? new Error("Invalid passkey list");
  return data;
}

export function PasskeySettings() {
  const { data: keys, loading, error, reload } = useLoad(listPasskeys, []);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [name, setName] = useState("");
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");

  async function change(
    action: "add" | "rename" | "delete",
    id = "",
    other = false,
  ) {
    if (busy || loading || (action === "rename" && !name.trim())) return;
    setBusy(true);
    setFeedback("");
    setFailure("");
    try {
      const { error } =
        action === "add"
          ? other
            ? await supabase.auth.registerPasskey()
            : await registerHere(supabase.auth.passkey)
          : action === "rename"
            ? await supabase.auth.passkey.update({
                passkeyId: id,
                friendlyName: name.trim(),
              })
            : await supabase.auth.passkey.delete({ passkeyId: id });
      if (error) throw error;
      setFeedback(
        action === "add"
          ? "Passkey toegevoegd. Je kunt er nu mee inloggen."
          : action === "rename"
            ? "Naam van de passkey bijgewerkt."
            : "Passkey losgekoppeld. Je kunt hem ook uit je wachtwoordmanager verwijderen.",
      );
      setEditing("");
      reload();
    } catch (e) {
      setFailure(
        passkeyError(
          e,
          "De wijziging is niet bevestigd. Controleer je passkeys en probeer het opnieuw.",
        ),
      );
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel form-panel" aria-labelledby="passkeys-title">
      <h2 id="passkeys-title">Passkeys</h2>
      <p>
        Log in met je gezicht, vingerafdruk, pincode of beveiligingssleutel.
      </p>
      <p className="fine">
        Je wachtwoord blijft werken. Voor beheerders blijft tweestapsverificatie
        gelden.
      </p>
      <Notice>{feedback}</Notice>
      <Notice error>{failure}</Notice>
      {loading && <p role="status">Passkeys laden…</p>}
      {error && (
        <>
          <Notice error>Je passkeys konden niet worden geladen.</Notice>
          <button type="button" onClick={reload}>
            Opnieuw laden
          </button>
        </>
      )}
      {keys?.map((key) => {
        const label =
          key.friendly_name ||
          `Passkey van ${date.format(new Date(key.created_at))}`;
        if (editing === key.id)
          return (
            <form
              key={key.id}
              className="passkey-row"
              onSubmit={(event) => {
                event.preventDefault();
                void change("rename", key.id);
              }}
            >
              <label>
                Naam van de passkey
                <input
                  required
                  autoFocus
                  maxLength={60}
                  value={name}
                  disabled={busy}
                  placeholder="Bijvoorbeeld iPhone"
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <button disabled={busy || !name.trim()}>Opslaan</button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing("")}
              >
                Annuleren
              </button>
            </form>
          );
        return (
          <div className="passkey-row" key={key.id}>
            <div>
              <strong>{label}</strong>
              <small>
                {key.last_used_at
                  ? `Laatst gebruikt op ${date.format(new Date(key.last_used_at))}`
                  : "Nog niet gebruikt"}
              </small>
            </div>
            <button
              type="button"
              disabled={busy}
              aria-label={`Naam wijzigen van ${label}`}
              onClick={() => {
                setEditing(key.id);
                setName(key.friendly_name ?? "");
              }}
            >
              Naam wijzigen
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              aria-label={`${label} verwijderen`}
              onClick={() => {
                if (
                  window.confirm(
                    `‘${label}’ verwijderen? Je kunt hiermee dan niet meer inloggen. Controleer eerst of je je wachtwoord weet.`,
                  )
                )
                  void change("delete", key.id);
              }}
            >
              Verwijderen
            </button>
          </div>
        );
      })}
      {!supportsPasskeys() ? (
        <p>
          Open het portaal in een browser die passkeys ondersteunt om er een toe
          te voegen.
        </p>
      ) : (
        keys && (
          <>
            <button
              className="primary"
              type="button"
              disabled={busy || loading || !!editing}
              onClick={() => void change("add")}
            >
              Passkey op dit apparaat toevoegen
            </button>
            <small>
              Op iPhone kun je de passkey opslaan in Wachtwoorden. Bevestig met
              Face ID, Touch ID of je toegangscode.
            </small>
            <button
              type="button"
              disabled={busy || loading || !!editing}
              onClick={() => void change("add", "", true)}
            >
              Ander apparaat of beveiligingssleutel
            </button>
          </>
        )
      )}
    </section>
  );
}
