/**
 * The reference image, driven through the real app.
 *
 * As with the guides, the promise that matters most is that the picture
 * never reaches an export: it is drawn by the canvas and nowhere else. The
 * only honest check is to export the same plate with and without it and
 * compare the bytes.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand, sendOpenFile } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

/**
 * Drop a picture on the window: a solid red PNG, made in the page and
 * handed over the way the system hands over a dragged file.
 */
async function dropPicture(): Promise<void> {
  await instance.window.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 64, 32);
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b!), "image/png");
    });
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], "red.png", { type: "image/png" }));
    const app = document.querySelector(".app")!;
    app.dispatchEvent(new DragEvent("dragover", { dataTransfer: transfer, bubbles: true }));
    app.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  });
}

/** The colour of the plate canvas at its middle, as drawn. */
async function middlePixel(): Promise<number[]> {
  return instance.window.evaluate(() => {
    const canvas = document.querySelector(".canvas-area canvas") as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const [r, g, b] = ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data;
    return [r!, g!, b!];
  });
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

test.describe("the reference image", () => {
  test("is set by dropping a picture, and drawn over the plate", async () => {
    const before = await middlePixel();
    await dropPicture();

    await expect(instance.window.locator(".tool-options-name .is-current")).toHaveText("Reference");
    await expect(instance.window.locator(".statusbar")).toContainText("red.png");
    await expect(
      instance.window.getByRole("spinbutton", { name: /Reference opacity/ }),
    ).toHaveValue("40");

    // Red at 40% over the paper: redder than it was, and not solid red.
    await expect.poll(middlePixel).not.toEqual(before);
    const [r, g] = await middlePixel();
    expect(r!).toBeGreaterThan(g!);
    expect(g!).toBeGreaterThan(0);
    expect(instance.errors).toEqual([]);
  });

  test("goes when its switch is turned off", async () => {
    const before = await middlePixel();
    await dropPicture();
    await expect.poll(middlePixel).not.toEqual(before);

    await instance.window.getByRole("button", { name: "Reference image" }).click();
    await expect.poll(middlePixel).toEqual(before);
  });

  test("never reaches an export", async () => {
    const without = await exportPng("without.png");
    await dropPicture();
    await expect(instance.window.locator(".statusbar")).toContainText("red.png");
    const withIt = await exportPng("with.png");
    expect(withIt.equals(without)).toBe(true);
  });

  test("is kept in the app's folder, and saved by name", async () => {
    await dropPicture();
    await expect(instance.window.locator(".statusbar")).toContainText("red.png");
    // Inside this run's own profile: never the real References folder.
    await expect.poll(keptPictures).toHaveLength(1);
    const [name] = keptPictures();
    expect(name).toMatch(/^sha256-[0-9a-f]{64}\.png$/);

    const target = path.join(instance.tempDir, "traced.plate");
    await instance.planDialogs({ savePath: target });
    await sendMenuCommand(instance.app, "save");
    await expect.poll(() => fileLength(target), { timeout: 15_000 }).toBeGreaterThan(0);

    const saved = JSON.parse(readFileSync(target, "utf8"));
    expect(saved.reference.src).toBe(name);
    expect(saved.reference.naturalWidth).toBe(64);
    expect(saved.reference.opacity).toBe(0.4);
  });

  test("is drawn from the folder when a plate naming it is opened", async () => {
    const png = await redPng();
    const name = `sha256-${"1".repeat(64)}.png`;
    const folder = path.join(instance.tempDir, "profile", "References");
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, name), png);
    const before = await middlePixel();

    await sendOpenFile(instance.app, { path: "/tmp/named.plate", contents: plateWith(name) });

    await expect(instance.window.locator(".statusbar")).toContainText("Opened named.plate");
    await expect.poll(middlePixel).not.toEqual(before);
    const [r, g] = await middlePixel();
    expect(r!).toBeGreaterThan(g!);
    expect(instance.errors).toEqual([]);
  });

  test("is left out, without a word, when it is not on this computer", async () => {
    const before = await middlePixel();
    const name = `sha256-${"2".repeat(64)}.png`;

    await sendOpenFile(instance.app, { path: "/tmp/elsewhere.plate", contents: plateWith(name) });

    await expect(instance.window.locator(".statusbar")).toContainText("Opened elsewhere.plate");
    await expect.poll(windowTitle).toBe("elsewhere.plate");
    expect(await middlePixel()).toEqual(before);
  });

  test("carried whole by an older plate, is moved into the folder without changing the plate", async () => {
    const png = await redPng();
    const before = await middlePixel();
    const dataUrl = `data:image/png;base64,${png.toString("base64")}`;

    await sendOpenFile(instance.app, { path: "/tmp/older.plate", contents: plateWith(dataUrl) });

    await expect.poll(middlePixel).not.toEqual(before);
    await expect.poll(keptPictures).toHaveLength(1);
    // Not "older.plate*": taking the name is not a change to the document.
    await expect.poll(windowTitle).toBe("older.plate");
  });
});

/** The window's title, which carries an asterisk while the document has unsaved changes. */
function windowTitle(): Promise<string> {
  return instance.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getTitle());
}

/** The pictures this run's app has kept. */
function keptPictures(): string[] {
  try {
    // Not a picture still being written.
    return readdirSync(path.join(instance.tempDir, "profile", "References")).filter(
      (name) => !name.endsWith(".tmp"),
    );
  } catch {
    return [];
  }
}

function fileLength(file: string): number {
  try {
    return readFileSync(file, "utf8").length;
  } catch {
    return 0;
  }
}

/** A solid red PNG, made by the page. */
async function redPng(): Promise<Buffer> {
  const base64 = await instance.window.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 64, 32);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  return Buffer.from(base64, "base64");
}

/** A small plate whose reference image covers all of it. */
function plateWith(src: string): string {
  return JSON.stringify({
    format: "ascii-plates",
    version: 9,
    width: 40,
    height: 20,
    reference: {
      src,
      naturalWidth: 64,
      naturalHeight: 32,
      x: 0,
      y: 0,
      width: 40,
      height: 20,
      opacity: 0.4,
    },
  });
}
