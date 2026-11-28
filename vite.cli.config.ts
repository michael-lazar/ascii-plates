import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/**
 * Builds the `plates` command to one CommonJS file in dist-cli/.
 *
 * Kept apart from the Electron build: the command carries the document
 * model and the store, to answer for a file with the app closed, and
 * built beside the main process the two would share chunks that the
 * main process has no other reason to load.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // The favicons are the web build's.
  publicDir: false,
  build: {
    outDir: "dist-cli",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    sourcemap: true,
    lib: {
      entry: { plates: "cli/plates.ts" },
      formats: ["cjs"],
      fileName: (_format, name) => `${name}.cjs`,
    },
    rollupOptions: {
      external: [/^node:/],
      // One file: the character catalogue is asked for with a dynamic
      // import, which would otherwise be a second one beside it.
      output: { inlineDynamicImports: true },
    },
  },
});
