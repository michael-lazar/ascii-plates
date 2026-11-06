/**
 * Renders the application icon at every size macOS, Windows and Linux ask
 * for, then assembles build/icon.icns.
 *
 * Run with: npm run generate:icon
 *
 * Needs a local Chrome, because the icon is drawn on a canvas and drawn
 * per size rather than scaled from one master. The outputs are committed,
 * so packaging never needs this.
 */

import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CHROME_CANDIDATES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

/** The sizes an .iconset needs, as [file suffix, pixels]. */
const ICONSET = [
  ["16x16", 16],
  ["16x16@2x", 32],
  ["32x32", 32],
  ["32x32@2x", 64],
  ["128x128", 128],
  ["128x128@2x", 256],
  ["256x256", 256],
  ["256x256@2x", 512],
  ["512x512", 512],
  ["512x512@2x", 1024],
];

const root = fileURLToPath(new URL("..", import.meta.url));
const buildDir = `${root}build`;
const iconset = `${buildDir}/icon.iconset`;
const page = `file://${root}scripts/icon.html`;
const port = 9444;

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      execFileSync("test", ["-x", candidate]);
      return candidate;
    } catch {
      // Try the next one.
    }
  }
  throw new Error(`No Chrome found. Looked in:\n  ${CHROME_CANDIDATES.join("\n  ")}`);
}

async function connect() {
  const deadline = Date.now() + 20_000;
  for (;;) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const target = targets.find((t) => t.type === "page" && t.url.startsWith("file://"));
      if (target) return target.webSocketDebuggerUrl;
    } catch {
      // Chrome is still starting.
    }
    if (Date.now() > deadline) throw new Error("Chrome did not expose a debugging port");
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function main() {
  const chrome = findChrome();
  const profile = `${buildDir}/.icon-profile`;
  mkdirSync(buildDir, { recursive: true });

  const browser = spawn(chrome, [
    "--headless",
    "--disable-gpu",
    "--no-sandbox",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    page,
  ]);

  try {
    const ws = new WebSocket(await connect());
    await new Promise((resolve) => ws.addEventListener("open", resolve));

    let id = 0;
    const pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      const resolve = pending.get(msg.id);
      if (resolve) {
        pending.delete(msg.id);
        resolve(msg);
      }
    });

    const render = async (px) => {
      const n = ++id;
      const reply = new Promise((resolve) => pending.set(n, resolve));
      ws.send(
        JSON.stringify({
          id: n,
          method: "Runtime.evaluate",
          params: { expression: `window.renderIcon(${px})`, returnByValue: true },
        }),
      );
      const msg = await reply;
      const url = msg.result?.result?.value;
      if (typeof url !== "string") throw new Error(`Render failed at ${px}px`);
      return Buffer.from(url.split(",")[1], "base64");
    };

    rmSync(iconset, { recursive: true, force: true });
    mkdirSync(iconset, { recursive: true });

    for (const [suffix, px] of ICONSET) {
      writeFileSync(`${iconset}/icon_${suffix}.png`, await render(px));
    }
    // The square master, which electron-builder derives Windows and Linux from.
    writeFileSync(`${buildDir}/icon.png`, await render(1024));
    ws.close();
  } finally {
    // Wait for Chrome to let go of the profile before removing it.
    const exited = new Promise((resolve) => browser.once("exit", resolve));
    browser.kill();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  execFileSync("iconutil", ["-c", "icns", iconset, "-o", `${buildDir}/icon.icns`]);
  rmSync(iconset, { recursive: true, force: true });
  console.log(`Wrote ${buildDir}/icon.icns and icon.png`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
