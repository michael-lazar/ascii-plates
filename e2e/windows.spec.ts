/**
 * A window per document, driven through the real app.
 *
 * Which window a file lands in is decided in the main process, out of
 * reach of every unit test, so this is where it is checked: New makes a
 * window, a file goes into an empty one and never over work, a file that
 * is open already is brought forward, and quitting asks each window with
 * unsaved work in turn.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

/** How many windows the main process has open. */
async function windowCount(): Promise<number> {
  try {
    return await instance.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  } catch {
    // The app quit entirely, so there are certainly none.
    return 0;
  }
}

/** Every window's title, oldest first. */
async function titles(): Promise<string[]> {
  return instance.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .sort((a, b) => a.id - b.id)
      .map((window) => window.getTitle()),
  );
}

/** Hand the app a file the way Finder does, so the main process decides where it goes. */
async function openFromFinder(filePath: string): Promise<void> {
  await instance.app.evaluate(({ app }, file) => {
    app.emit("open-file", { preventDefault: () => {} }, file);
  }, filePath);
}

/** A text file on disk, which opens as an import. */
function writeText(name: string, contents = "ab\ncd"): string {
  const target = path.join(instance.tempDir, name);
  writeFileSync(target, contents, "utf8");
  return target;
}

/** Type into a window's canvas, which leaves its document with unsaved changes. */
async function edit(page: Page, text = "WORK"): Promise<void> {
  const canvas = page.locator(".canvas-area canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("the canvas has no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.type(text);
  await expect(page.locator(".statusbar")).toBeVisible();
}

test.describe("windows", () => {
  test("opens New in a window of its own, named apart from the first", async () => {
    const { app, window } = instance;
    await edit(window);

    const opened = app.waitForEvent("window");
    await sendMenuCommand(app, "new");
    const second = await opened;
    await second.locator(".canvas-area canvas").waitFor({ state: "visible" });

    await expect.poll(windowCount).toBe(2);
    await expect.poll(titles).toEqual(["Untitled*", "Untitled 2"]);
    expect(instance.errors).toEqual([]);
  });

  test("opens a file in the empty window rather than beside it", async () => {
    const source = writeText("art.txt");

    await openFromFinder(source);

    await expect(instance.window.locator(".statusbar")).toContainText("art.txt");
    expect(await windowCount()).toBe(1);
  });

  test("opens a file in a new window when this one has work in it", async () => {
    const { app, window } = instance;
    await edit(window);
    const source = writeText("art.txt");

    const opened = app.waitForEvent("window");
    await openFromFinder(source);
    const second = await opened;

    await expect(second.locator(".statusbar")).toContainText("art.txt");
    // The work is still there, unsaved, in the window it was done in.
    await expect.poll(titles).toEqual(["Untitled*", "art.txt"]);
  });

  test("brings a file that is open already to the front, rather than opening it twice", async () => {
    const { app, window } = instance;
    const target = path.join(instance.tempDir, "kept.plate");
    await edit(window);
    await instance.planDialogs({ savePath: target });
    await sendMenuCommand(app, "save");
    await expect.poll(titles).toEqual(["kept.plate"]);
    // An empty window in front, which a file would otherwise go into.
    const opened = app.waitForEvent("window");
    await sendMenuCommand(app, "new");
    await (await opened).locator(".canvas-area canvas").waitFor({ state: "visible" });
    await expect.poll(titles).toEqual(["kept.plate", "Untitled"]);

    await openFromFinder(target);
    // Then another file, opened after it. Had the first gone into the
    // empty window, it would be there twice; instead its own window came
    // to the front, so this one gets a window of its own beside the
    // empty one.
    await openFromFinder(writeText("art.txt"));

    await expect.poll(titles).toEqual(["kept.plate", "Untitled", "art.txt"]);
  });

  test("quits past every window once each alert says Don't Save", async () => {
    const { app, window } = instance;
    await edit(window);
    const opened = app.waitForEvent("window");
    await sendMenuCommand(app, "new");
    const second = await opened;
    await second.locator(".canvas-area canvas").waitFor({ state: "visible" });
    await edit(second);
    await expect.poll(titles).toEqual(["Untitled*", "Untitled 2*"]);

    // The stubbed alert answers Don't Save, so both go and the app with them.
    await instance.app
      .evaluate(({ app: electronApp }) => {
        electronApp.quit();
      })
      .catch(() => {
        // The app quit under the call, which is the point.
      });

    await expect.poll(windowCount, { timeout: 15_000 }).toBe(0);
  });

  test("stops quitting when an alert says Cancel", async () => {
    const { app, window } = instance;
    await edit(window);
    await instance.planDialogs({ messageBoxResponse: 1 });

    await app.evaluate(({ app: electronApp }) => {
      electronApp.quit();
    });

    // Still open, still unsaved, and closing it later asks again.
    await expect.poll(titles).toEqual(["Untitled*"]);
  });
});
