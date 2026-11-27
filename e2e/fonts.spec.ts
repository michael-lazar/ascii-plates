/**
 * The Font Browser, driven through the real app.
 *
 * The fonts are the machine's, read through Chromium's own list, and the
 * sample is drawn by the real renderer in a real font: neither is in
 * reach of the component tests, which stand a stub in for both.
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

/** How many different colours the sample's picture holds: the well and the paper make two. */
async function sampleColours(): Promise<number> {
  return instance.window.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".fonts-picture canvas")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      seen.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
    }
    return seen.size;
  });
}

test("lists the installed fonts, draws the selected one, and applies it to the document", async () => {
  const { window } = instance;

  await window.getByRole("button", { name: "Font Browser…" }).click();
  const fonts = window.getByRole("dialog", { name: "Font Browser" });
  await expect(fonts).toBeVisible();

  // The default, in use, and whatever else this machine has.
  const rows = fonts.getByRole("option");
  await expect(rows.first()).toHaveAttribute("aria-selected", "true");
  await expect(rows.first()).toContainText("in use");
  expect(await sampleColours()).toBeGreaterThan(2);

  await expect(fonts.getByText("Loading…")).toBeHidden();
  test.skip((await rows.count()) < 2, "this machine has one monospaced font");

  const other = rows.nth(1);
  const family = (await other.getAttribute("data-font-family"))!;
  await other.click();
  await expect(fonts.getByRole("group", { name: `Font: ${family}` })).toBeVisible();
  expect(await sampleColours()).toBeGreaterThan(2);
  await expect(fonts.getByText(/^\d+ of 128$/)).toBeVisible();

  // Fitted until it is zoomed, as the canvas is, and fitted again from the button.
  const fit = fonts.getByRole("button", { name: "Fit to Window" });
  await expect(fit).toBeDisabled();
  await fonts.getByLabel("Sample preview").hover();
  await window.keyboard.down("Control");
  await window.mouse.wheel(0, -200);
  await window.keyboard.up("Control");
  await expect(fit).toBeEnabled();
  await fit.click();
  await expect(fit).toBeDisabled();

  await fonts.getByRole("button", { name: "Apply Font" }).click();
  await expect(other).toContainText("in use");
  await fonts.getByRole("button", { name: "Close" }).last().click();

  await expect(window.getByLabel("Font family")).toHaveValue(family);
});

test("opens from the Document menu", async () => {
  await sendMenuCommand(instance.app, "showFonts");
  await expect(instance.window.getByRole("dialog", { name: "Font Browser" })).toBeVisible();
});
