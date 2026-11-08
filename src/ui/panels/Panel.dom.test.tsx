/**
 * Floating and docking, exercised through the sidebar rather than through
 * a lone panel: where a panel lands when it is put back is a fact about
 * the column, and the column is also the thing dropped on.
 */

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { loadPreferences } from "@/state/persistence";
import type { PanelId } from "@/state/types";
import { renderUI, store } from "@/test/utils";
import { Sidebar } from "@/ui/panels/Sidebar";

/** The box one panel draws, wherever it currently is. */
function panel(title: string): HTMLElement {
  const grip = screen.getByRole("button", { name: title });
  return grip.closest("section.panel") as HTMLElement;
}

function grip(title: string): HTMLElement {
  return screen.getByRole("button", { name: title });
}

function sidebar(): HTMLElement {
  return document.querySelector(".sidebar") as HTMLElement;
}

/** The panels still in the column, in the order they are stacked. */
function docked(): string[] {
  return [...sidebar().querySelectorAll(".panel-grip > span")].map(
    (span) => span.textContent ?? "",
  );
}

/**
 * jsdom lays nothing out, so anything that has to be somewhere says where.
 */
function stubRect(element: Element, rect: Partial<DOMRect>): void {
  const box = { left: 0, top: 0, width: 0, height: 0, ...rect };
  Object.defineProperty(element, "getBoundingClientRect", {
    configurable: true,
    value: () => ({
      ...box,
      x: box.left,
      y: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
    }),
  });
}

/**
 * Press the grip, travel, let go.
 *
 * The moves go to the document rather than to the grip, which is what a
 * browser does once the press has turned into a drag -- and has to be,
 * because floating the panel rebuilds the button that was pressed.
 */
function dragFrom(
  handle: HTMLElement,
  from: [number, number],
  ...path: Array<[number, number]>
): void {
  fireEvent.pointerDown(handle, { button: 0, clientX: from[0], clientY: from[1] });
  for (const [x, y] of path) fireEvent.pointerMove(document, { clientX: x, clientY: y });
  fireEvent.pointerUp(document, {});
}

/** What the store has written to storage, read back the way a launch would. */
function reloaded(id: PanelId) {
  return loadPreferences(window.localStorage).panels[id];
}

describe("Panel", () => {
  it("lifts a panel out of the column with its float button", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float Characters" }));

    expect(panel("Characters")).toHaveClass("panel-floating");
    expect(docked()).toEqual(["Colors", "Layers", "Plate", "View"]);
  });

  it("puts a panel back in its own place in the column", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float Characters" }));
    await user.click(screen.getByRole("button", { name: "Dock Characters" }));

    expect(panel("Characters")).not.toHaveClass("panel-floating");
    expect(docked()).toEqual(["Colors", "Characters", "Layers", "Plate", "View"]);
  });

  it("keeps what is inside a panel working once it is loose", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));

    await user.click(within(panel("Colors")).getByLabelText("Foreground Red"));

    expect(store.getState().brush.fg).toBe(1);
  });

  it("drags a panel out of the column and leaves it where it was dropped", () => {
    renderUI(<Sidebar />);

    dragFrom(grip("Plate"), [20, 20], [100, 140]);

    expect(panel("Plate")).toHaveClass("panel-floating");
    expect(panel("Plate").style.left).toBe("80px");
    expect(panel("Plate").style.top).toBe("120px");
  });

  it("folds a panel when the press goes nowhere", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(grip("Colors"));

    expect(grip("Colors")).toHaveAttribute("aria-expanded", "false");
  });

  it("does not fold the panel it has just put down", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));
    expect(grip("Colors")).toHaveAttribute("aria-expanded", "true");

    // Already loose, so the button survives the drag and takes the click a
    // real press leaves behind it.
    dragFrom(grip("Colors"), [30, 30], [200, 200]);
    fireEvent.click(grip("Colors"));

    expect(grip("Colors")).toHaveAttribute("aria-expanded", "true");
  });

  it("folds a loose panel that is only clicked", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));

    await user.click(grip("Colors"));

    expect(grip("Colors")).toHaveAttribute("aria-expanded", "false");
  });

  it("takes a panel back when one is dropped on the column", () => {
    const { store: acting } = renderUI(<Sidebar />);
    stubRect(sidebar(), { left: 700, top: 0, width: 288, height: 600 });
    acting.movePanel("layers", 100, 100);

    fireEvent.pointerDown(grip("Layers"), { button: 0, clientX: 110, clientY: 110 });
    fireEvent.pointerMove(document, { clientX: 760, clientY: 300 });
    expect(sidebar()).toHaveAttribute("data-docking", "true");

    fireEvent.pointerUp(document, {});
    expect(panel("Layers")).not.toHaveClass("panel-floating");
    expect(sidebar()).not.toHaveAttribute("data-docking");
  });

  it("leaves a panel loose when it is dropped away from the column", () => {
    const { store: acting } = renderUI(<Sidebar />);
    stubRect(sidebar(), { left: 700, top: 0, width: 288, height: 600 });
    acting.movePanel("layers", 100, 100);

    dragFrom(grip("Layers"), [110, 110], [760, 300], [300, 300]);

    expect(panel("Layers")).toHaveClass("panel-floating");
  });

  it("brings the panel last pressed to the front", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));
    await user.click(screen.getByRole("button", { name: "Float Plate" }));
    expect(Number(panel("Plate").style.zIndex)).toBeGreaterThan(
      Number(panel("Colors").style.zIndex),
    );

    fireEvent.pointerDown(grip("Colors"), { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(document, {});

    expect(Number(panel("Colors").style.zIndex)).toBeGreaterThan(
      Number(panel("Plate").style.zIndex),
    );
  });

  it("keeps a panel on screen", () => {
    renderUI(<Sidebar />);

    dragFrom(grip("Plate"), [40, 40], [-900, 100_000]);

    expect(panel("Plate").style.left).toBe("0px");
    expect(Number.parseInt(panel("Plate").style.top, 10)).toBeLessThan(window.innerHeight);
  });

  it("remembers where a panel was left", () => {
    renderUI(<Sidebar />);

    dragFrom(grip("View"), [10, 10], [210, 160]);

    expect(reloaded("view")).toMatchObject({ floating: true, x: 200, y: 150 });
  });

  it("remembers that a panel was put back", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float View" }));
    await user.click(screen.getByRole("button", { name: "Dock View" }));

    expect(reloaded("view").floating).toBe(false);
  });
});
