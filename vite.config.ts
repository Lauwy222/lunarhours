import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import process from "node:process";
import { readFileSync } from "node:fs";
import { validPublicConfiguration } from "./src/lib/configuration.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const url = env.VITE_SUPABASE_URL,
    key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if ((url || key) && !validPublicConfiguration(url, key))
    throw new Error(
      "Gebruik een geldige Supabase-URL en uitsluitend een publishable key (lokaal eventueel anon).",
    );
  return {
    plugins: [
      react(),
      {
        name: "cloudflare-headers",
        generateBundle() {
          const template = readFileSync(
            new URL("./config/_headers.template", import.meta.url),
            "utf8",
          );
          const source = url ? ` ${new URL(url).origin}` : "";
          this.emitFile({
            type: "asset",
            fileName: "_headers",
            source: template.replace("{{SUPABASE_SOURCE}}", source),
          });
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{ name: "supabase", test: /[\\/]node_modules[\\/]@supabase[\\/]/ }],
          },
        },
      },
    },
    test: { include: ["tests/**/*.test.ts"] },
  };
});
