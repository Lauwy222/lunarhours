import { afterEach, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const versions: string[] = JSON.parse(
  readFileSync("public/platform-versions.json", "utf8"),
);
import { deliverUpdates } from "../supabase/functions/booking-services/updates";
import { updateMessage } from "../supabase/functions/booking-services/mail";
afterEach(() => vi.unstubAllGlobals());
const row = {
  id: "test",
  email: "test@example.test",
  version: versions.at(-1)!,
  title: "Nieuwe taken",
  changes: ["Agendapunt <afgerond>"],
};
it("has a private release note for the live marker and appends a version for each PR", () => {
  const dir = "supabase/migrations";
  expect(new Set(versions).size).toBe(versions.length);
  const sql = readdirSync(dir)
    .filter((p) => p.endsWith(".sql"))
    .map((p) => readFileSync(dir + "/" + p, "utf8"))
    .join("\n");
  for (const v of versions) {
    expect(v).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
    expect(sql).toContain("('" + v + "',");
  }
  if (
    process.env.GITHUB_EVENT_NAME !== "pull_request" ||
    !process.env.GITHUB_EVENT_PATH
  )
    return;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const base = event.pull_request.base.sha;
  // The PR number resolves to the merged change even before its final SHA exists.
  const version = versions.at(-1)!;
  const entry = sql.split("('" + version + "',")[1];
  expect(entry?.trimStart().split(",")[0].trim()).toBe(String(event.number));
  expect(base).toMatch(/^[a-f0-9]{40}$/);
  execFileSync("git", [
    "fetch",
    "--quiet",
    "--depth=1",
    "--no-tags",
    "origin",
    base,
  ]);
  const path = "public/platform-versions.json";
  if (
    !execFileSync("git", ["ls-tree", "--name-only", base, path], {
      encoding: "utf8",
    }).trim()
  )
    return;
  const prev = JSON.parse(
    execFileSync("git", ["show", base + ":" + path], { encoding: "utf8" }),
  );
  expect(versions.slice(0, -1)).toEqual(prev);
}, 30000);
it("sends a single branded mail only when the production version matches", async () => {
  const calls: string[] = [];
  let pending = true;
  const run = async (act: string) => {
    calls.push(act);
    if (act === "pending") return { version: row.version, published: false };
    if (act === "claim") {
      if (!pending) return null;
      pending = false;
      return row;
    }
    return true;
  };
  const send = vi.fn(async () => true);
  vi.stubGlobal("fetch", async () => Response.json([]));
  await deliverUpdates(run, send);
  expect(calls).toEqual(["pending"]);
  vi.stubGlobal("fetch", async () => Response.json(versions));
  expect(await deliverUpdates(run, send)).toEqual({ sent: 1 });
  expect(send).toHaveBeenCalledOnce();
  const mail = updateMessage(row);
  expect(mail.html).toContain("&lt;afgerond&gt;");
  expect(mail.text).toContain("https://hrs.lunarcustoms.com/updates");
  expect(mail.to.address).toBe(row.email);
});
it("never retries an uncertain mail submission", async () => {
  let claimed = false;
  const run = vi.fn(async (act: string) => {
    if (act === "pending") return { published: true };
    if (act === "claim") {
      if (claimed) return null;
      claimed = true;
      return row;
    }
    return true;
  });
  await deliverUpdates(run, async () => {
    throw new Error("timeout");
  });
  expect(run).toHaveBeenCalledWith("finish", {
    id: row.id,
    state: "uncertain",
  });
});
