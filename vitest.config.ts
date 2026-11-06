import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Everything under test is framework-free and DOM-free by design: the core
// model, the gesture layer, and a renderer that draws through a narrow
// interface the tests can record. So there is no browser environment here.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
