import { describe, expect, it } from "vitest";
import { defaultPanelLayout, defaultPlacement, resizePanel, restack } from "@/state/panels";
import { PANEL_IDS, type PanelId, type PanelLayout } from "@/state/types";

/** A layout with the named panels floating, stacked in the order given. */
function floating(...ids: PanelId[]): PanelLayout {
  const panels = defaultPanelLayout();
  ids.forEach((id, index) => {
    panels[id] = { ...defaultPlacement(), floating: true, z: index };
  });
  return panels;
}

/** The floating panels, lowest first. */
function order(panels: PanelLayout): PanelId[] {
  return PANEL_IDS.filter((id) => panels[id].floating).sort((a, b) => panels[a].z - panels[b].z);
}

describe("defaultPanelLayout", () => {
  it("starts every panel in the sidebar", () => {
    const panels = defaultPanelLayout();
    expect(PANEL_IDS.every((id) => !panels[id].floating)).toBe(true);
  });

  it("gives each panel its own placement", () => {
    const panels = defaultPanelLayout();
    panels.colors.x = 40;
    expect(panels.document.x).toBe(0);
  });
});

describe("restack", () => {
  it("brings one panel to the front and leaves the rest in order", () => {
    const panels = restack(floating("colors", "characters", "layers"), "colors");
    expect(order(panels)).toEqual(["characters", "layers", "colors"]);
  });

  it("numbers the stack from nothing, so it cannot climb", () => {
    const wide = floating("colors", "characters");
    wide.colors.z = 900;
    wide.characters.z = 1200;
    const panels = restack(wide, "colors");
    expect(panels.characters.z).toBe(0);
    expect(panels.colors.z).toBe(1);
  });

  it("closes the gap a docked panel leaves", () => {
    const panels = floating("colors", "characters", "layers");
    panels.characters = { ...panels.characters, floating: false };
    expect(order(restack(panels, null))).toEqual(["colors", "layers"]);
    expect(restack(panels, null).layers.z).toBe(1);
  });

  it("leaves the order alone when asked to raise a docked panel", () => {
    const panels = floating("colors", "characters");
    expect(order(restack(panels, "document"))).toEqual(["colors", "characters"]);
  });

  it("is a no-op on a panel already at the front", () => {
    const panels = floating("colors", "characters");
    expect(restack(panels, "characters").characters.z).toBe(1);
  });
});

describe("resizePanel", () => {
  const start = { x: 100, y: 50, growX: 0, growY: 0 };
  const box = { left: 100, top: 50, right: 368, bottom: 400 };
  const room = { width: 1000, height: 800 };
  const step = { x: 22, y: 19 };

  it("grows by whole columns and rows from the grip", () => {
    expect(resizePanel(start, box, "se", 50, 30, room, step)).toEqual({
      x: 100,
      y: 50,
      growX: 44,
      growY: 38,
    });
  });

  it("stops its top edge at a title bar the page draws", () => {
    const under = { ...room, top: 32 };
    expect(resizePanel(start, box, "n", 0, -500, under, { x: 22, y: 6 })).toMatchObject({
      y: 32,
      growY: 18,
    });
  });

  it("goes no smaller than docked", () => {
    const grown = { ...start, growX: 44, growY: 38 };
    expect(resizePanel(grown, box, "se", -500, -500, room, step)).toMatchObject({
      growX: 0,
      growY: 0,
    });
  });

  it("moves the corner by what the left or top edge adds", () => {
    expect(resizePanel(start, box, "nw", -44, -19, room, step)).toEqual({
      x: 56,
      y: 31,
      growX: 44,
      growY: 19,
    });
  });

  it("stops a held edge at the window's", () => {
    expect(resizePanel(start, box, "e", 5000, 0, room, step).growX).toBe(616);
    expect(resizePanel(start, box, "w", -5000, 0, room, step)).toMatchObject({ x: 12, growX: 88 });
    expect(resizePanel(start, box, "s", 0, 5000, room, step).growY).toBe(399);
  });

  it("does not shrink a panel already hanging off the window", () => {
    const off = { ...start, growY: 95 };
    const low = { ...box, bottom: 900 };
    expect(resizePanel(off, low, "s", 0, 40, room, step).growY).toBe(95);
  });

  it("leaves the axis an edge does not hold alone", () => {
    expect(resizePanel(start, box, "e", 44, 300, room, step)).toMatchObject({
      growX: 44,
      growY: 0,
    });
  });
});
