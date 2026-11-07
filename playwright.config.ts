import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against the packaged desktop app.
 *
 * Strictly serial: the app takes a single-instance lock, so a second
 * Electron process would quit on launch rather than open a window.
 */
export default defineConfig({
  testDir: "./e2e",
  globalTeardown: "./e2e/teardown.ts",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Launching Electron and loading the catalogue takes a moment.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: { trace: process.env.CI ? "retain-on-failure" : "off" },
});
