/**
 * Character Lookup, driven through the real app.
 *
 * The part only the packaged app can show is the index: it is built in a
 * module worker, which has to load from the app's own files, and kept in
 * IndexedDB. A lookup that finds the full block at the dark end of the
 * shade field, and a vertical bar for a vertical stroke, is one that both
 * of those worked for.
 */

import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

/** The characters in the results, first to last. */
async function results(): Promise<string[]> {
  return instance.window.locator(".lookup-hit").allTextContents();
}

test("opens from the picker and finds characters by shade and by shape", async () => {
  const page = instance.window;
  await page.getByRole("button", { name: "Character lookup" }).click();
  const lookup = page.getByRole("region", { name: "Character Lookup" });
  await expect(lookup).toBeVisible();

  await lookup.getByRole("tab", { name: "Shade" }).click();
  const shade = (await lookup.getByLabel("Shade", { exact: true }).boundingBox())!;
  // The darkest end, halfway down: the index arrives from the worker in batches.
  await expect(async () => {
    await page.mouse.click(shade.x + shade.width - 2, shade.y + shade.height / 2);
    expect((await results()).slice(0, 8)).toContain("█");
  }).toPass({ timeout: 60_000 });

  await lookup.getByRole("tab", { name: "Shape" }).click();
  const pad = (await lookup.getByLabel("Drawing pad").boundingBox())!;
  await page.mouse.move(pad.x + pad.width / 2, pad.y + 10);
  await page.mouse.down();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 10, { steps: 10 });
  await page.mouse.up();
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
    await expect(async () => {
      await page.keyboard.press("Escape");
      for (const stroke of sketch.strokes) {
        await page.mouse.move(...at(stroke[0]!));
        await page.mouse.down();
        for (const point of stroke.slice(1)) await page.mouse.move(...at(point), { steps: 4 });
        await page.mouse.up();
      }
      expect((await results()).slice(0, 8)).toContain(sketch.find);
    }).toPass({ timeout: 60_000 });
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
