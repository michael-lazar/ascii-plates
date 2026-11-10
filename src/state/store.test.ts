import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY, getCell, STYLE_BOLD, STYLE_ITALIC, STYLE_UNDERLINE } from "@/core/grid";
import { activeLayer } from "@/core/plate";
import { EditorStore } from "@/state/store";
import { styleDef } from "@/state/types";

function setup(width = 8, height = 4): EditorStore {
  const store = new EditorStore({ storage: null });
  store.newDocument(width, height);
  store.setBorderStyle(BORDER_NONE_ID);
  return store;
}

describe("the composited plate", () => {
  it("is kept until something changes it", () => {
    const store = setup();
    const first = store.composited();
    expect(store.composited()).toBe(first);

    // Moving the pointer is not a change to the artwork.
    store.setHover({ x: 2, y: 2 });
    expect(store.composited()).toBe(first);

    store.typeGrapheme("x");
    expect(store.composited()).not.toBe(first);
  });

  it("is not carried from one document into the next", () => {
    const store = setup();
    store.typeGrapheme("x");
    const before = store.composited();

    // A fresh document starts its revision back at nought, which is the
    // case a cache keyed on the revision alone would get wrong.
    store.newDocument(8, 4);
    expect(store.composited()).not.toBe(before);
    expect(getCell(store.composited(), 0, 0).char).toBe(EMPTY);
  });
});

describe("styles", () => {
  const cellAt = (store: EditorStore, x: number, y: number) =>
    getCell(activeLayer(store.getState().plate).grid, x, y);

  it("types in the brush's style, spaces included", () => {
    const store = setup();
    store.toggleStyle(styleDef("underline"));
    store.typeText("a b");
    expect(cellAt(store, 0, 0).style).toBe(STYLE_UNDERLINE);
    // A typed space is a real character, so an underlined run is unbroken.
    expect(cellAt(store, 1, 0)).toMatchObject({ char: " ", style: STYLE_UNDERLINE });
    expect(cellAt(store, 2, 0).style).toBe(STYLE_UNDERLINE);
  });

  it("writes the style with the character, and leaves it on a recolour", () => {
    const store = setup();
    store.toggleStyle(styleDef("bold"));
    expect(store.brushCell(cellAt(store, 0, 0)).style).toBe(STYLE_BOLD);

    store.setBrushStyle(0);
    store.setApply({ char: false });
    const existing = { char: "q", fg: 1, bg: 2, style: STYLE_ITALIC };
    expect(store.brushCell(existing).style).toBe(STYLE_ITALIC);
  });

  it("changes only the brush when nothing is selected", () => {
    const store = setup();
    store.typeText("a");
    store.toggleStyle(styleDef("bold"));
    expect(cellAt(store, 0, 0).style).toBeUndefined();
    expect(store.getState().brush.style).toBe(STYLE_BOLD);
  });

  it("sets a style across a selection, leaving its other styles alone", () => {
    const store = setup();
    store.toggleStyle(styleDef("italic"));
    store.typeText("ab");
    store.toggleStyle(styleDef("italic"));
    store.setCursor(2, 0);
    store.typeText("c");
    store.selectAll();

    store.toggleStyle(styleDef("bold"));
    expect(cellAt(store, 0, 0).style).toBe(STYLE_BOLD | STYLE_ITALIC);
    expect(cellAt(store, 2, 0).style).toBe(STYLE_BOLD);
    // Empty cells have no grapheme to carry it.
    expect(cellAt(store, 5, 2).style).toBeUndefined();
    expect(store.getState().history.entries.at(-1)?.label).toBe("Bold");

    store.toggleStyle(styleDef("bold"));
    expect(cellAt(store, 0, 0).style).toBe(STYLE_ITALIC);
    expect(store.getState().history.entries.at(-1)?.label).toBe("Remove bold");
  });

  it("leaves a locked layer alone", () => {
    const store = setup();
    store.typeText("a");
    const id = store.getState().plate.activeLayerId;
    store.setLayerLocked(id, true);
    store.selectAll();
    store.toggleStyle(styleDef("bold"));
    expect(cellAt(store, 0, 0).style).toBeUndefined();
  });
});
