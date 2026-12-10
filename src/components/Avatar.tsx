import { useEffect, useState } from "react";
import { supabase } from "../data/client";

export function Avatar({ name, path, large = false }: { name: string; path: string | null; large?: boolean }) {
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    let disposed = false, url: string | undefined;
    if (path) void supabase.storage.from("profile-photos").download(path).then(({ data, error }) => {
      if (disposed || error || !data) return;
      url = URL.createObjectURL(data); setPhoto({ path, url });
    }).catch(() => undefined);
    return () => { disposed = true; if (url) URL.revokeObjectURL(url); };
  }, [path]);
  return <div className={`avatar ${large ? "avatar-large" : ""}`}>
    {photo?.path === path && photo ? <img src={photo.url} alt={`Profielfoto van ${name}`} /> : name.slice(0, 1).toUpperCase()}
  </div>;
}
