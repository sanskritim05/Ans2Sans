import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Load server secrets (e.g. GROQ_API_KEY) from .env into process.env for the dev server.
// Vite itself only exposes VITE_* variables to browser code.
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file: AI features stay off, everything else works.
}

// Serve the OCR worker, WebAssembly and language model locally on demand.
mkdirSync("public/ocr", { recursive: true });
for (const asset of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  copyFileSync("node_modules/" + asset, "public/ocr/" + basename(asset));
}

export default defineConfig({
  server: { port: 3000 },
  // Read this public trust root in Node. Keep Vite's file deny list intact.
  define: {
    __SUPABASE_ROOT_CA__: JSON.stringify(
      readFileSync(new URL("./supabase/prod-ca-2021.crt", import.meta.url), "utf8"),
    ),
  },
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-start"] },
  plugins: [
    tsConfigPaths(),
    // Route TanStack Start's server entry through src/server.ts (SSR error wrapper).
    tanstackStart({ server: { entry: "server" } }),
    // Node server output (.output/server/index.mjs). Set NITRO_PRESET to target another host.
    nitro(),
    viteReact(),
    tailwindcss(),
  ],
});
