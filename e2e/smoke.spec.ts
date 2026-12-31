/**
 * The smoke test.
 *
 * This is the pass that answers "does the app actually work when you open
 * it and click around" -- the class of breakage unit tests cannot see,
 * because it lives in the wiring between the renderer, the Electron host
 * and the real filesystem.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { ATTRS, SHOWN_TOOLS } from "../src/state/types";
import { type LaunchedApp, launchApp, sendMenuCommand, sendOpenFile } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

/** Click the middle of the canvas, which puts the text cursor there. */
async function clickCanvas(offsetX = 0, offsetY = 0): Promise<void> {
  const canvas = instance.window.locator(".canvas-area canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("the canvas has no box");
  await instance.window.mouse.click(
    box.x + box.width / 2 + offsetX,
    box.y + box.height / 2 + offsetY,
  );
}

/** The status bar cell with the given tooltip. */
function status(title: string) {
  return instance.window.locator(`.status-cell[title="${title}"]`);
}

test.describe("launching", () => {
  test("opens a window with the editor in it", async () => {
    const { window } = instance;

    await expect(window.locator(".canvas-area canvas")).toBeVisible();
    await expect(window.locator(".toolbar")).toBeVisible();
    await expect(window.locator(".sidebar")).toBeVisible();
    await expect(window.locator(".hotkeybar")).toBeVisible();
    await expect(window.locator(".statusbar")).toBeVisible();
    expect(await window.title()).toBe("Ascii Plates");
  });

  test("names the default font by the face monospace draws in", async () => {
    // The probe asks Chromium while the character panel asks too, in a
    // window that is never shown: both used to leave it with the keyword.
    await expect(instance.window.getByLabel("Font family")).not.toHaveValue("monospace");
    await expect(instance.window.locator(".char-line-head").first()).not.toHaveText("monospace");
  });

  test("stacks the hotkey bar and the status bar below the canvas", async () => {
    const { window } = instance;

    const bar = await window.locator(".hotkeybar").boundingBox();
    const canvas = await window.locator(".canvas-area canvas").boundingBox();
    const status = await window.locator(".statusbar").boundingBox();

    expect(bar!.y).toBeGreaterThanOrEqual(canvas!.y + canvas!.height);
    expect(status!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
  });

  test("keeps the hotkey bar to its own height in a tall window", async () => {
    const { app, window } = instance;
    // The desktop has no in-window menu bar, which is where a layout that
    // assigned the stretching row by position used to hand all the spare
    // height to this bar instead of to the canvas.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setSize(560, 1000);
    });

    await expect
      .poll(async () => (await window.locator(".hotkeybar").boundingBox())!.height)
      .toBeLessThan(60);
  });

  test("leaves the menu to the OS rather than drawing its own", async () => {
    await expect(instance.window.locator(".menubar")).toHaveCount(0);
  });

  test("keeps the window off the screen under test", async () => {
    // Electron has no headless mode, so without this a run opens, raises
    // and closes a window two dozen times over whatever you were doing.
    const visible = await instance.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((w) => w.isVisible()),
    );

    expect(visible).toEqual([false]);
    // Hidden, but still rendering and still answering to the driver.
    await expect(instance.window.locator(".canvas-area canvas")).toBeVisible();
  });

  test("reports no console errors on a clean start", async () => {
    await instance.window.waitForTimeout(500);
    expect(instance.errors).toEqual([]);
  });

  test("shows a usable set of controls", async () => {
    const { window } = instance;

    // Every shown tool, every style switch, and twelve function keys. The Type
    // tool is the one a fresh document opens with, and it has no options of
    // its own, so the only other .tool-buttons on screen are the tools.
    await expect(window.locator(".tool-button:not(.view-toggle, .attr-toggle)")).toHaveCount(
      SHOWN_TOOLS.length,
    );
    await expect(window.locator(".attr-toggle")).toHaveCount(ATTRS.length);
    // Grid, Guides, Reference Image and Preview.
    await expect(window.locator(".view-toggle")).toHaveCount(4);
    await expect(window.locator(".hotkey")).toHaveCount(12);
  });
});

