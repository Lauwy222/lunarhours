import { updateMessage, type PlatformMail } from "./mail.ts";

type Call = (
  action: string,
  params?: Record<string, string>,
) => Promise<unknown>;
type Send = (mail: ReturnType<typeof updateMessage>) => Promise<boolean>;

// Never publish from a branch preview, API request body, or failed deployment.
export async function deliverUpdates(call: Call, send: Send | null) {
  const release = (await call("pending")) as {
    version: string;
    published: boolean;
  };
  if (!release.published) {
    const response = await fetch(
      "https://hrs.lunarcustoms.com/platform-versions.json",
      {
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/json")
    )
      return { sent: 0 };
    const live: unknown = await response.json();
    if (!Array.isArray(live) || !live.includes(release.version))
      return { sent: 0 };
    if ((await call("publish", { version: release.version })) !== true)
      throw new Error("Release not confirmed");
  }
  let sent = 0;
  if (!send) return { sent };
  const end = Date.now() + 45000;
  for (let n = 0; n < 20 && Date.now() < end; n++) {
    const row = (await call("claim")) as PlatformMail | null;
    if (!row) break;
    let state = "uncertain";
    try {
      if (await send(updateMessage(row))) state = "sent";
    } catch (error) {
      // A temporary SMTP rejection or pre-submission connection error is safe to retry.
      // An ambiguous timeout after sending must not trigger a duplicate message.
      const e = error as { responseCode?: number; code?: string };
      const status = e?.responseCode ?? 0;
      if (
        (status >= 400 && status < 500) ||
        e?.code === "EDNS" ||
        e?.code === "ECONNECTION"
      )
        state = "retry";
    }
    if ((await call("finish", { id: row.id, state })) !== true)
      throw new Error("Delivery status not recorded");
    if (state === "sent") sent++;
    if (state === "retry") break;
  }
  return { sent };
}
