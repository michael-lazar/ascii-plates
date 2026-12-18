/**
 * Floating and docking, exercised through the sidebar rather than through
 * a lone panel: where a panel lands when it is docked is a fact about the
 * sidebar, and the sidebar is also the thing dropped on.
 */

import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { loadPreferences } from "@/state/persistence";
import type { PanelId } from "@/state/types";
import { renderUI, store } from "@/test/utils";
import { CharacterLookup } from "@/ui/CharacterLookup";
import { Sidebar } from "@/ui/panels/Sidebar";

/** The box one panel draws, wherever it currently is. */
function panel(id: PanelId): HTMLElement {
  return document.querySelector(`[data-panel="${id}"]`) as HTMLElement;
}

/** Its title bar, which is the fold toggle docked and the grip always. */
function grip(id: PanelId): HTMLElement {
  return panel(id).querySelector(".panel-grip") as HTMLElement;
}

function sidebar(): HTMLElement {
  return document.querySelector(".sidebar") as HTMLElement;
}

/** The outline saying the sidebar will take a panel, when one is held over it. */
function target(): HTMLElement | null {
  return document.querySelector(".dock-target");
}

/** The panels still in the column, in the order they are stacked. */
function column(): string[] {
  return [...sidebar().querySelectorAll("[data-panel]")].map(
    (section) => section.getAttribute("data-panel") ?? "",
  );
}

/** The button standing in a panel's place in the sidebar, when there is one. */
function slot(id: PanelId): HTMLElement {
  return document.querySelector(`[data-slot="${id}"]`) as HTMLElement;
}

