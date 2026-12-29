import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { version } from "./package.json";
import { licenses } from "./scripts/vite-licenses";

/**
 * When and from what commit this build was made. About shows it under the
 * version, and version.json carries it for checking a deploy with curl.
 */
const built = new Date().toISOString();
const commit = execSync("git rev-parse --short HEAD").toString().trim();

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    licenses(),
    {
      name: "version-json",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: `${JSON.stringify({ version, built, commit }, null, 2)}\n`,
        });
      },
    },
  ],
  define: {
    __BUILD_TIME__: JSON.stringify(built),
    __BUILD_COMMIT__: JSON.stringify(commit),
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    outDir: "dist",
    target: "es2022",
    sourcemap: true,
  },
});
