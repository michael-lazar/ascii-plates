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

describe("the reference image", () => {
  const SRC = "data:image/png;base64,AAAA";

  /** A plate whose border's inside is 20 by 10 cells. */
  function bordered(): EditorStore {
    const store = new EditorStore({ storage: null });
    store.newDocument(30, 16);
    store.setBorderInset("x", 4);
    store.setBorderInset("y", 2);
    return store;
  }

  it("is fitted inside the border, in its own shape", () => {
    const store = bordered();
    // Square, on cells half as wide as they are tall: twice as many across.
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const ref = store.getState().plate.reference!;
    expect(ref.width).toBe(20);
    expect(ref.height).toBe(10);
    expect(ref.opacity).toBe(0.4);
    expect(store.getState().tool).toBe("reference");
  });

  it("is saved with the document, so placing it dirties it", () => {
    const store = bordered();
    store.markSaved("plate.plate", null);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    expect(store.getState().dirty).toBe(true);
  });

  it("is not on the undo history", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.nudgeReference(1, 0);
    store.setReferenceOpacity(0.7);
    expect(store.canUndo).toBe(false);
  });

  it("stays where it is when a stroke is undone, or a layer added is", () => {
    const store = bordered();
    store.typeGrapheme("x");
    store.addLayer();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.nudgeReference(3, 1);
    const placed = store.getState().plate.reference;

    store.undo();
    store.undo();
    expect(store.getState().plate.reference).toEqual(placed);
  });

  it("moves with the art when the canvas is cropped, and back when that is undone", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const placed = store.getState().plate.reference!;

    store.crop({ x: 2, y: 1, width: 20, height: 10 });
    const cropped = store.getState().plate.reference!;
    expect([cropped.x, cropped.y]).toEqual([placed.x - 2, placed.y - 1]);

    // Moved after the crop, which undo must not take back.
    store.nudgeReference(1, 0);
    store.undo();
    const undone = store.getState().plate.reference!;
    expect([undone.x, undone.y]).toEqual([placed.x + 1, placed.y]);

    store.redo();
    const redone = store.getState().plate.reference!;
    expect([redone.x, redone.y]).toEqual([placed.x - 1, placed.y - 1]);
  });

  it("keeps the old picture's opacity when a new one replaces it", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.setReferenceOpacity(0.75);
    store.setReferenceImage("data:image/png;base64,BBBB", 50, 100, 0.5);
    const ref = store.getState().plate.reference!;
    expect(ref.src).toBe("data:image/png;base64,BBBB");
    expect(ref.opacity).toBe(0.75);
  });

  it("puts its own shape back, and fits back inside the border", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.moveReference({ x: 0, y: 0, width: 10, height: 20 });

    store.restoreReferenceRatio(0.5);
    expect(store.getState().plate.reference!.height).toBe(5);

    store.fitReference(0.5);
    const fitted = store.getState().plate.reference!;
    expect([fitted.x, fitted.y, fitted.width, fitted.height]).toEqual([5, 3, 20, 10]);
  });

  it("goes when it is removed", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.removeReference();
    expect(store.getState().plate.reference).toBeNull();
  });

  it("is shown again when its tool is picked up", () => {
    const store = bordered();
    store.toggleReference();
    expect(store.getState().prefs.showReference).toBe(false);
    store.setTool("reference");
    expect(store.getState().prefs.showReference).toBe(true);
  });
});
