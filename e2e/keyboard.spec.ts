/**
 * The window's controls work from the keyboard.
 *
 * The window's own key handler once took Tab, Enter and Space from every
 * control that was not a text field, so nothing in the chrome could be
 * reached or pressed without the mouse. The component tests fire keys at
 * one control at a time; only a real window shows Tab actually moving
 * and a focused button actually pressed, so both are walked here.
 */

import { expect, type Page, test } from "@playwright/test";
import { type LaunchedApp, launchApp } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

/** What has the focus, by its name. */
function focused(window: Page): Promise<string> {
  return window.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return "";
    return (element.getAttribute("aria-label") ?? element.textContent ?? "").trim();
  });
}

test("Tab moves through the controls, and Enter presses the one it lands on", async () => {
  const { window } = instance;

  // From nothing focused, Tab goes into the window and on through it.
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    await window.keyboard.press("Tab");
    seen.add(await focused(window));
  }
  expect(seen.has("")).toBe(false);
  expect(seen.size).toBeGreaterThan(8);

  const brush = window.getByRole("button", { name: "Brush", exact: true });
  await brush.focus();
  await window.keyboard.press("Enter");
  await expect(brush).toHaveAttribute("aria-pressed", "true");

  const line = window.getByRole("button", { name: "Line", exact: true });
  await line.focus();
  await window.keyboard.press("Space");
  await expect(line).toHaveAttribute("aria-pressed", "true");
});

test("a click on a button leaves the keyboard with the canvas", async () => {
  const { window } = instance;
  const canvas = window.locator(".canvas-area canvas").first();
  await canvas.click({ position: { x: 40, y: 40 } });

  await window.getByRole("button", { name: "Bold", exact: true }).click();

  // The next key goes to the canvas, not to Bold.
  expect(
    await window.evaluate(() => document.activeElement?.hasAttribute("data-canvas-entry")),
  ).toBe(true);
});

test("Tab and Shift+Tab go on past the canvas", async () => {
  const { window } = instance;
  await window
    .locator(".canvas-area canvas")
    .first()
    .click({ position: { x: 40, y: 40 } });
  const onCanvas = () =>
    window.evaluate(() => document.activeElement?.hasAttribute("data-canvas-entry") ?? false);
  expect(await onCanvas()).toBe(true);

  await window.keyboard.press("Tab");
  expect(await onCanvas()).toBe(false);
  await window.keyboard.press("Shift+Tab");
  expect(await onCanvas()).toBe(true);
  await window.keyboard.press("Shift+Tab");
  expect(await onCanvas()).toBe(false);
});
