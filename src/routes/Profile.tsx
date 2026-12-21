import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { friendlyError, supabase } from "../data/client";
import { Avatar } from "../components/Avatar";
import { Notice, PageTitle } from "../components/ui";
import { PasskeySettings } from "../auth/PasskeySettings";
import { AccountSettings } from "../auth/AccountSettings";
import { McpAccess } from "./Connect";

export function ProfilePage() {
  return <>
    <ProfileSettings />
    <AccountSettings />
    <PasskeySettings />
    <McpAccess />
  </>;
}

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
      if (error) throw error;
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
  </>;
}
