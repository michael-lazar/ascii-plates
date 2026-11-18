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

  await lookup.getByRole("button", { name: "Find by shade" }).click();
  const shade = (await lookup.getByLabel("Shade", { exact: true }).boundingBox())!;
  // The darkest end, halfway down: the index arrives from the worker in batches.
  await expect(async () => {
    await page.mouse.click(shade.x + shade.width - 2, shade.y + shade.height / 2);
    expect((await results()).slice(0, 8)).toContain("█");
  }).toPass({ timeout: 60_000 });

  await lookup.getByRole("button", { name: "Find by shape" }).click();
  const pad = (await lookup.getByLabel("Drawing pad").boundingBox())!;
  await page.mouse.move(pad.x + pad.width / 2, pad.y + 10);
  await page.mouse.down();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 10, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await results()).slice(0, 4)).toContain("│");

  await page.keyboard.press("Escape");
  await expect(page.locator(".lookup-hit")).toHaveCount(0);
});

test("is a View menu switch, and Color is wide only", async () => {
  const page = instance.window;
  await sendMenuCommand(instance.app, "toggleLookup");
  const lookup = page.getByRole("region", { name: "Character Lookup" });
  await expect(lookup).toBeVisible();

  await lookup.getByRole("button", { name: "Find by color" }).click();
  await expect(lookup.getByRole("button", { name: "Narrow characters" })).toBeDisabled();
  await expect(lookup.getByRole("button", { name: "Wide characters" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await lookup.getByRole("button", { name: "Close" }).click();
  await expect(lookup).toHaveCount(0);
});
