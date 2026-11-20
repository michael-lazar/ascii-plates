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
function panel(id: PanelId): HTMLElement {
  return document.querySelector(`[data-panel="${id}"]`) as HTMLElement;
}

/** Its title bar, which is the collapse toggle docked and the grip always. */
function grip(id: PanelId): HTMLElement {
  return panel(id).querySelector(".panel-grip") as HTMLElement;
}

function sidebar(): HTMLElement {
  return document.querySelector(".sidebar") as HTMLElement;
}

/** The line saying where a drop would land, when one is being offered. */
function mark(): HTMLElement | null {
  return document.querySelector(".dock-mark");
}

/** The panels still in the column, in the order they are stacked. */
function column(): string[] {
  return [...sidebar().querySelectorAll("[data-panel]")].map(
    (section) => section.getAttribute("data-panel") ?? "",
  );
}

/** jsdom lays nothing out, so anything that has to be somewhere says where. */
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
 * Lay the column out down the right-hand side, one panel every 100px, so
 * a drop can be aimed at a particular one.
 */
function layOutColumn(): void {
  stubRect(sidebar(), { left: 700, top: 0, width: 288, height: 600 });
  column().forEach((id, index) => {
    stubRect(panel(id as PanelId), { left: 700, top: index * 100, width: 268, height: 100 });
  });
}

