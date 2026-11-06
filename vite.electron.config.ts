import { defineConfig } from "vite";

/**
 * Builds the two Electron entry points to CommonJS in dist-electron/.
 * Kept apart from the renderer build, which targets the browser.
 */
export default defineConfig({
  build: {
    outDir: "dist-electron",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    sourcemap: true,
    lib: {
      entry: {
        main: "electron/main.ts",
        preload: "electron/preload.ts",
      },
      formats: ["cjs"],
      fileName: (_format, name) => `${name}.cjs`,
    },
    rollupOptions: {
      external: ["electron", /^node:/],
    },
  },
});
