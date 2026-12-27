import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const apiPort = process.env.CU_PORT ?? "4270";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: { postcss: { plugins: [] } },
  server: { host: "127.0.0.1", port: 5270, proxy: { "/api": `http://127.0.0.1:${apiPort}` } },
  build: { outDir: "dist", chunkSizeWarningLimit: 1400 },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 180_000 },
});