/**
 * Press the grip, travel, let go.
 *
 * The moves go to the document rather than to the grip, which is what a
 * browser does once the press has turned into a drag -- and has to be,
 * because floating the panel rebuilds the title bar that was pressed.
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
function reloaded() {
  return loadPreferences(window.localStorage);
}

describe("Panel", () => {
  it("lifts a panel out of the column with its float button", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float Characters" }));

    expect(panel("characters")).toHaveClass("panel-floating");
    expect(column()).toEqual(["colors", "layers", "document", "frame"]);
  });

  it("puts a panel back in its own place in the column", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float Characters" }));
    await user.click(screen.getByRole("button", { name: "Dock Characters" }));

    expect(panel("characters")).not.toHaveClass("panel-floating");
    expect(column()).toEqual(["colors", "characters", "layers", "document", "frame"]);
  });

  it("keeps what is inside a panel working once it is loose", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));

    await user.click(within(panel("colors")).getByRole("button", { name: "Foreground Red" }));

    expect(store.getState().brush.fg).toBe(1);
  });

  it("drags a panel out of the column and leaves it where it was dropped", () => {
    renderUI(<Sidebar />);

    dragFrom(grip("document"), [20, 20], [100, 140]);

    expect(panel("document")).toHaveClass("panel-floating");
    expect(panel("document").style.left).toBe("80px");
    expect(panel("document").style.top).toBe("120px");
  });

  it("folds a docked panel when the press goes nowhere", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(grip("colors"));

    expect(grip("colors")).toHaveAttribute("aria-expanded", "false");
  });

  it("offers no fold on a loose panel, and opens one that was shut", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(grip("colors"));
    expect(panel("colors").querySelector(".panel-body")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Float Colors" }));

    // The grip is a grip and nothing else, so what it held has to be shown.
    expect(grip("colors").tagName).toBe("DIV");
    expect(panel("colors").querySelector(".panel-body")).not.toBeNull();
  });

  it("leaves a panel open once it has been out and put back", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(grip("colors"));

    await user.click(screen.getByRole("button", { name: "Float Colors" }));
    await user.click(screen.getByRole("button", { name: "Dock Colors" }));

    expect(grip("colors")).toHaveAttribute("aria-expanded", "true");
  });

  it("takes a panel back when one is dropped on the column", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("layers", 100, 100);

    fireEvent.pointerDown(grip("layers"), { button: 0, clientX: 110, clientY: 110 });
    fireEvent.pointerMove(document, { clientX: 760, clientY: 300 });
    fireEvent.pointerUp(document, {});

    expect(panel("layers")).not.toHaveClass("panel-floating");
  });

  it("leaves a panel loose when it is dropped away from the column", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("layers", 100, 100);

    dragFrom(grip("layers"), [110, 110], [760, 300], [300, 300]);

    expect(panel("layers")).toHaveClass("panel-floating");
  });

  it("drops a panel in above the one it was let go over", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    // Four left in the column, a hundred tall each: colors, characters,
    // layers, frame. Twenty into the second is above its middle.
    layOutColumn();

    dragFrom(grip("document"), [110, 110], [760, 120]);

    expect(column()).toEqual(["colors", "document", "characters", "layers", "frame"]);
  });

  it("drops a panel in below the one it was let go over", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    // Eighty into the second panel is past its middle, so it goes under it.
    dragFrom(grip("document"), [110, 110], [760, 180]);

    expect(column()).toEqual(["colors", "characters", "document", "layers", "frame"]);
  });

  it("drops a panel at the foot when it is let go below them all", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("colors", 100, 100);
    layOutColumn();

    dragFrom(grip("colors"), [110, 110], [760, 560]);

    expect(column()).toEqual(["characters", "layers", "document", "frame", "colors"]);
  });

  it("draws the line where the drop would land, and takes it away on release", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    fireEvent.pointerDown(grip("document"), { button: 0, clientX: 110, clientY: 110 });

    // Above Characters' middle: the line sits on the join above it.
    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });
    expect(mark()?.style.top).toBe("98px");

    // Past the last panel: the line goes to the foot of the column.
    fireEvent.pointerMove(document, { clientX: 760, clientY: 560 });
    expect(mark()?.style.top).toBe("398px");

    // Off the column altogether: no line at all.
    fireEvent.pointerMove(document, { clientX: 300, clientY: 300 });
    expect(mark()).toBeNull();

    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });
    fireEvent.pointerUp(document, {});
    expect(mark()).toBeNull();
  });

  it("draws the line outside the column, so it can clear the panel in hand", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    fireEvent.pointerDown(grip("document"), { button: 0, clientX: 110, clientY: 110 });
    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });

    // In the body beside the floating panels rather than among the docked
    // ones, which is what lets it be stacked above them. It is also why it
    // has to be told its width: it is no longer in the box that had one.
    expect(sidebar().contains(mark())).toBe(false);
    expect(mark()?.style.width).toBe("268px");
  });

  it("brings the panel last pressed to the front", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float Colors" }));
    await user.click(screen.getByRole("button", { name: "Float Document" }));
    expect(Number(panel("document").style.zIndex)).toBeGreaterThan(
      Number(panel("colors").style.zIndex),
    );

    fireEvent.pointerDown(grip("colors"), { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(document, {});

    expect(Number(panel("colors").style.zIndex)).toBeGreaterThan(
      Number(panel("document").style.zIndex),
    );
  });

  it("keeps a panel on screen", () => {
    renderUI(<Sidebar />);

    dragFrom(grip("document"), [40, 40], [-900, 100_000]);

    expect(panel("document").style.left).toBe("0px");
    expect(Number.parseInt(panel("document").style.top, 10)).toBeLessThan(window.innerHeight);
  });

  it("keeps where a panel was left for this session only", () => {
    const { store: acting } = renderUI(<Sidebar />);

    dragFrom(grip("document"), [10, 10], [210, 160]);

    expect(acting.getState().prefs.panels.document).toMatchObject({
      floating: true,
      x: 200,
      y: 150,
    });
    expect(reloaded().panels.document.floating).toBe(false);
  });

  it("keeps the column's order for this session only", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    dragFrom(grip("document"), [110, 110], [760, 120]);

    expect(acting.getState().prefs.panels.document.floating).toBe(false);
    expect(acting.getState().prefs.panelOrder).toEqual([
      "colors",
      "document",
      "characters",
      "layers",
      "frame",
    ]);
    expect(reloaded().panelOrder).toEqual(["colors", "characters", "layers", "document", "frame"]);
  });
});
