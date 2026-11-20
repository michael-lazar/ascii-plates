import { describe, expect, it } from "vitest";
import {
  defaultPanelLayout,
  defaultPanelOrder,
  defaultPlacement,
  reorder,
  restack,
} from "@/state/panels";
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

describe("reorder", () => {
  const order = defaultPanelOrder();

  it("lifts a panel to just above another", () => {
    expect(reorder(order, "document", "characters")).toEqual([
      "colors",
      "document",
      "characters",
      "layers",
      "frame",
    ]);
  });

  it("drops a panel to the foot of the column", () => {
    expect(reorder(order, "colors", null)).toEqual([
      "characters",
      "layers",
      "document",
      "frame",
      "colors",
    ]);
  });

  it("leaves the order alone when a panel is put back above its successor", () => {
    expect(reorder(order, "characters", "layers")).toEqual(order);
  });

  it("keeps every panel exactly once, wherever it goes", () => {
    expect(reorder(order, "layers", "colors").toSorted()).toEqual([...PANEL_IDS].toSorted());
  });

  it("falls back to the foot when the panel to go above is not there", () => {
    const without = order.filter((id) => id !== "document");
    expect(reorder(without, "colors", "document")).toEqual([
      "characters",
      "layers",
      "frame",
      "colors",
    ]);
  });

  it("does not disturb the order it was given", () => {
    const before = [...order];
    reorder(order, "document", "colors");
    expect(order).toEqual(before);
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