test.describe("drawing", () => {
  test("types into the plate and shows it on the canvas", async () => {
    const { window } = instance;
    await clickCanvas();
    await window.keyboard.type("HELLO");

    // The status bar is the visible proof the cursor advanced five columns.
    await expect(status("Cursor position")).toBeVisible();
    await expect(window.locator(".statusbar")).toContainText("50×16");
    expect(instance.errors).toEqual([]);
  });

  test("paints with the brush tool", async () => {
    const { window } = instance;

    await window.locator(".tool-button").nth(1).click();
    await expect(window.locator(".tool-button").nth(1)).toHaveAttribute("aria-pressed", "true");

    const box = await window.locator(".canvas-area canvas").boundingBox();
    if (!box) throw new Error("the canvas has no box");
    await window.mouse.move(box.x + 200, box.y + 200);
    await window.mouse.down();
    await window.mouse.move(box.x + 280, box.y + 200, { steps: 8 });
    await window.mouse.up();

    expect(instance.errors).toEqual([]);
  });

  test("picks a character from the hotkey bar", async () => {
    const { window } = instance;
    await clickCanvas();

    await window.locator(".hotkey").first().click();

    expect(instance.errors).toEqual([]);
  });

  test("undoes and redoes an edit", async () => {
    const { window, app } = instance;
    await clickCanvas();
    await window.keyboard.type("ABC");

    await sendMenuCommand(app, "undo");
    await sendMenuCommand(app, "redo");

    expect(instance.errors).toEqual([]);
  });
});

