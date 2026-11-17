/**
 * Buttons hold their size while held down.
 *
 * The chrome sinks a pressed button by moving its padding, and a button
 * with padding of its own has to sink by the same total or it grows under
 * the mouse and shoves its row along. That has slipped through twice, on
 * the options bar and then on the F-keys, and only shows in a real layout,
 * so every button on screen is measured here at rest and held.
 */

import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp } from "./app";

let instance: LaunchedApp;

test.beforeEach(async () => {
  instance = await launchApp();
});

test.afterEach(async () => {
  await instance?.close();
});

test("no button changes size while it is held down", async () => {
  const { window } = instance;
  // `:active` is forced through the devtools protocol rather than with the
  // mouse: a real press would fire each button, and some open dialogs.
  const cdp = await window.context().newCDPSession(window);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "button",
  });
  // The same query in the same order, so each handle matches its node id.
  const buttons = await window.$$("button");
  expect(buttons).toHaveLength(nodeIds.length);

  const grown: string[] = [];
  let measured = 0;
  for (const [i, button] of buttons.entries()) {
    const nodeId = nodeIds[i]!;
    const rest = await button.boundingBox();
    if (!rest || rest.width === 0) continue;
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
    const held = await button.boundingBox();
    await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
    measured++;
    if (held && (held.width !== rest.width || held.height !== rest.height)) {
      const name = await button.evaluate(
        (el) =>
          `.${el.className} "${(el.getAttribute("aria-label") ?? el.title ?? el.textContent ?? "").slice(0, 40)}"`,
      );
      grown.push(`${name}: ${rest.width}x${rest.height} -> ${held.width}x${held.height}`);
    }
  }

  expect(measured).toBeGreaterThan(50);
  expect(grown).toEqual([]);
});
