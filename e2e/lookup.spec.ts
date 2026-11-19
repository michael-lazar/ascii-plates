/**
 * Character Lookup, driven through the real app.
 *
 * The part only the packaged app can show is the index: it is built in a
 * module worker, which has to load from the app's own files, and kept in
 * IndexedDB. A lookup that finds a vertical bar for a vertical stroke is
 * one that both of those worked for.
 *
 * Building the index takes seconds of drawing, so it is built once, for
 * this file: the first launch opens the window and waits for it, then
 * every test starts from a copy of that profile and reads it back. No
 * other spec opens the window, and nothing builds it at launch, so no
 * other spec builds it at all.
 */

import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

let built: string;
let instance: LaunchedApp;

/** Wait until the window's index is all there. */
async function indexReady(page: Page): Promise<void> {
  await expect(page.locator('.lookup-status[data-index="ready"]')).toBeAttached({
    timeout: 120_000,
  });
}

test.beforeAll(async () => {
  test.setTimeout(180_000);
  const first = await launchApp();
  const page = first.window;
  await page.getByRole("button", { name: "Character lookup" }).click();
  // Built, not read back: the footer counts it, ahead of anything else.
  await expect(page.locator(".lookup-status")).toContainText("Indexing characters", {
    timeout: 30_000,
  });
  await indexReady(page);
  // Kept as it is, profile and all, for the copies below.
  await first.crash();
  built = first.tempDir;
});

test.afterAll(() => {
  if (built) rmSync(built, { recursive: true, force: true });
});

test.beforeEach(async () => {
  const copy = mkdtempSync(path.join(tmpdir(), "ascii-plates-e2e-"));
  cpSync(built, copy, { recursive: true });
  instance = await launchApp({}, copy);
  // The window may come back open or not: the build left it open, and
  // whether that was written down before the app was killed is up to
  // Chromium. Every test starts with it closed.
  const lookup = instance.window.getByRole("region", { name: "Character Lookup" });
  if ((await lookup.count()) > 0) await lookup.getByRole("button", { name: "Close" }).click();
});

test.afterEach(async () => {
  await instance?.close();
});

/** The characters in the results, first to last. */
async function results(): Promise<string[]> {
  return instance.window.locator(".lookup-hit").allTextContents();
}

test("opens from the picker and finds characters by shape", async () => {
  const page = instance.window;
  await page.getByRole("button", { name: "Character lookup" }).click();
  const lookup = page.getByRole("region", { name: "Character Lookup" });
  await expect(lookup).toBeVisible();

  const pad = (await lookup.getByLabel("Drawing pad").boundingBox())!;
  await page.mouse.move(pad.x + pad.width / 2, pad.y + 10);
  await page.mouse.down();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 10, { steps: 10 });
  await page.mouse.up();
  await indexReady(page);
  await expect.poll(async () => (await results()).slice(0, 4)).toContain("│");

  await page.keyboard.press("Escape");
  await expect(page.locator(".lookup-hit")).toHaveCount(0);
});

/**
 * Sketches from the benchmark the shape search was tuned against, drawn on
 * the pad as fractions of its one cell, and a character each should find
 * in the first row of results. The up arrow is the one plain chamfer
 * distance got wrong, finding the daggers first.
 */
const SKETCHES: Array<{ name: string; find: string; strokes: Array<Array<[number, number]>> }> = [
  {
    name: "an up arrow",
    find: "↑",
    strokes: [
      [
        [0.5, 0.82],
        [0.5, 0.2],
      ],
      [
        [0.22, 0.42],
        [0.5, 0.18],
        [0.78, 0.42],
      ],
    ],
  },
  {
    name: "a corner",
    find: "┌",
    strokes: [
      [
        [1, 0.5],
        [0.5, 0.5],
        [0.5, 1],
      ],
    ],
  },
  {
    name: "a scribbled lower half",
    find: "▄",
    strokes: [
      Array.from(
        { length: 11 },
        (_, i) => [i % 2 ? 0.95 : 0.05, 0.55 + (0.42 * i) / 10] as [number, number],
      ),
    ],
  },
];

for (const sketch of SKETCHES) {
  test(`finds ${sketch.find} for ${sketch.name}`, async () => {
    const page = instance.window;
    await page.getByRole("button", { name: "Character lookup" }).click();
    const lookup = page.getByRole("region", { name: "Character Lookup" });
    const pad = (await lookup.getByLabel("Drawing pad").boundingBox())!;
    // The pad's cell: as tall as the pad, half as wide, in its middle.
    const cell = { x: pad.x + (pad.width - pad.height / 2) / 2, width: pad.height / 2 };
    const at = ([x, y]: [number, number]) =>
      [cell.x + x * cell.width, pad.y + y * pad.height] as const;
    await indexReady(page);
    for (const stroke of sketch.strokes) {
      await page.mouse.move(...at(stroke[0]!));
      await page.mouse.down();
      for (const point of stroke.slice(1)) await page.mouse.move(...at(point), { steps: 4 });
      await page.mouse.up();
    }
    await expect.poll(async () => (await results()).slice(0, 8)).toContain(sketch.find);
  });
}

test("is a View menu switch, and Color is wide only", async () => {
  const page = instance.window;
  await sendMenuCommand(instance.app, "toggleLookup");
  const lookup = page.getByRole("region", { name: "Character Lookup" });
  await expect(lookup).toBeVisible();

  await expect(lookup.getByRole("checkbox", { name: "Wide characters" })).not.toBeChecked();
  await lookup.getByRole("tab", { name: "Color" }).click();
  await expect(lookup.getByRole("tab", { name: "Color" })).toHaveAttribute("aria-selected", "true");
  await expect(lookup.getByRole("checkbox", { name: "Wide characters" })).toHaveCount(0);

  await lookup.getByRole("button", { name: "Close" }).click();
  await expect(lookup).toHaveCount(0);
});

test("builds nothing until the window is opened", async () => {
  const fresh = await launchApp();
  try {
    await fresh.window.waitForTimeout(3_000);
    const databases = await fresh.window.evaluate(async () =>
      (await indexedDB.databases()).map((db) => db.name),
    );
    expect(databases).not.toContain("ascii-plates.lookup");
  } finally {
    await fresh.close();
  }
});

test("reads a kept index back, and builds it again once cleared", async () => {
  const page = instance.window;
  // Every phase the footer shows, from the window opening on.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { phases: string[] }).phases = seen;
    new MutationObserver(() => {
      const phase = document.querySelector(".lookup-status")?.getAttribute("data-index");
      if (phase && seen.at(-1) !== phase) seen.push(phase);
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await sendMenuCommand(instance.app, "toggleLookup");
  await indexReady(page);
  const phases = await page.evaluate(() => (window as unknown as { phases: string[] }).phases);
  expect(phases).not.toContain("building");

  await sendMenuCommand(instance.app, "clearLookupIndex");
  await expect(page.locator(".lookup-status")).toContainText("Indexing characters", {
    timeout: 30_000,
  });
});
