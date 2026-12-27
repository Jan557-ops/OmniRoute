import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const web = (f: string) => fileURLToPath(new URL(`./web/${f}`, import.meta.url));
/** Die Spiellogik läuft im Browser. In Tests nutzt sie Node; mit CU_WEB=1 dieselben Browser-Bausteine wie die Seite. */
const browser = !process.env.VITEST || !!process.env.CU_WEB;
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), { name: "ohne-crossorigin", transformIndexHtml: (h) => h.replaceAll(" crossorigin", "") }],
  css: { postcss: { plugins: [] } },
  resolve: { alias: { "pdfkit-browser": fileURLToPath(new URL("./node_modules/pdfkit/js/pdfkit.standalone.js", import.meta.url)), ...(browser ? { "node:sqlite": web("sqlite.ts"), "node:zlib": web("shims.ts"), "node:crypto": web("shims.ts") } : {}) } },
  server: { host: "127.0.0.1", port: 5270 },
  build: { outDir: "dist", chunkSizeWarningLimit: 1600, modulePreload: { polyfill: false } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 180_000, setupFiles: process.env.CU_WEB ? ["tests/web-setup.ts"] : [] },
});
