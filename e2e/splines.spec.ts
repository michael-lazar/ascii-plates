/**
 * The guides, driven through the real app.
 *
 * One of these tests matters more than the rest: a guide must never reach
 * an export. That is a promise about where the drawing happens -- in the
 * preview layer, which `png.ts` never runs -- and the only honest way to
 * check it is to export the same plate twice, once with a guide across it
 * and once without, and compare the bytes.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { TOOLS } from "../src/state/types";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

const SPLINE_INDEX = TOOLS.findIndex((tool) => tool.id === "spline");

async function pickSpline(): Promise<void> {
  await instance.window.locator(".tool-button").nth(SPLINE_INDEX).click();
  await expect(instance.window.locator(".tool-button").nth(SPLINE_INDEX)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

/** Press at a point given as a fraction of the canvas. */
async function pressAt(fx: number, fy: number): Promise<void> {
  const box = (await instance.window.locator(".canvas-area canvas").boundingBox())!;
  await instance.window.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
}

/** Draw a three-point guide across the plate and finish it. */
async function drawGuide(): Promise<void> {
  await pickSpline();
  await pressAt(0.3, 0.6);
  await pressAt(0.5, 0.35);
  await pressAt(0.7, 0.6);
  await instance.window.keyboard.press("Enter");
}

