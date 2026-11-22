import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("../src", import.meta.url)) };

// The performance suite: not part of `npm test`. Run with `npm run perf`.
export default defineConfig({
  resolve: { alias },
  test: {
    include: ["perf/**/*.perf.ts"],
    environment: "node",
    pool: "forks",
    execArgv: ["--expose-gc", "--max-old-space-size=12288"],
    testTimeout: 30 * 60_000,
    fileParallelism: false,
  },
});
