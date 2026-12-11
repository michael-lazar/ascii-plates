/**
 * Fingers on the canvas, through the real app.
 *
 * Playwright's touchscreen can only tap, so the touches go in through the
 * DevTools protocol, which sends what a touch screen does: pointer events
 * with a pointer type of touch, a second finger and all. The unit tests
 * have the gestures' rules; this is that the browser's events reach them,
 * and that a finger on the canvas brings up no keyboard.
 */

import { type CDPSession, expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp } from "./app";

let instance: LaunchedApp;
let cdp: CDPSession;

test.beforeEach(async () => {
  instance = await launchApp();
  cdp = await instance.window.context().newCDPSession(instance.window);
});

test.afterEach(async () => {
  await instance?.close();
});

type Finger = { x: number; y: number };

async function canvasBox() {
  const box = await instance.window.locator(".canvas-area canvas").boundingBox();
  if (!box) throw new Error("the canvas has no box");
  return box;
}

/** Put fingers down, move them, or lift them all. */
async function touch(type: "touchStart" | "touchMove" | "touchEnd", fingers: Finger[]) {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: fingers.map((f, id) => ({ x: f.x, y: f.y, id })),
  });
}

async function pickTool(name: string): Promise<void> {
  const button = instance.window.getByRole("button", { name, exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

/** Whether the document has unsaved changes, which the host shows in the window title. */
function edited(): Promise<boolean> {
  return instance.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.getTitle().includes("*"),
  );
}

function zoom() {
  return instance.window.locator('.status-cell[title^="Zoom to fit"]');
}

test("a tap with the brush paints, and asks for no keyboard", async () => {
  await pickTool("Brush");
  await instance.window.locator(".hotkey").first().click();
  const box = await canvasBox();
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await touch("touchStart", [at]);
  await touch("touchEnd", []);

  await expect.poll(edited).toBe(true);
  const entry = instance.window.locator("[data-canvas-entry]");
  await expect(entry).toBeFocused();
  await expect(entry).toHaveAttribute("inputmode", "none");
  expect(instance.errors).toEqual([]);
});

test("the Text tool asks for the keyboard", async () => {
  await pickTool("Text");
  const box = await canvasBox();

  await touch("touchStart", [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]);
  await touch("touchEnd", []);

  await expect(instance.window.locator("[data-canvas-entry]")).toHaveAttribute("inputmode", "text");
});

test("two fingers pinch to zoom and paint nothing", async () => {
  await pickTool("Brush");
  await instance.window.locator(".hotkey").first().click();
  const before = await zoom().textContent();
  const box = await canvasBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await touch("touchStart", [{ x: cx - 40, y: cy }]);
  await touch("touchStart", [
    { x: cx - 40, y: cy },
    { x: cx + 40, y: cy },
  ]);
  for (let step = 1; step <= 8; step++) {
    await touch("touchMove", [
      { x: cx - 40 - step * 15, y: cy },
      { x: cx + 40 + step * 15, y: cy },
    ]);
  }
  await touch("touchEnd", []);

  await expect(zoom()).not.toHaveText(before ?? "");
  expect(await edited()).toBe(false);
  expect(instance.errors).toEqual([]);
});

test("a tap of two fingers undoes", async () => {
  await pickTool("Brush");
  await instance.window.locator(".hotkey").first().click();
  const box = await canvasBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await touch("touchStart", [{ x: cx, y: cy }]);
  await touch("touchEnd", []);
  await expect.poll(edited).toBe(true);

  await touch("touchStart", [
    { x: cx - 60, y: cy },
    { x: cx + 60, y: cy },
  ]);
  await touch("touchEnd", []);

  await expect.poll(edited).toBe(false);
});