/** The names on the slots drawn as buttons, top to bottom. */
function slots(): string[] {
  return [...sidebar().querySelectorAll(".panel-slot")].map((button) => button.textContent ?? "");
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

    await user.click(screen.getByRole("button", { name: "Float the Characters panel" }));

    expect(panel("characters")).toHaveClass("panel-floating");
    expect(column()).toEqual(["colors", "layers", "document", "frame"]);
  });

  it("floats a panel to the top right, against the sidebar", async () => {
    const { user } = renderUI(<Sidebar />);
    document.documentElement.style.setProperty("--panel-width", "268px");
    layOutColumn();
    // Under the options bar.
    stubRect(sidebar(), { left: 700, top: 40, width: 288, height: 600 });

    await user.click(screen.getByRole("button", { name: "Float the Layers panel" }));

    // Its right edge two pixels short of the sidebar's left, at 700, and
    // level with the sidebar's top rather than with where Layers was.
    expect(store.getState().prefs.panels.layers).toMatchObject({ x: 430, y: 40 });
    document.documentElement.style.removeProperty("--panel-width");
  });

  it("steps a panel down below the title bar of a window already there", async () => {
    const { user } = renderUI(<Sidebar />);
    document.documentElement.style.setProperty("--panel-width", "268px");
    layOutColumn();
    // Under the options bar.
    stubRect(sidebar(), { left: 700, top: 40, width: 288, height: 600 });
    await user.click(screen.getByRole("button", { name: "Float the Layers panel" }));
    const title = (id: PanelId) => panel(id).querySelector(".panel-title") as HTMLElement;
    stubRect(title("layers"), { left: 430, top: 40, width: 268, height: 19 });

    await user.click(screen.getByRole("button", { name: "Float the Document panel" }));
    expect(store.getState().prefs.panels.document).toMatchObject({ x: 430, y: 61 });

    // And below both, the third.
    stubRect(title("document"), { left: 430, top: 61, width: 268, height: 19 });
    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));
    expect(store.getState().prefs.panels.colors).toMatchObject({ x: 430, y: 82 });
    document.documentElement.style.removeProperty("--panel-width");
  });

  it("docks a panel in its own place in the column", async () => {
    const { user } = renderUI(<Sidebar />);

    await user.click(screen.getByRole("button", { name: "Float the Characters panel" }));
    await user.click(
      within(panel("characters")).getByRole("button", { name: "Dock the Characters panel" }),
    );

    expect(panel("characters")).not.toHaveClass("panel-floating");
    expect(column()).toEqual(["colors", "characters", "layers", "document", "frame"]);
  });

  it("draws no slot for a panel that is in its place", () => {
    renderUI(<Sidebar />);

    expect(slots()).toEqual([]);
  });

  it("leaves nothing behind in the column for a floating panel", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float the Characters panel" }));

    expect(slots()).toEqual([]);
    expect(panel("colors").nextElementSibling).toBe(panel("layers"));
  });

  it("keeps what is inside a panel working once it is floating", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));

    await user.click(within(panel("colors")).getByRole("button", { name: "Red" }));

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

  it("offers no fold on a floating panel, and opens one that was shut", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(grip("colors"));
    expect(panel("colors").querySelector(".panel-body")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));

    // The grip is a grip and nothing else, so what it held has to be shown.
    expect(grip("colors").tagName).toBe("DIV");
    expect(panel("colors").querySelector(".panel-body")).not.toBeNull();
  });

  it("leaves a panel open once it has been out and docked again", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(grip("colors"));

    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));
    await user.click(screen.getByRole("button", { name: "Dock the Colors panel" }));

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

  it("leaves a panel floating when it is dropped away from the column", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("layers", 100, 100);

    dragFrom(grip("layers"), [110, 110], [760, 300], [300, 300]);

    expect(panel("layers")).toHaveClass("panel-floating");
  });

  it("docks a dropped panel in its own place, wherever it is let go", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    // Four left in the column, a hundred tall each: colors, characters,
    // layers, frame. Let go at the top, over Characters.
    layOutColumn();

    dragFrom(grip("document"), [110, 110], [760, 120]);

    expect(column()).toEqual(["colors", "characters", "layers", "document", "frame"]);
  });

  it("outlines the sidebar while a panel is held over it, and takes it away on release", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    fireEvent.pointerDown(grip("document"), { button: 0, clientX: 110, clientY: 110 });

    // Anywhere over the sidebar, the outline is the whole of it.
    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });
    expect(target()?.style).toMatchObject({
      top: "0px",
      left: "700px",
      width: "288px",
      height: "600px",
    });
    fireEvent.pointerMove(document, { clientX: 760, clientY: 560 });
    expect(target()?.style.top).toBe("0px");

    // Off the sidebar altogether: no outline at all.
    fireEvent.pointerMove(document, { clientX: 300, clientY: 300 });
    expect(target()).toBeNull();

    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });
    fireEvent.pointerUp(document, {});
    expect(target()).toBeNull();
  });

  it("draws the outline outside the sidebar, which scrolls", () => {
    const { store: acting } = renderUI(<Sidebar />);
    layOutColumn();
    acting.movePanel("document", 100, 100);
    layOutColumn();

    fireEvent.pointerDown(grip("document"), { button: 0, clientX: 110, clientY: 110 });
    fireEvent.pointerMove(document, { clientX: 760, clientY: 120 });

    expect(sidebar().contains(target())).toBe(false);
    fireEvent.pointerUp(document, {});
  });

  it("brings the panel last pressed to the front", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));
    await user.click(screen.getByRole("button", { name: "Float the Document panel" }));
    expect(Number(panel("document").style.zIndex)).toBeGreaterThan(
      Number(panel("colors").style.zIndex),
    );

    fireEvent.pointerDown(grip("colors"), { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(document, {});

    expect(Number(panel("colors").style.zIndex)).toBeGreaterThan(
      Number(panel("document").style.zIndex),
    );
  });

  it("trades places with the Character Lookup window on a press", async () => {
    // The window's drawing is not what is tested, and jsdom cannot do it.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { user } = renderUI(
      <>
        <Sidebar />
        <CharacterLookup />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Float the Colors panel" }));
    act(() => {
      store.toggleLookup();
    });
    const lookup = () => screen.getByRole("region", { name: "Character Lookup" });
    const z = (element: HTMLElement) => Number(element.style.zIndex);
    expect(z(lookup())).toBeGreaterThan(z(panel("colors")));

    fireEvent.pointerDown(grip("colors"), { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(document, {});
    expect(z(lookup())).toBeLessThan(z(panel("colors")));

    fireEvent.pointerDown(lookup());
    expect(z(lookup())).toBeGreaterThan(z(panel("colors")));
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
});

describe("Resizing", () => {
  /** Float the Characters panel and say where it is, as jsdom cannot. */
  async function floatCharacters() {
    const ui = renderUI(<Sidebar />);
    await ui.user.click(screen.getByRole("button", { name: "Float the Characters panel" }));
    act(() => {
      ui.store.movePanel("characters", 100, 50);
    });
    stubRect(panel("characters"), { left: 100, top: 50, width: 268, height: 350 });
    return ui;
  }

  /** Press a handle, move it by so much, and let go, as a captured pointer does. */
  function pull(handle: Element, dx: number, dy: number): void {
    fireEvent.pointerDown(handle, { button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(handle, { clientX: 300 + dx, clientY: 300 + dy });
    fireEvent.pointerUp(handle, {});
  }

  it("gives a floating Characters panel a grip and every edge", async () => {
    await floatCharacters();
    expect(panel("characters")).toHaveClass("panel-resizable");
    expect(panel("characters").querySelector(".size-grip")).not.toBeNull();
    expect(panel("characters").querySelectorAll(".window-edge")).toHaveLength(8);
  });

  it("gives no grip to another floating panel, or to a docked one", async () => {
    const { user } = renderUI(<Sidebar />);
    await user.click(screen.getByRole("button", { name: "Float the Layers panel" }));
    expect(panel("layers").querySelector(".size-grip")).toBeNull();
    expect(panel("characters").querySelector(".size-grip")).toBeNull();
  });

  it("grows by whole columns and rows from the grip", async () => {
    const { store: acting } = await floatCharacters();

    pull(panel("characters").querySelector(".size-grip")!, 50, 30);

    expect(acting.getState().prefs.panels.characters).toMatchObject({ growX: 44, growY: 38 });
    expect(panel("characters").style.getPropertyValue("--panel-grow-x")).toBe("44px");
    expect(panel("characters").style.getPropertyValue("--panel-grow-y")).toBe("38px");
  });

  it("moves its corner when the left edge is dragged", async () => {
    const { store: acting } = await floatCharacters();

    pull(panel("characters").querySelector(".window-edge-w")!, -44, 0);

    expect(acting.getState().prefs.panels.characters).toMatchObject({ x: 56, growX: 44 });
  });

  it("goes back to the sidebar's width docked, and to its size floated again", async () => {
    const { user, store: acting } = await floatCharacters();
    pull(panel("characters").querySelector(".size-grip")!, 50, 30);

    await user.click(screen.getByRole("button", { name: "Dock the Characters panel" }));
    expect(panel("characters").style.getPropertyValue("--panel-grow-x")).toBe("");

    await user.click(screen.getByRole("button", { name: "Float the Characters panel" }));
    expect(acting.getState().prefs.panels.characters).toMatchObject({ growX: 44, growY: 38 });
    expect(panel("characters").style.getPropertyValue("--panel-grow-x")).toBe("44px");
  });
});

describe("Collapsed sidebar", () => {
  it("collapses to a slot for every panel, and expands to the panels", () => {
    const { store: acting } = renderUI(<Sidebar />);

    acting.setSidebarCollapsed(true);

    expect(sidebar()).toHaveClass("sidebar-collapsed");
    expect(slots()).toEqual(["Colors", "Characters", "Layers", "Document", "Frame"]);
    expect(panel("colors")).not.toBeVisible();

    acting.setSidebarCollapsed(false);
    expect(slots()).toEqual([]);
    expect(panel("colors")).toBeVisible();
  });

  it("shows a floating panel's slot sunken, and leaves the panel where it was", () => {
    const { store: acting } = renderUI(<Sidebar />);
    acting.movePanel("layers", 100, 100);

    acting.setSidebarCollapsed(true);

    expect(slots()).toEqual(["Colors", "Characters", "Layers", "Document", "Frame"]);
    expect(slot("layers")).toHaveAttribute("aria-pressed", "true");
    expect(slot("colors")).toHaveAttribute("aria-pressed", "false");
    expect(slot("layers")).toHaveAttribute("title", "Dock the Layers panel");
    expect(slot("colors")).toHaveAttribute("title", "Float the Colors panel");
    expect(panel("layers")).toHaveClass("panel-floating");
    expect(panel("layers")).toBeVisible();
  });

  it("floats a panel from its slot, beside the sidebar, and sinks the slot", async () => {
    const { user, store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    stubRect(sidebar(), { left: 960, top: 0, width: 28, height: 600 });
    stubRect(slot("characters"), { left: 963, top: 120, width: 22, height: 80 });

    await user.click(slot("characters"));

    expect(panel("characters")).toHaveClass("panel-floating");
    expect(panel("characters")).toBeVisible();
    expect(slot("characters")).toHaveAttribute("aria-pressed", "true");
    // Against the sidebar, at its top rather than level with the slot.
    const { x, y } = store.getState().prefs.panels.characters;
    expect(y).toBe(0);
    expect(x).toBeLessThan(960);
  });

  it("drags a panel out by its slot, held by its title bar", () => {
    const { store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    stubRect(sidebar(), { left: 960, top: 0, width: 28, height: 600 });

    dragFrom(slot("document"), [970, 300], [500, 200]);

    expect(panel("document")).toHaveClass("panel-floating");
    expect(slot("document")).toHaveAttribute("aria-pressed", "true");
    // The pointer a little way along the title, not at the panel's corner.
    expect(store.getState().prefs.panels.document).toMatchObject({ x: 460, y: 191 });
  });

  it("floats a folded panel open", async () => {
    const { user, store: acting } = renderUI(<Sidebar />);
    await user.click(grip("colors"));
    acting.setSidebarCollapsed(true);

    await user.click(slot("colors"));

    expect(within(panel("colors")).getByText("Swap")).toBeInTheDocument();
  });

  it("docks the panel when its sunken slot is pressed", async () => {
    const { user, store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    await user.click(slot("document"));

    await user.click(slot("document"));

    expect(slot("document")).toHaveAttribute("aria-pressed", "false");
    expect(panel("document")).not.toBeVisible();
  });

  it("raises the slot when the panel is docked from its own button", async () => {
    const { user, store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    await user.click(slot("document"));

    await user.click(
      within(panel("document")).getByRole("button", { name: "Dock the Document panel" }),
    );

    expect(slot("document")).toHaveAttribute("aria-pressed", "false");
    expect(panel("document")).not.toBeVisible();
  });

  it("docks a panel dropped on the collapsed sidebar back behind its slot", () => {
    const { store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    acting.movePanel("layers", 100, 100);
    stubRect(sidebar(), { left: 960, top: 0, width: 28, height: 600 });

    dragFrom(grip("layers"), [110, 110], [970, 300]);

    expect(slot("layers")).toHaveAttribute("aria-pressed", "false");
    expect(panel("layers")).not.toBeVisible();
  });

  it("moves between the slots on the arrow keys", async () => {
    const { user, store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    slot("colors").focus();

    await user.keyboard("{ArrowRight}");
    expect(slot("characters")).toHaveFocus();

    await user.keyboard("{End}");
    expect(slot("frame")).toHaveFocus();

    await user.keyboard("{ArrowLeft}{Home}");
    expect(slot("colors")).toHaveFocus();
  });

  it("is never saved, so every launch starts as Settings says", () => {
    const { store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);

    expect(reloaded()).not.toHaveProperty("sidebarCollapsed");
    store.reset();
    expect(store.getState().sidebarCollapsed).toBe(false);

    const { prefs } = store.getState();
    acting.applySettings({ ...prefs, collapseSidebar: true });
    store.reset();
    expect(store.getState().sidebarCollapsed).toBe(true);
  });

  it("stays as it is through File > New", () => {
    const { store: acting } = renderUI(<Sidebar />);
    acting.setSidebarCollapsed(true);
    acting.newDocument();
    expect(store.getState().sidebarCollapsed).toBe(true);
  });
});