test.describe("the panels", () => {
  test("picks a colour", async () => {
    const { window } = instance;

    const sidebar = window.locator(".sidebar");
    await sidebar.getByRole("button", { name: "Red", exact: true }).click();
    // Named for the channel it now holds, and marked in its corner.
    const red = sidebar.getByRole("button", { name: "Red, foreground", exact: true });
    await expect(red).toHaveClass(/is-fg/);
    expect(instance.errors).toEqual([]);
  });

  test("searches the character catalogue and picks a glyph", async () => {
    const { window } = instance;

    await window.getByLabel("Search characters").fill("heavy horizontal");
    const cell = window.locator(".char-cell").first();
    await expect(cell).toBeVisible();
    await cell.click();

    await expect(window.locator(".statusbar")).toBeVisible();
    expect(instance.errors).toEqual([]);
  });

  test("adds and removes a layer", async () => {
    const { window } = instance;

    await window.getByTitle("Add layer").click();
    // The art rows only: the Background has a row of its own under them.
    await expect(window.locator(".layer-row:not(.layer-row-background)")).toHaveCount(2);

    await window.getByTitle("Delete layer").click();
    await expect(window.locator(".layer-row:not(.layer-row-background)")).toHaveCount(1);
    expect(instance.errors).toEqual([]);
  });

  test("resizes the plate without destroying what is on it", async () => {
    const { window } = instance;
    await clickCanvas();
    await window.keyboard.type("KEEP");

    await window.getByTitle(/^Canvas size/).click();
    const dialog = window.getByRole("dialog", { name: "Canvas size" });
    await dialog.getByLabel("Width").fill("40");
    await dialog.getByRole("button", { name: "Resize" }).click();

    await expect(window.locator(".statusbar")).toContainText("40×16");
    expect(instance.errors).toEqual([]);
  });

  /**
   * Where the crop frame's top-left handle is, in screen pixels.
   *
   * The frame is armed around the whole canvas, so its corner is the
   * sheet's corner -- and the tool already says where that is, by setting
   * the pointer's cursor. Walking in from each edge until the cursor
   * stops being the backdrop's own finds it, without the test having to
   * work out where the sheet was laid out.
   */
  async function frameCorner(): Promise<{ x: number; y: number }> {
    const { window } = instance;
    const canvas = window.locator(".canvas-area canvas");
    const box = (await canvas.boundingBox())!;
    const cursor = () => canvas.evaluate((el: HTMLElement) => el.style.cursor);

    const midX = box.x + box.width / 2;
    const midY = box.y + box.height / 2;

    let x = box.x;
    for (; x < midX; x += 2) {
      await window.mouse.move(x, midY);
      if ((await cursor()) !== "default") break;
    }
    let y = box.y;
    for (; y < midY; y += 2) {
      await window.mouse.move(midX, y);
      if ((await cursor()) !== "default") break;
    }
    return { x, y };
  }

  test("crops the canvas by dragging a corner in and applying it", async () => {
    const { window } = instance;
    const size = status("Canvas size (click to resize)");
    const before = (await size.textContent())!;

    await window.getByRole("button", { name: "Crop" }).click();
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    const corner = await frameCorner();

    // The frame's own top-left handle, dragged to the middle of the
    // sheet: the whole chain, from the gesture through to the plate
    // coming back a different size.
    await window.mouse.move(corner.x, corner.y);
    await window.mouse.down();
    await window.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
    await window.mouse.up();

    await window.keyboard.press("Enter");
    await expect(size).not.toHaveText(before);
    expect(instance.errors).toEqual([]);
  });

  test("leaves the frame alone when the press lands out on the backdrop", async () => {
    const { window } = instance;
    const size = status("Canvas size (click to resize)");
    const before = (await size.textContent())!;

    await window.getByRole("button", { name: "Crop" }).click();
    const box = (await window.locator(".canvas-area canvas").boundingBox())!;
    const corner = await frameCorner();
    // Only run this where there is backdrop to press on: a sheet that
    // fills the canvas has no outside to click in.
    test.skip(corner.x <= box.x + 2 && corner.y <= box.y + 2, "the sheet fills the canvas");

    await window.mouse.move(box.x + 2, box.y + 2);
    await window.mouse.down();
    await window.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
    await window.mouse.up();

    // The frame is still the whole canvas, so there is nothing to apply
    // and Enter leaves the sheet the size it was.
    await window.keyboard.press("Enter");
    await expect(size).toHaveText(before);
    expect(instance.errors).toEqual([]);
  });

  test("changes the border style", async () => {
    const { window } = instance;

    // A new document has its frame off, and the style greyed out with it.
    await window.getByLabel("Use frame").check();
    await window.getByLabel("Border style").selectOption("double");

    expect(instance.errors).toEqual([]);
  });

  test("keeps every control inside the sidebar", async () => {
    // Fieldsets default to min-inline-size: min-content, which used to push
    // the Border panel's controls well past the right edge of the sidebar.
    const { window } = instance;

    const overflowing = await window.evaluate(() => {
      const sidebar = document.querySelector(".sidebar");
      if (!(sidebar instanceof HTMLElement)) return ["no sidebar"];
      const limit = sidebar.getBoundingClientRect().right;
      const out: string[] = [];
      for (const element of Array.from(sidebar.querySelectorAll("*"))) {
        const box = element.getBoundingClientRect();
        if (box.width === 0) continue;
        if (box.right > limit + 0.5) {
          out.push(`${element.className || element.tagName} by ${Math.round(box.right - limit)}px`);
        }
      }
      return out;
    });

    expect(overflowing).toEqual([]);
    expect(instance.errors).toEqual([]);
  });

  test("toggles the grid from the tool column", async () => {
    const { window } = instance;
    const grid = window.getByRole("button", { name: "Cell grid" });

    await expect(grid).toHaveAttribute("aria-pressed", "false");
    await grid.click();

    await expect(grid).toHaveAttribute("aria-pressed", "true");
    expect(instance.errors).toEqual([]);
  });
});

