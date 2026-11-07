import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

// Two suites, split by what they need to run.
//
// `unit` is the original suite: the core model, the gesture layer and a
// renderer that draws through a narrow interface the tests can record. None
// of it touches the DOM, so it runs in plain node and stays fast.
//
// `components` mounts React against jsdom. It is slower, so it is kept
// apart rather than forcing a browser environment on everything.
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.dom.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "components",
          environment: "jsdom",
          include: ["src/**/*.dom.test.ts", "src/**/*.dom.test.tsx"],
          setupFiles: ["./src/test/setup.ts"],
          // Each file gets a fresh module registry, so the module-level
          // editor store cannot leak a document between files.
          isolate: true,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.*", "src/test/**", "src/main.tsx", "src/data/**"],
    },
  },
});
