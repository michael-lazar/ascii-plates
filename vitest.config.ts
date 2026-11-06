import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// UI tests opt into jsdom with a `// @vitest-environment jsdom` docblock.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
