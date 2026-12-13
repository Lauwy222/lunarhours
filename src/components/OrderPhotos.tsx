import { useEffect, useState } from "react";
import { supabase } from "../data/client";
import { Notice, useLoad } from "./ui";

const storage = () => supabase.storage.from("order-photos");
async function jpeg(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw new Error("Kies een JPG-, PNG- of WebP-foto van maximaal 15 MB.");
  const source = await createImageBitmap(file);
  try {
    if (source.width * source.height > 50000000)
      throw new Error("Kies een kleinere foto.");
    const canvas = document.createElement("canvas"),
      ratio = Math.min(1, 1920 / Math.max(source.width, source.height));
    canvas.width = Math.max(1, Math.round(source.width * ratio));
    canvas.height = Math.max(1, Math.round(source.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Foto niet te verwerken.");
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Foto niet te verwerken."))),
        "image/jpeg",
        0.86,
      ),
    );
  } finally {
    source.close();
  }
}
function Photo({ path, caption }: { path: string; caption: string }) {
  const [url, setUrl] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      src = "";
    storage()
      .download(path)
      .then(({ error, data }) => {
        if (!active) return;
        if (error || !data) {
          setFailed(true);
          return;
        }
        src = URL.createObjectURL(data);
        setUrl(src);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [path]);
  if (!url) return <small>{failed ? "Foto niet beschikbaar" : "Laden…"}</small>;
  return (
    <a target="_blank" rel="noreferrer" href={url}>
      <img alt={caption} src={url} />
    </a>
  );
}
export function OrderPhotos({
  id,
  admin,
  closed,
}: {
  id: string;
  admin: boolean;
  closed: boolean;
}) {
  const { data, error, loading, reload } = useLoad(async () => {
    const items: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const page = await storage().list(id, {
        limit: 100,
        offset,
        sortBy: { column: "created_at", order: "desc" },
      });
      if (page.error) throw page.error;
      items.push(...page.data.map((p) => p.name));
      if (page.data.length < 100) return items;
    }
  }, [id]);
  const [busy, setBusy] = useState(false),
    [issue, setIssue] = useState("");
  const [limit, more] = useState(8);
  async function upload(file: File, stage: string) {
    setBusy(true);
    setIssue("");
    try {
      const blob = await jpeg(file);
      const r = await storage().upload(
        id + "/" + stage + "-" + crypto.randomUUID() + ".jpg",
        blob,
        { contentType: "image/jpeg", cacheControl: "0", upsert: false },
      );
      if (r.error)
        throw new Error(
          "Foto niet opgeslagen. Controleer je toegang of verbinding.",
        );
      reload();
    } catch (e) {
      setIssue(e instanceof Error ? e.message : "Uploaden mislukt.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(name: string) {
    if (!window.confirm("Deze foto definitief verwijderen?")) return;
    setBusy(true);
    setIssue("");
    try {
      const r = await storage().remove([id + "/" + name]);
      if (r.error || !r.data?.length) setIssue("Verwijderen niet bevestigd.");
      reload();
    } catch {
      setIssue("Verwijderen niet bevestigd.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel crm-block">
      <h2>Voor- en nafoto's</h2>
      <p className="fine">
        Zichtbaar voor beheerders, de verantwoordelijke en genodigden van
        gekoppelde afspraken.
      </p>
      <Notice error>{issue || error}</Notice>
      <div className="job-columns">
        {["before", "after"].map((stage) => {
          const names = data?.filter((n) => n.startsWith(stage + "-")) ?? [];
          const title = stage === "before" ? "Voor" : "Na";
          return (
            <div key={stage}>
              <h3>
                {title} ({names.length})
              </h3>
              {!closed && (
                <label className="button job-upload">
                  {busy ? "Bezig…" : "+ Foto toevoegen"}
                  <input
                    aria-label={"Foto " + title.toLowerCase()}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy || loading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void upload(file, stage);
                    }}
                  />
                </label>
              )}
              <div className="job-images">
                {names.slice(0, limit).map((n) => (
                  <div key={n}>
                    <Photo
                      path={id + "/" + n}
                      caption={title + " de werkzaamheden"}
                    />
                    {admin && (
                      <button
                        disabled={busy}
                        className="text-button"
                        onClick={() => void remove(n)}
                      >
                        Verwijderen
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {names.length > limit && (
                <button onClick={() => more(limit + 8)}>
                  Meer foto's laden
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
