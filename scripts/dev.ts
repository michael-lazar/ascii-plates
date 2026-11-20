/**
 * The desktop app, live: `npm run electron:dev`.
 *
 * The renderer is served by Vite, so an edit under src/ reaches the open
 * window as it is saved, hot-swapped where React can and reloaded where it
 * cannot. The main and preload processes cannot be swapped under a running
 * app, so an edit under electron/ rebuilds them and starts the app again.
 * Quitting the app ends the lot.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { build, createServer, type Rollup } from "vite";

const electronPath = createRequire(import.meta.url)("electron") as string;

const server = await createServer({ configFile: "vite.config.ts" });
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error("The dev server did not say where it is listening.");

let app: ChildProcess | null = null;
/** Set while the app is being stopped to start it again, so its exit is not a quit. */
let restarting = false;

function start(): void {
  app = spawn(electronPath, ["."], {
    stdio: "inherit",
    env: { ...process.env, VITE_DEV_SERVER_URL: url },
  });
  app.on("exit", () => {
    if (restarting) {
      restarting = false;
      start();
      return;
    }
    void shutdown();
  });
}

let watcher: Rollup.RollupWatcher | null = null;

async function shutdown(): Promise<void> {
  await watcher?.close();
  await server.close();
  process.exit(0);
}

watcher = (await build({
  configFile: "vite.electron.config.ts",
  logLevel: "warn",
  build: { watch: {} },
})) as Rollup.RollupWatcher;

watcher.on("event", (event) => {
  if (event.code === "ERROR") console.error(event.error);
  if (event.code !== "END") return;
  if (!app) {
    start();
    return;
  }
  console.log("electron/ changed: restarting the app");
  restarting = true;
  app.kill();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    restarting = false;
    app?.kill();
    void shutdown();
  });
}
