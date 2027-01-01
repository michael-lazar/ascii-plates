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

  test("fits the whole page in the window at its smallest, with nothing to scroll", async () => {
    await instance.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]!.setSize(100, 100);
    });
    await expect
      .poll(() =>
        instance.window.evaluate(() => {
          const root = document.querySelector("#root")!;
          return [
            innerHeight,
            root.scrollHeight - root.clientHeight,
            root.scrollWidth - root.clientWidth,
          ];
        }),
      )
      // On macOS the page draws the title bar too, 32 of it.
      .toEqual([process.platform === "darwin" ? 652 : 620, 0, 0]);
  });

  test("draws its own title bar on macOS, which goes in full screen", async () => {
    test.skip(process.platform !== "darwin", "The system draws the title bar elsewhere.");
    const { app, window } = instance;
    const bar = window.locator(".window-title");
    await expect(bar).toHaveText("Untitled");
    await edit(window);
    await expect(bar).toHaveText("Untitled*");

    // Said for it: a hidden window does not go into full screen.
    const say = (on: boolean) =>
      app.evaluate(({ BrowserWindow }, value) => {
        BrowserWindow.getAllWindows()[0]!.webContents.send("window:fullScreen", value);
      }, on);
    await say(true);
    await expect(bar).toHaveCount(0);
    await say(false);
    await expect(bar).toHaveText("Untitled*");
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

  test("opens a file in this window in place of its work once Don't Save is chosen", async () => {
    const { app, window } = instance;
    await edit(window);
    await instance.planDialogs({ openPaths: [writeText("art.txt")] });

    await sendMenuCommand(app, "openHere");

    await expect.poll(titles).toEqual(["art.txt"]);
    await expect(window.locator(".statusbar")).toContainText("art.txt");
    expect(instance.errors).toEqual([]);
  });

  test("leaves the work where it is when the alert says Cancel", async () => {
    const { app, window } = instance;
    await edit(window);
    await instance.planDialogs({ messageBoxResponse: 1, openPaths: [writeText("art.txt")] });

    await sendMenuCommand(app, "openHere");

    // Give a wrongly shown dialog time to land the file.
    await window.waitForTimeout(500);
    expect(await titles()).toEqual(["Untitled*"]);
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

test.describe("between windows", () => {
  /** Open a second window with New and wait for its editor. */
  async function secondWindow(): Promise<Page> {
    const opened = instance.app.waitForEvent("window");
    await sendMenuCommand(instance.app, "new");
    const page = await opened;
    await page.locator(".canvas-area canvas").waitFor({ state: "visible" });
    return page;
  }

  test("lists a hotkey set made in one window in the other, without switching to it", async () => {
    const { window } = instance;
    const second = await secondWindow();
    const before = await second.getByRole("combobox", { name: "Hotkey set" }).inputValue();

    await window
      .locator(".hotkeybar")
      .getByRole("button", { name: "F1," })
      .click({ button: "right" });
    await window.getByRole("menuitem", { name: "Hotkey Editor…" }).click();
    await window.getByRole("button", { name: "New…" }).click();
    const dialog = window.getByRole("dialog", { name: "New Hotkey Set" });
    await dialog.getByRole("textbox").fill("Mine");
    await dialog.getByRole("button", { name: "Create" }).click();
    // The title bar's close and the button at the foot are both named Close.
    await window
      .getByRole("dialog", { name: "Hotkey Editor" })
      .getByRole("button", { name: "Close" })
      .last()
      .click();

    // The set is in both lists. The window it was made in is using it; the
    // other is still using what it was.
    const theirs = second.getByRole("combobox", { name: "Hotkey set" });
    await expect(theirs.locator("option", { hasText: "Mine" })).toHaveCount(1);
    await expect(theirs).toHaveValue(before);
    await expect(window.getByRole("combobox", { name: "Hotkey set" })).not.toHaveValue(before);
    expect(instance.errors).toEqual([]);
  });

  test("keeps each window's view switches to itself", async () => {
    const { window } = instance;
    const second = await secondWindow();

    await window.getByRole("button", { name: "Cell grid" }).click();

    await expect(window.getByRole("button", { name: "Cell grid" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(second.getByRole("button", { name: "Cell grid" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  test("passes a copy to the other windows, cells and colours intact", async () => {
    // The relay alone: the page's own clipboard hook is tested in the unit
    // suite, and copying for real would overwrite the system clipboard of
    // whoever is running the tests.
    const { window } = instance;
    const second = await secondWindow();
    await second.evaluate(() => {
      const target = window as unknown as { received?: unknown };
      window.asciiPlates?.onClipboard((grid) => {
        target.received = {
          chars: grid.chars,
          typed: grid.fg instanceof Int32Array,
          fg: [...grid.fg],
        };
      });
    });

    await window.evaluate(() => {
      window.asciiPlates?.shareClipboard({
        width: 2,
        height: 1,
        chars: ["a", "b"],
        fg: Int32Array.from([3, 5]),
        bg: Int32Array.from([0, 0]),
        attrs: Uint8Array.from([0, 0]),
      });
    });

    await expect
      .poll(() => second.evaluate(() => (window as unknown as { received?: unknown }).received))
      .toEqual({ chars: ["a", "b"], typed: true, fg: [3, 5] });
  });
});

test.describe("reopening the last session", () => {
  /** Save the window's document to `name`, and wait for its title to say so. */
  async function saveAs(name: string): Promise<void> {
    await edit(instance.window);
    await instance.planDialogs({ savePath: path.join(instance.tempDir, name) });
    await sendMenuCommand(instance.app, "save");
    await expect.poll(titles).toEqual([name]);
  }

  /** Quit the way Cmd+Q does, wait for the app to go, and start it on the same profile. */
  async function quitAndRelaunch(): Promise<void> {
    const closed = instance.app.waitForEvent("close");
    await instance.app
      .evaluate(({ app }) => {
        app.quit();
      })
      .catch(() => {
        // The app quit under the call, which is the point.
      });
    await closed;
    instance = await launchApp({}, instance.tempDir);
  }

  test("opens the documents that were open at quit", async () => {
    await saveAs("kept.plate");

    await quitAndRelaunch();

    await expect.poll(titles).toEqual(["kept.plate"]);
    await expect(instance.window.locator(".statusbar")).toContainText("kept.plate");
  });

  test("opens an empty window instead when Settings says not to", async () => {
    await saveAs("kept.plate");
    await instance.window.evaluate(() => {
      window.asciiPlates?.setReopenDocuments(false);
    });

    await quitAndRelaunch();

    await expect.poll(titles).toEqual(["Untitled"]);
  });
});