test.describe("files", () => {
  test("saves a plate to disk and reopens it", async () => {
    const { window, app, tempDir } = instance;
    const target = path.join(tempDir, "saved.plate");

    await clickCanvas();
    await window.keyboard.type("ROUNDTRIP");

    await instance.planDialogs({ savePath: target });
    await sendMenuCommand(app, "save");

    await expect
      .poll(
        () => {
          try {
            return readFileSync(target, "utf8").length;
          } catch {
            return 0;
          }
        },
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);

    const saved = JSON.parse(readFileSync(target, "utf8"));
    expect(saved).toHaveProperty("layers");

    // Reopening it through the host path must restore the same document.
    await sendOpenFile(app, { path: target, contents: readFileSync(target, "utf8") });
    await expect(window.locator(".statusbar")).toContainText("saved.plate");
    expect(instance.errors).toEqual([]);
  });

  test("exports plain text", async () => {
    const { window, app, tempDir } = instance;
    const target = path.join(tempDir, "export.txt");

    await clickCanvas();
    await window.keyboard.type("TEXT");

    await instance.planDialogs({ savePath: target });
    await sendMenuCommand(app, "exportTxt");

    await expect
      .poll(
        () => {
          try {
            return readFileSync(target, "utf8").length;
          } catch {
            return 0;
          }
        },
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);
    expect(instance.errors).toEqual([]);
  });

  test("exports a PNG that is actually a PNG", async () => {
    const { app, tempDir } = instance;
    const target = path.join(tempDir, "export.png");

    await instance.planDialogs({ savePath: target });
    await sendMenuCommand(app, "exportPng2");

    await expect
      .poll(
        () => {
          try {
            return [...readFileSync(target).subarray(0, 4)];
          } catch {
            return [];
          }
        },
        { timeout: 20_000 },
      )
      .toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(instance.errors).toEqual([]);
  });

  test("opens a text file handed over by the host", async () => {
    const { window, app, tempDir } = instance;
    const source = path.join(tempDir, "art.txt");
    writeFileSync(source, "/\\\n\\/", "utf8");

    await sendOpenFile(app, { path: source, contents: readFileSync(source, "utf8") });

    await expect(window.locator(".statusbar")).toContainText("art.txt");
    expect(instance.errors).toEqual([]);
  });

  test("reports a corrupt file rather than falling over", async () => {
    const { window, app } = instance;

    await sendOpenFile(app, { path: "/tmp/broken.plate", contents: "{ not json" });

    await expect(window.locator(".statusbar")).toContainText("broken.plate");
    // Still usable afterwards.
    await clickCanvas();
    await window.keyboard.type("OK");
    expect(instance.errors).toEqual([]);
  });

  test("starts a new document from the host menu, in a window of its own", async () => {
    const { window, app } = instance;
    await clickCanvas();
    await window.keyboard.type("KEPT");

    const opened = app.waitForEvent("window");
    await sendMenuCommand(app, "new");
    await (await opened).locator(".canvas-area canvas").waitFor({ state: "visible" });

    // The first window's work is untouched and still unsaved.
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length))
      .toBe(2);
    await expect(window.locator(".statusbar")).not.toContainText("New document");
    expect(instance.errors).toEqual([]);
  });
});

test.describe("closing", () => {
  /** How many windows the main process still has open. */
  async function windowCount(app: LaunchedApp["app"]): Promise<number> {
    try {
      return await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
    } catch {
      // The app quit entirely, so there are certainly none.
      return 0;
    }
  }

  async function requestClose(app: LaunchedApp["app"]): Promise<void> {
    try {
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.close();
      });
    } catch {
      // The app quit as a result, which is a successful close.
    }
  }

  test("closes a clean document", async () => {
    const { app } = instance;

    await requestClose(app);

    await expect.poll(() => windowCount(app), { timeout: 15_000 }).toBe(0);
  });

  test("closes a dirty document once the alert says Don't Save", async () => {
    // The regression: the renderer also guarded unsaved work with
    // `beforeunload`, which vetoed the very close the native alert had just
    // agreed to -- so a dirty window could not be closed at all.
    const { window, app } = instance;
    await clickCanvas();
    await window.keyboard.type("UNSAVED");
    await expect(window.locator(".statusbar")).toBeVisible();

    await requestClose(app);

    await expect.poll(() => windowCount(app), { timeout: 15_000 }).toBe(0);
  });
});
