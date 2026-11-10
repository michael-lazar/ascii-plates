import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { EMPTY, getCell } from "@/core/grid";
import { EditorStore } from "@/state/store";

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
