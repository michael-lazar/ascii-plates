/**
 * Screenshots of the desktop app, for picking the ones the README uses.
 *
 *   npm run build:all && node scripts/screenshots.ts [out-dir]
 *
 * Whole windows are taken by macOS itself (`screencapture -l`), which
 * gives them the system's rounded corners and shadow. The app's own
 * windows and panels are cut out of the page and given the same frame
 * here. The canvas is left empty throughout.
 *
 * The app's windows appear on screen while this runs, and the terminal
 * needs the Screen Recording permission for the whole-window shots.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Locator } from "@playwright/test";
import { launchApp, sendMenuCommand } from "../e2e/app.ts";

const OUT = path.resolve(process.argv[2] ?? "screenshots");
rmSync(OUT, { recursive: true, force: true });
for (const dir of ["windows", "dialogs", "panels"])
  mkdirSync(path.join(OUT, dir), { recursive: true });

const SIZES: [number, number][] = [
  [780, 620],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1680, 1050],
];

process.env.ASCII_PLATES_HEADLESS = "0";
const instance = await launchApp();
const { app, window: page } = instance;
const framer = await chromium.launch();
const framePage = await framer.newPage({ deviceScaleFactor: 2 });

const settle = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));
const menu = async (command: string) => {
  await sendMenuCommand(app, command);
  await settle();
};

async function resize(width: number, height: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const [win] = BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id);
      win?.setBounds({ x: 80, y: 60, width: w, height: h });
      win?.focus();
    },
    [width, height],
  );
  await settle(900);
}

/** The whole window, chrome and shadow, as the system draws it. */
async function windowShot(name: string, which: "first" | "last" = "first"): Promise<void> {
  const id = await app.evaluate(({ BrowserWindow }, pick) => {
    const all = BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id);
    return (pick === "first" ? all[0] : all.at(-1))!.getMediaSourceId();
  }, which);
  const target = path.join(OUT, "windows", `${name}.png`);
  execFileSync("screencapture", ["-x", `-l${id.split(":")[1]}`, target]);
  console.log(`windows/${name}.png`);
}

/** Part of the page, framed with rounded corners and a shadow like a macOS window shot. */
async function elementShot(
  dir: string,
  name: string,
  locator: Locator,
  radius = 10,
): Promise<void> {
  await locator.waitFor({ state: "visible" });
  await settle(300);
  const png = await locator.screenshot({ animations: "disabled", scale: "device" });
  const box = (await locator.boundingBox())!;
  const pad = 56;
  await framePage.setViewportSize({
    width: Math.ceil(box.width + pad * 2),
    height: Math.ceil(box.height + pad * 2 + 16),
  });
  await framePage.setContent(`<style>
    html, body { margin: 0; background: transparent; }
    body { padding: ${pad}px ${pad}px ${pad + 16}px; }
    img {
      display: block; width: ${box.width}px; height: ${box.height}px;
      border-radius: ${radius}px;
      box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.3), 0 22px 44px rgba(0, 0, 0, 0.45);
    }
  </style><img src="data:image/png;base64,${png.toString("base64")}">`);
  await framePage.locator("img").evaluate((img: HTMLImageElement) => img.decode());
  const target = path.join(OUT, dir, `${name}.png`);
  await framePage.screenshot({ path: target, omitBackground: true });
  console.log(`${dir}/${name}.png`);
}

const dialog = () => page.locator(".modal, .panel-floating").last();

async function closeDialogs(): Promise<void> {
  for (let i = 0; i < 4 && (await page.locator(".modal, .panel-floating").count()) > 0; i++) {
    await page.keyboard.press("Escape");
    await settle(250);
  }
  const left = page.locator(".modal .panel-dock, .panel-floating .panel-dock");
  while ((await left.count()) > 0) {
    await left.first().click();
    await settle(250);
  }
}

/** Open a window of the app's own, shoot it alone and with the whole window, and close it. */
async function appWindow(
  name: string,
  open: () => Promise<void>,
  { wait = 600, target = dialog, close = closeDialogs } = {},
): Promise<void> {
  await open();
  await settle(wait);
  await elementShot("dialogs", name, target());
  await windowShot(`with-${name}`);
  await close();
}

try {
  // A category with something in it, rather than an empty Recent.
  await page.getByLabel("Category", { exact: true }).selectOption("blocks");
  await settle();

  // The main window at each size.
  for (const [width, height] of SIZES) {
    await resize(width, height);
    await windowShot(`main-${width}x${height}`);
  }

  // With the sidebar folded.
  await resize(1280, 800);
  await menu("toggleSidebar");
  await windowShot("sidebar-collapsed-1280x800");
  await menu("toggleSidebar");

  // The app's own windows.
  await resize(1440, 900);
  await appWindow("theme-editor", () => menu("showThemes"));
  await appWindow("font-browser", () => menu("showFonts"), { wait: 1500 });
  await appWindow("hotkey-editor", () => menu("showHotkeys"));
  await appWindow("fancy-text", () => menu("showTextStyles"));
  await appWindow("character-lookup", async () => {
    await menu("toggleLookup");
    // Until it has indexed every character, it says so in its footer.
    const indexing = page.getByText(/^Indexing characters/);
    await indexing.waitFor({ timeout: 5_000 }).catch(() => {});
    await indexing.waitFor({ state: "detached", timeout: 180_000 });
  });
  await appWindow("preview", () => menu("togglePreview"), {
    target: () => page.locator(".preview-window"),
    close: () => menu("togglePreview"),
  });
  await appWindow("settings", () => menu("settings"));
  await appWindow("about", () => menu("showAbout"));
  await appWindow("canvas-size", () => menu("canvasSize"));
  await appWindow("color-dialog", () =>
    page.getByLabel("Foreground color", { exact: true }).click(),
  );

  // The character picker floated out beside the canvas.
  await page.getByLabel("Float the Characters panel").click();
  await settle();
  await elementShot("panels", "characters-floating", page.locator(".panel-floating").last());
  await windowShot("with-characters-floating");
  await page.getByLabel("Dock the Characters panel").click();
  await settle();

  // The pieces of the main window, alone.
  await resize(1280, 800);
  for (const title of ["Colors", "Characters", "Layers"]) {
    await elementShot(
      "panels",
      title.toLowerCase(),
      page.locator(".panel").filter({ has: page.getByLabel(`Float the ${title} panel`) }),
      6,
    );
  }
  await elementShot("panels", "toolbar", page.locator(".toolbar"), 6);
  await elementShot("panels", "tool-options", page.locator(".tool-options-line"), 6);
  await elementShot("panels", "hotkey-bar", page.locator(".hotkeybar"), 6);
  await elementShot("panels", "status-bar", page.locator(".statusbar"), 6);

  // A few built-in themes. Last, because a theme marks the document unsaved.
  for (const theme of ["vga", "monokai", "c64", "pico8", "mac2"]) {
    await menu(`theme:${theme}`);
    await windowShot(`theme-${theme}-1280x800`);
  }
} finally {
  await framer.close();
  await instance.close();
}
