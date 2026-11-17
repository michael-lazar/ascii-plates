/**
 * Crash recovery, driven through the real app: draw, let the copy be
 * written, kill the app the way a crash would, and start it again on the
 * same profile.
 */

import { readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

let instance: LaunchedApp | null = null;

test.afterEach(async () => {
  await instance?.close();
  instance = null;
});

/** The recovery copies in a run's profile. */
function copies(tempDir: string): string[] {
  try {
    // Not a copy still being written.
    return readdirSync(path.join(tempDir, "profile", "Recovery")).filter(
      (name) => !name.endsWith(".tmp"),
    );
  } catch {
    return [];
  }
}

/** Every window's title, which carries an asterisk while it has unsaved changes. */
function titles(app: LaunchedApp): Promise<string[]> {
  return app.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.getTitle()),
  );
}

/** The status bar's text, asked of the page by the host. Empty while there is no page to ask. */
async function statusText(app: LaunchedApp): Promise<string> {
  try {
    return await app.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript(
        `document.querySelector(".statusbar")?.textContent ?? ""`,
      ),
    );
  } catch {
    return "";
  }
}

/** Click the middle of the canvas, which puts the text cursor there, and type. */
async function type(app: LaunchedApp, text: string): Promise<void> {
  const box = await app.window.locator(".canvas-area canvas").boundingBox();
  if (!box) throw new Error("the canvas has no box");
  await app.window.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await app.window.keyboard.type(text);
}

test.describe("crash recovery", () => {
  test("brings unsaved changes back after a crash, still unsaved", async () => {
    const first = await launchApp();
    instance = first;
    await type(first, "harbor");
    await expect.poll(() => copies(first.tempDir), { timeout: 10_000 }).toHaveLength(1);

    await first.crash();
    instance = await launchApp({}, first.tempDir);

    await expect(instance.window.locator(".statusbar")).toContainText(
      "Recovered unsaved changes to Untitled",
    );
    await expect.poll(() => titles(instance!)).toEqual(["Untitled*"]);
    await expect(instance.window.locator(".canvas-area")).toBeVisible();
    expect(instance.errors).toEqual([]);
  });

  test("leaves no copy once the changes are saved", async () => {
    instance = await launchApp();
    const { tempDir } = instance;
    await type(instance, "saved");
    await expect.poll(() => copies(tempDir), { timeout: 10_000 }).toHaveLength(1);

    await instance.planDialogs({ savePath: path.join(tempDir, "saved.plate") });
    await sendMenuCommand(instance.app, "save");

    await expect.poll(() => copies(tempDir), { timeout: 10_000 }).toEqual([]);
  });

  test("leaves no copy once the changes are thrown away on purpose", async () => {
    // The unsaved-changes alert answers Don't Save.
    instance = await launchApp({ messageBoxResponse: 2 });
    const { tempDir } = instance;
    await type(instance, "thrown");
    await expect.poll(() => copies(tempDir), { timeout: 10_000 }).toHaveLength(1);

    await instance.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]!.close();
    });

    await expect.poll(() => copies(tempDir), { timeout: 10_000 }).toEqual([]);
  });

  test("comes back in place when a window's page crashes", async () => {
    instance = await launchApp();
    const { tempDir } = instance;
    await type(instance, "kept");
    await expect.poll(() => copies(tempDir), { timeout: 10_000 }).toHaveLength(1);

    await instance.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]!.webContents.forcefullyCrashRenderer();
    });

    // Read through the host: the driver's handle on the page does not
    // survive the page crashing.
    await expect
      .poll(() => statusText(instance!), { timeout: 15_000 })
      .toContain(
        "The window stopped responding and was reopened. Recovered unsaved changes to Untitled",
      );
    await expect.poll(() => titles(instance!)).toEqual(["Untitled*"]);
  });
});
