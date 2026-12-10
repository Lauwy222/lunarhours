import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { friendlyError, supabase } from "../data/client";
import { Avatar } from "../components/Avatar";
import { Notice, PageTitle } from "../components/ui";

async function preparePhoto(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error("Kies een JPG-, PNG- of WebP-foto van maximaal 10 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 40000000) throw new Error("Deze foto is te groot. Kies een kleinere foto.");
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Foto verwerken is niet gelukt.");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 512, 512);
    const size = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width-size)/2, (bitmap.height-size)/2, size, size, 0, 0, 512, 512);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Foto verwerken is niet gelukt.")), "image/jpeg", 0.85));
  } finally { bitmap.close(); }
}
function AccountSettings({ email }: { email: string }) {
  const [newEmail, setNewEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function requestChange(action: "email" | "password") {
    setBusy(true);
    setFeedback("");
    setError("");
    try {
      if (action === "email") {
        const requestedEmail = newEmail.trim();
        const { data, error } = await supabase.auth.updateUser({ email: requestedEmail }, {
          emailRedirectTo: window.location.origin,
        });
        if (error) throw error;
        setNewEmail("");
        setFeedback(data.user?.email?.toLowerCase() === requestedEmail.toLowerCase()
          ? "Je e-mailadres is bijgewerkt."
          : "Controleer je oude en nieuwe mailbox voor de bevestiging van je e-mailadres.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (error) throw error;
        setFeedback("Controleer je mailbox voor de link om je wachtwoord te wijzigen.");
      }
    } catch (failure) {
      setError(failure instanceof Error && "status" in failure && failure.status === 429
        ? "De verzendlimiet is bereikt. Probeer het later opnieuw."
        : "Aanvraag niet bevestigd. Controleer je mailbox voordat je opnieuw probeert.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel form-panel">
    <h2>Inloggegevens</h2>
    <p>Huidig e-mailadres: {email}</p>
    <form onSubmit={(event) => {
      event.preventDefault();
      void requestChange("email");
    }}>
      <label>Nieuw e-mailadres
        <input type="email" autoComplete="email" required maxLength={254} value={newEmail}
          disabled={busy} onChange={(event) => setNewEmail(event.target.value)} />
      </label>
      <button disabled={busy || !newEmail.trim() || newEmail.trim().toLowerCase() === email.toLowerCase()}>
        E-mailadres wijzigen
      </button>
    </form>
    <button type="button" disabled={busy} onClick={() => void requestChange("password")}>
      Wachtwoord wijzigen via e-mail
    </button>
    <Notice>{feedback}</Notice>
    <Notice error>{error}</Notice>
  </section>;
}

export function ProfileSettings() {
  const { profile, session, refresh } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? ""), [photo, setPhoto] = useState<Blob | null>(null),
    [preview, setPreview] = useState(""), [remove, setRemove] = useState(false),
    [busy, setBusy] = useState(false), [error, setError] = useState(""), [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  async function choose(file?: File) {
    if (!file) return;
    setBusy(true); setError(""); setFeedback("");
    try { setPhoto(await preparePhoto(file)); setRemove(false); }
    catch (e) { setError((e as Error).message || "Deze foto kan niet worden geopend."); }
    finally { setBusy(false); }
  }
  async function save(e: FormEvent) {
    e.preventDefault(); if (!profile || !name.trim()) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      let path = remove ? null : profile.avatar_path;
      if (photo) {
        path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("profile-photos").upload(path, photo, { contentType: "image/jpeg", upsert: false, cacheControl: "0" });
        if (error) throw error;
      }
      const { error } = await supabase.rpc("update_my_profile", { p_name: name.trim(), p_avatar: path ?? null! });
      if (error) {
        // A SQLSTATE confirms the transaction rolled back. A lost response can
        // also follow a commit, in which case the profile still needs the file.
        if (photo && path && /^[0-9A-Z]{5}$/.test(error.code)) {
          const cleanup = await supabase.storage.from("profile-photos").remove([path]);
          if (cleanup.error) {
            setError(friendlyError(error) + " De nieuwe foto kon niet worden opgeruimd.");
            return;
          }
        }
        throw error;
      }
      await refresh(); setPhoto(null); setRemove(false);
      setFeedback("Je profiel is bijgewerkt.");
      if (profile.avatar_path && profile.avatar_path !== path) {
        const cleanup = await supabase.storage.from("profile-photos").remove([profile.avatar_path]);
        if (cleanup.error) setFeedback("Je profiel is bijgewerkt. De vorige foto kon nog niet worden opgeruimd.");
      }
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  }
  return <>
    <PageTitle title="Mijn profiel" description="Pas je naam en profielfoto aan." />
    <Notice>{feedback}</Notice><Notice error>{error}</Notice>
    <form className="panel form-panel" onSubmit={save}>
      <div className="profile-photo-preview">
        {photo && preview ? <img className="avatar-large" src={preview} alt="Voorbeeld van je nieuwe profielfoto" /> : <Avatar large name={name} path={remove ? null : profile?.avatar_path ?? null} />}
        <div><label>Profielfoto<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <p className="fine">JPG, PNG of WebP, maximaal 10 MB. Je foto wordt vierkant uitgesneden en verkleind.</p>
        <button type="button" disabled={busy} onClick={() => { setPhoto(null); setRemove(true); }}>Foto verwijderen</button></div>
      </div>
      <label>Naam<input autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} disabled={busy} /></label>
      <p className="muted">{session?.user.email} · {profile?.role === "admin" ? "Administrator" : "Teamlid"}</p>
      <button className="primary" disabled={busy || !name.trim()}>{busy ? "Bezig…" : "Profiel opslaan"}</button>
    </form>
    {session?.user.email && <AccountSettings email={session.user.email} />}
  </>;
}
