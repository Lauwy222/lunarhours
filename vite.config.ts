import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import process from "node:process";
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
    plugins: [react()],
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
