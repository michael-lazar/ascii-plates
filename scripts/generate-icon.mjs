/**
 * Renders the application icon and the .plate document icon at every size
 * macOS, Windows and Linux ask for, then assembles build/icon.icns,
 * icon.ico and icon.png, and build/plate.icns and plate.ico. Also renders
 * the small copy of the app icon the window shows itself, into
 * src/ui/assets, and the web build's favicons into public/: the same
 * picture filling its square.
 *
 * Run with: npm run generate:icon
 *
 * Needs a Mac with a local Chrome, because the icons are drawn on a canvas
 * per size rather than scaled from one master, and the .icns files come
 * from iconutil. It also needs the network, for the fish's font, which
 * is JetBrains Mono. The outputs are committed, so packaging never needs
 * this.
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

/** The copy About shows, at 1x and 2x, as [file, pixels]. */
const IN_APP = [
  ["app-icon-large.png", 48],
  ["app-icon-large@2x.png", 96],
];

/** The web build's favicons, as [file, pixels, rounded]. iOS rounds the home-screen icon itself. */
const FAVICONS = [
  ["favicon-16x16.png", 16, true],
  ["favicon-32x32.png", 32, true],
  ["apple-touch-icon.png", 180, false],
];

/** The sizes a Windows .ico carries. */
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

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

/**
 * Assemble a Windows .ico from PNG frames.
 *
 * Vista and later accept PNG-compressed entries, so each frame goes in
 * whole: a directory of fixed-size records followed by the image data.
 */
function buildIco(frames) {
  const HEADER = 6;
  const ENTRY = 16;
  const header = Buffer.alloc(HEADER);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // 1 = icon
  header.writeUInt16LE(frames.length, 4);

  const directory = Buffer.alloc(ENTRY * frames.length);
  let offset = HEADER + ENTRY * frames.length;

  frames.forEach((frame, index) => {
    const at = index * ENTRY;
    // 256 is recorded as 0, since the field is a single byte.
    directory.writeUInt8(frame.size >= 256 ? 0 : frame.size, at);
    directory.writeUInt8(frame.size >= 256 ? 0 : frame.size, at + 1);
    directory.writeUInt8(0, at + 2); // palette size, 0 for truecolour
    directory.writeUInt8(0, at + 3); // reserved
    directory.writeUInt16LE(1, at + 4); // colour planes
    directory.writeUInt16LE(32, at + 6); // bits per pixel
    directory.writeUInt32LE(frame.data.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += frame.data.length;
  });

  return Buffer.concat([header, directory, ...frames.map((f) => f.data)]);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const buildDir = `${root}build`;
const assetsDir = `${root}src/ui/assets`;
const publicDir = `${root}public`;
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

    /** Run one of the page's drawing functions; it returns a PNG data URL. */
    const call = async (expression) => {
      const n = ++id;
      const reply = new Promise((resolve) => pending.set(n, resolve));
      ws.send(
        JSON.stringify({
          id: n,
          method: "Runtime.evaluate",
          params: {
            // The page may still be loading its font stylesheet, which holds
            // up the script that defines renderIcon.
            expression: `(async () => {
              while (!window.renderIcon) await new Promise((r) => setTimeout(r, 50));
              return ${expression};
            })()`,
            awaitPromise: true,
            returnByValue: true,
          },
        }),
      );
      const msg = await reply;
      if (msg.result?.exceptionDetails) {
        throw new Error(msg.result.exceptionDetails.exception?.description ?? "Render failed");
      }
      const url = msg.result?.result?.value;
      if (typeof url !== "string") throw new Error(`Render failed: ${expression}`);
      return Buffer.from(url.split(",")[1], "base64");
    };
    const app = (px) => call(`window.renderIcon(${px})`);
    const doc = (px) => call(`window.renderDocumentIcon(${px})`);

    /** An .iconset folder and an .ico for one icon, named `name`. */
    const iconFiles = async (name, render) => {
      const iconset = `${buildDir}/${name}.iconset`;
      rmSync(iconset, { recursive: true, force: true });
      mkdirSync(iconset, { recursive: true });
      for (const [suffix, px] of ICONSET) {
        writeFileSync(`${iconset}/icon_${suffix}.png`, await render(px));
      }
      const frames = [];
      for (const size of ICO_SIZES) frames.push({ size, data: await render(size) });
      writeFileSync(`${buildDir}/${name}.ico`, buildIco(frames));
      iconsets.push(name);
    };
    const iconsets = [];

    await iconFiles("icon", app);
    await iconFiles("plate", doc);
    // The square master, which electron-builder derives Linux icons from.
    writeFileSync(`${buildDir}/icon.png`, await app(1024));
    for (const [file, px] of IN_APP) writeFileSync(`${assetsDir}/${file}`, await app(px));

    mkdirSync(publicDir, { recursive: true });
    for (const [file, px, rounded] of FAVICONS) {
      writeFileSync(`${publicDir}/${file}`, await call(`window.renderFavicon(${px}, ${rounded})`));
    }
    ws.close();

    for (const name of iconsets) {
      const iconset = `${buildDir}/${name}.iconset`;
      execFileSync("iconutil", ["-c", "icns", iconset, "-o", `${buildDir}/${name}.icns`]);
      rmSync(iconset, { recursive: true, force: true });
    }
  } finally {
    // Wait for Chrome to let go of the profile before removing it.
    const exited = new Promise((resolve) => browser.once("exit", resolve));
    browser.kill();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  console.log(
    `Wrote ${buildDir}/icon.icns, icon.ico, icon.png, plate.icns and plate.ico, the in-app copy, and the favicons`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
