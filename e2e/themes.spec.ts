/**
 * The Themes window, driven through the real app.
 *
 * A theme file comes in through the system's Open dialog, which only the
 * desktop app has, and a theme that is used recolours the canvas, which
 * only a real renderer draws: neither is in reach of the component tests.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

const KEYS = ["black", "red", "green", "yellow", "blue", "purple", "cyan", "white"];

/** A Windows Terminal scheme on disk, every slot a shade of one colour. */
function writeScheme(name: string): string {
  const keys = [...KEYS, ...KEYS.map((key) => `bright${key[0]!.toUpperCase()}${key.slice(1)}`)];
  const scheme = {
    name,
    foreground: "#e0d0c0",
    background: "#203040",
    ...Object.fromEntries(keys.map((key, slot) => [key, `#${(0x10 + slot * 8).toString(16)}4060`])),
  };
  const target = path.join(instance.tempDir, `${name.toLowerCase()}.json`);
  writeFileSync(target, JSON.stringify(scheme, null, 2), "utf8");
  return target;
}

/** The colour of the canvas's middle pixel, as "r,g,b". */
async function canvasMiddle(): Promise<string> {
  return instance.window.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".canvas-area canvas")!;
    const ctx = canvas.getContext("2d")!;
    const [r, g, b] = ctx.getImageData(
      Math.floor(canvas.width / 2),
      Math.floor(canvas.height / 2),
      1,
      1,
    ).data;
    return `${r},${g},${b}`;
  });
}

test("imports a theme from a file, changes a colour, and uses it on the canvas", async () => {
  const { window } = instance;
  const file = writeScheme("Harbor");
  await instance.planDialogs({ openPaths: [file] });
  const before = await canvasMiddle();

  await window.getByRole("button", { name: "Themes…" }).click();
  const themes = window.getByRole("dialog", { name: "Themes" });
  await themes.getByRole("button", { name: "Import" }).click();
  await window.getByRole("menuitem", { name: "From File…" }).click();

  // In the list, selected, not yet in the document.
  await expect(themes.getByRole("option", { name: /^Harbor/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(themes.getByLabel("Theme name")).toHaveValue("Harbor");
  expect(await canvasMiddle()).toBe(before);

  // A change held in the window, then the theme used with it.
  await themes.getByRole("button", { name: "Default background", exact: true }).dblclick();
  const color = window.getByRole("dialog", { name: "Color" });
  await color.getByLabel("Hex").fill("#406080");
  await color.getByRole("button", { name: "OK" }).click();
  await expect(themes.getByRole("option", { name: /^Harbor · edited/ })).toBeVisible();
  await themes.getByRole("button", { name: "Use Theme" }).click();
  await themes.getByRole("button", { name: "Close" }).last().click();

  await expect(themes).toBeHidden();
  await expect(window.getByRole("combobox", { name: "Theme" })).toHaveValue("user:Harbor");
  await expect.poll(canvasMiddle).toBe("64,96,128");
  expect(instance.errors).toEqual([]);
});