/** Export at 2x and hand back the bytes. */
async function exportPng(name: string): Promise<Buffer> {
  const target = path.join(instance.tempDir, name);
  await instance.planDialogs({ savePath: target });
  await sendMenuCommand(instance.app, "exportPng2");

  await expect
    .poll(
      () => {
        try {
          return readFileSync(target).length;
        } catch {
          return 0;
        }
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);
  return readFileSync(target);
}

test.describe("splines", () => {
  test("is a tool you can pick up", async () => {
    await pickSpline();
    await expect(instance.window.locator(".tool-options-name")).toContainText("Spline");
    expect(instance.errors).toEqual([]);
  });

  test("draws a guide, and the options bar follows it", async () => {
    const { window } = instance;
    await drawGuide();

    // The curve controls are live, with the default preset -- Straight,
    // the first of the three -- chosen.
    const curve = window.locator('.tool-options-group[aria-labelledby="curve-label"] button');
    await expect(curve).toHaveCount(3);
    await expect(curve.nth(0)).toHaveAttribute("aria-pressed", "true");

    // Closing the path is only offered once there is a path to close.
    const path = window.locator('.tool-options-group[aria-labelledby="path-label"] button');
    await expect(path.nth(1)).toBeEnabled();
    await path.nth(1).click();
    await expect(path.nth(1)).toHaveAttribute("aria-pressed", "true");

    expect(instance.errors).toEqual([]);
  });

  test("moves a point, and undo puts it back", async () => {
    const { window } = instance;

    /*
     * The curve alone, with no handles on it.
     *
     * Taken under the brush rather than under the Spline tool, because
     * undo is about the document and not about what is selected: the
     * point stays selected across one, so a shot that included the
     * handles would differ for a reason that is not the geometry.
     */
    const curveShot = async () => {
      await window.locator(".tool-button").nth(1).click();
      return window.locator(".canvas-area canvas").screenshot();
    };

    await drawGuide();
    const drawn = await curveShot();

    // Take hold of the middle point and carry it.
    await pickSpline();
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    const from = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.35 };
    await window.mouse.move(from.x, from.y);
    await window.mouse.down();
    await window.mouse.move(from.x + 40, from.y + 30, { steps: 8 });
    await window.mouse.up();
    expect((await curveShot()).equals(drawn)).toBe(false);

    // One step back is the move, and the curve is where it was drawn.
    await sendMenuCommand(instance.app, "undo");
    await expect.poll(async () => (await curveShot()).equals(drawn)).toBe(true);

    // The step before that is the guide itself, drawn as one.
    await sendMenuCommand(instance.app, "undo");
    await expect.poll(async () => (await curveShot()).equals(drawn)).toBe(false);
    expect(instance.errors).toEqual([]);
  });

  test("ends a path on a double-click, and the next press starts a new one", async () => {
    const { window } = instance;
    await pickSpline();
    await pressAt(0.3, 0.6);
    await pressAt(0.5, 0.35);

    // Double-click ends the path without reaching for a key.
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    await window.mouse.dblclick(box.x + box.width * 0.7, box.y + box.height * 0.6);
    const first = await window.locator(".canvas-area canvas").screenshot();

    // A press on open canvas now starts a second guide rather than
    // carrying on with the first.
    await pressAt(0.4, 0.8);
    await pressAt(0.6, 0.8);
    await window.keyboard.press("Enter");
    expect((await window.locator(".canvas-area canvas").screenshot()).equals(first)).toBe(false);

    // Two guides, so two steps back to an empty plate.
    await sendMenuCommand(instance.app, "undo");
    await sendMenuCommand(instance.app, "undo");
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(first))
      .toBe(false);
    expect(instance.errors).toEqual([]);
  });

  test("trails the pointer while a path is being drawn", async () => {
    const { window } = instance;
    await pickSpline();
    await pressAt(0.3, 0.6);
    await pressAt(0.5, 0.35);

    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    const off = { x: box.x + box.width * 0.5, y: box.y - 20 };

    // Taken with the pointer off the canvas, so neither a trail nor a lit
    // handle is in it -- the press that placed the last point left the
    // pointer resting on it, and a handle under the pointer lights up.
    await window.mouse.move(off.x, off.y);
    const settled = await window.locator(".canvas-area canvas").screenshot();

    // Moving over bare canvas draws the stretch the next press would add.
    await window.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.55);
    expect((await window.locator(".canvas-area canvas").screenshot()).equals(settled)).toBe(false);

    // And taking the pointer away takes the trail with it.
    await window.mouse.move(off.x, off.y);
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(settled))
      .toBe(true);

    expect(instance.errors).toEqual([]);
  });

  test("lights the handle under the pointer", async () => {
    const { window } = instance;
    await drawGuide();

    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    // Off the guide entirely, then onto the point placed at 0.5, 0.35.
    await window.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1);
    const away = await window.locator(".canvas-area canvas").screenshot();

    await window.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.35);
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(away))
      .toBe(false);

    expect(instance.errors).toEqual([]);
  });

  test("abandons the path on Escape, and keeps it on Enter", async () => {
    const { window } = instance;
    await pickSpline();
    const bare = await window.locator(".canvas-area canvas").screenshot();

    await pressAt(0.3, 0.6);
    await pressAt(0.5, 0.35);
    await window.keyboard.press("Escape");

    // Gone, and the pointer goes with it so no trail is left behind.
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    await window.mouse.move(box.x + box.width * 0.5, box.y - 20);
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(bare))
      .toBe(true);

    await pressAt(0.3, 0.6);
    await pressAt(0.5, 0.35);
    await window.keyboard.press("Enter");
    expect((await window.locator(".canvas-area canvas").screenshot()).equals(bare)).toBe(false);
    expect(instance.errors).toEqual([]);
  });

  test("shows and hides every guide from the one switch", async () => {
    const { window } = instance;
    await drawGuide();

    // Off the canvas, so no handle is lit and only the guide differs.
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    await window.mouse.move(box.x + box.width * 0.5, box.y - 20);
    const shown = await window.locator(".canvas-area canvas").screenshot();

    await window.locator(".tool-options-button", { hasText: "Show all" }).click();
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(shown))
      .toBe(false);

    // Hidden under the other tools too, which is the point of hiding them.
    await window.locator(".tool-button").nth(1).click();
    const hidden = await window.locator(".canvas-area canvas").screenshot();

    // And picking the tool back up turns them on again.
    await pickSpline();
    await window.mouse.move(box.x + box.width * 0.5, box.y - 20);
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(hidden))
      .toBe(false);

    expect(instance.errors).toEqual([]);
  });

  test("deletes the guide the pointer selected, from the key the Mac calls Delete", async () => {
    const { window } = instance;
    await pickSpline();

    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    const off = { x: box.x + box.width * 0.5, y: box.y - 20 };
    await window.mouse.move(off.x, off.y);
    const bare = await window.locator(".canvas-area canvas").screenshot();

    // Finishing a path leaves it selected whole, which is the state the
    // key is about: a guide in hand, no one handle singled out.
    await drawGuide();

    // Backspace, because that is what the key labelled Delete sends on a
    // Mac keyboard -- and the one this would have been unusable without.
    await window.keyboard.press("Backspace");
    await window.mouse.move(off.x, off.y);
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(bare))
      .toBe(true);

    // And it was a step, not a quiet disappearance.
    await sendMenuCommand(instance.app, "undo");
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(bare))
      .toBe(false);

    expect(instance.errors).toEqual([]);
  });

  test("never reaches an export", async () => {
    const plain = await exportPng("plain.png");
    await drawGuide();
    const guided = await exportPng("guided.png");

    // The same plate, exported twice, with a guide across it the second
    // time. If a guide can reach a file at all, these differ.
    expect(guided.equals(plain)).toBe(true);
    expect(instance.errors).toEqual([]);
  });

  test("shows the guide on the canvas, loud then quiet", async () => {
    const { window } = instance;
    await drawGuide();

    // On the Spline tool the guide is drawn in full: magenta hairline and
    // control points, because it is the thing being worked on.
    const editing = await window
      .locator(".canvas-area canvas")
      .screenshot({ path: "test-results/splines-editing.png" });

    // Under the brush it is a grey hairline with no handles: a line to
    // draw along, and nothing competing with the glyph about to be placed.
    await window.locator(".tool-button").nth(1).click();
    const idle = await window
      .locator(".canvas-area canvas")
      .screenshot({ path: "test-results/splines-idle.png" });

    expect(idle.equals(editing)).toBe(false);

    // Hidden from the View menu, the guide goes entirely -- but only under
    // the other tools, so the plate comes back bare.
    await sendMenuCommand(instance.app, "toggleSplines");
    await expect
      .poll(async () => (await window.locator(".canvas-area canvas").screenshot()).equals(idle))
      .toBe(false);

    expect(instance.errors).toEqual([]);
  });
});
