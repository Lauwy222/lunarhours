import { useState } from "react";
import { teamCopy } from "../../supabase/functions/booking-services/mail";
import { supabase } from "../data/client";
import type { Shift } from "../lib/agenda";
import { MailPreview } from "./MailPreview";
import { Notice } from "./ui";

type Preview = {
  people: { name: string; added: boolean }[];
  signature: string;
  skipped: number;
};
type Result = { sent: number; failed: string[] };

async function request<T>(event: Shift, pending: boolean, signature?: string) {
  const { data, error } = await supabase.functions.invoke<
    T & { problem?: string }
  >("booking-services", {
    body: {
      action: "availability",
      id: event.id,
      revision: event.revision,
      pending,
      signature,
    },
  });
  if (error || !data)
    throw new Error(
      signature
        ? "Verzending niet bevestigd. Controleer de agenda voordat je opnieuw mailt."
        : "Ontvangers ophalen mislukt. Probeer het opnieuw.",
    );
  if (data.problem === "recent")
    throw new Error(
      "Voor deze afspraak is net al een verzoek gestart. Wacht 15 minuten om dubbele mails te voorkomen.",
    );
  if (data.problem === "smtp")
    throw new Error(
      "De mailserver is niet bereikbaar. Controleer de mailverbinding.",
    );
  if (data.problem)
    throw new Error(
      "De afspraak of de lijst met ontvangers is gewijzigd. Vernieuw de agenda.",
    );
  return data;
}

export function TeamRequest({
  event,
  refresh,
}: {
  event: Shift;
  refresh: (message: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const copy = teamCopy(event);
  async function inspect(onlyPending: boolean) {
    if (busy) return;
    setOpen(true);
    setBusy(true);
    setError("");
    setPending(onlyPending);
    setPreview(null);
    try {
      setPreview(await request<Preview>(event, onlyPending));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!preview?.people.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<Result>(event, pending, preview.signature);
      const report =
        result.sent === 1
          ? "1 e-mail aangeboden aan de mailserver."
          : result.sent + " e-mails aangeboden aan de mailserver.";
      refresh(
        report +
          (result.failed.length
            ? " Verzending niet bevestigd voor " +
              result.failed.join(", ") +
              "."
            : ""),
      );
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <button className="team-ask" onClick={() => void inspect(false)}>
        Vraag beschikbaarheid
      </button>
    );
  const added = preview?.people.filter((p) => p.added) ?? [];
  const count = preview?.people.length ?? 0;
  return (
    <section className="team-request" aria-label="Vraag beschikbaarheid">
      <strong>Vraag beschikbaarheid</strong>
      <div>{copy.when}</div>
      <label>
        Ontvangers
        <select
          disabled={busy}
          value={pending ? "pending" : "all"}
          onChange={(e) => void inspect(e.target.value === "pending")}
        >
          <option value="all">Hele team, inclusief jezelf</option>
          <option value="pending">Alleen wie nog niet heeft gereageerd</option>
        </select>
      </label>
      {busy && (
        <span role="status">
          {preview ? "E-mails versturen…" : "Ontvangers ophalen…"}
        </span>
      )}
      <Notice error>{error}</Notice>
      {preview && (
        <>
          <div>
            {count ? (
              <>
                <strong>
                  {count === 1 ? "1 ontvanger" : count + " ontvangers"}
                </strong>{" "}
                · {preview.people.map((p) => p.name).join(", ")}
              </>
            ) : (
              "Geen ontvangers voor deze selectie."
            )}
          </div>
          {!!added.length && (
            <div className="team-new">
              Je geeft ook {added.map((p) => p.name).join(", ")} toegang tot
              deze afspraak
              {event.customer_id ? " en de gekoppelde klantgegevens" : ""}.
            </div>
          )}
          {!!preview.skipped && (
            <small>
              {preview.skipped === 1
                ? "1 account overgeslagen"
                : preview.skipped + " accounts overgeslagen"}{" "}
              zonder bevestigd adres of toegang.
            </small>
          )}
          {count > 0 && (
            <>
              <small>
                Iedereen krijgt een aparte mail. Bestaande reacties blijven
                staan.
              </small>
              <details>
                <summary>Voorbeeld teammail</summary>
                <MailPreview copy={copy} />
              </details>
            </>
          )}
        </>
      )}
      <div className="shift-buttons">
        {count > 0 && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => void send()}
          >
            {count === 1 ? "1 e-mail versturen" : count + " e-mails versturen"}
          </button>
        )}
        <button disabled={busy} onClick={() => setOpen(false)}>
          Annuleren
        </button>
      </div>
    </section>
  );
}
