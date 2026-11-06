import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { EMPTY, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { createHotkeySet } from "@/core/hotkeys";
import { resetLayerIds } from "@/core/layer";
import { activeLayer } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import {
  cancelDrag,
  commitCrop,
  type PointerInfo,
  pointerDown,
  pointerMove,
  pointerUp,
} from "@/state/interactions";
import { EditorStore } from "@/state/store";

function at(x: number, y: number, overrides: Partial<PointerInfo> = {}): PointerInfo {
  return {
    cell: { x, y },
    px: x * 10,
    py: y * 10,
    button: 0,
    shiftKey: false,
    altKey: false,
    accelKey: false,
    spaceKey: false,
    ...overrides,
  };
}

function setup(width = 8, height = 4): EditorStore {
  const store = new EditorStore({ storage: null });
  store.newDocument(width, height);
  store.setBorder({ enabled: false });
  store.setBrushChar("a");
  store.setBrushColor("fg", 1);
  store.setBrushColor("bg", 2);
  return store;
}

/** Compact dump of the active layer's row. */
function row(store: EditorStore, y: number): string {
  const grid = activeLayer(store.getState().plate).grid;
  let out = "";
  for (let x = 0; x < grid.width; x++) {
    const c = getCell(grid, x, y).char;
    out += c === EMPTY ? "." : c === WIDE_CONT ? ">" : c;
  }
  return out;
}

function drag(
  store: EditorStore,
  from: [number, number],
  to: [number, number],
  info: Partial<PointerInfo> = {},
): void {
  pointerDown(store, at(from[0], from[1], info));
  pointerMove(store, at(to[0], to[1], info));
  pointerUp(store, at(to[0], to[1], info));
}

beforeEach(() => {
  resetLayerIds();
});

describe("type tool", () => {
  it("places the cursor where you click", () => {
    const store = setup();
    pointerDown(store, at(3, 2));
    expect(store.getState().cursor).toEqual({ x: 3, y: 2 });
  });

  it("addresses the whole glyph when you click a wide glyph's tail", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 2, 0, { char: "漢", fg: 1, bg: 2 });
    pointerDown(store, at(3, 0));
    expect(store.getState().cursor.x).toBe(2);
  });

  it("clamps a click outside the canvas", () => {
    const store = setup();
    pointerDown(store, at(99, 99));
    expect(store.getState().cursor).toEqual({ x: 7, y: 3 });
  });
});

describe("brush tool", () => {
  it("paints on press", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(1, 0));
    expect(row(store, 0)).toBe(".a......");
  });

  it("joins cells across a fast drag so the stroke has no gaps", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(5, 0));
    pointerUp(store, at(5, 0));
    expect(row(store, 0)).toBe("aaaaaa..");
  });

  it("commits the whole stroke as one undo step", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [5, 0]);
    expect(store.getState().history.entries).toHaveLength(1);
    store.undo();
    expect(row(store, 0)).toBe("........");
  });

  it("extends from the cursor on a shift-click", () => {
    const store = setup();
    store.setTool("brush");
    store.setCursor(0, 0);
    pointerDown(store, at(4, 0, { shiftKey: true }));
    pointerUp(store, at(4, 0, { shiftKey: true }));
    expect(row(store, 0)).toBe("aaaaa...");
  });

  it("erases on the right button", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [3, 0]);
    drag(store, [1, 0], [2, 0], { button: 2 });
    expect(row(store, 0)).toBe("a..a....");
  });

  it("respects the selection", () => {
    const store = setup();
    store.setTool("brush");
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 4 }, 8, 4));
    drag(store, [0, 0], [7, 0]);
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("keeps the character when only colors are being applied", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setApply({ char: false });
    store.setBrushColor("fg", 5);
    drag(store, [0, 0], [2, 0]);
    expect(row(store, 0)).toBe("aaa.....");
    expect(getCell(activeLayer(store.getState().plate).grid, 0, 0).fg).toBe(5);
  });
});

describe("erase tool", () => {
  it("clears cells it crosses", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [5, 0]);
    store.setTool("erase");
    drag(store, [1, 0], [3, 0]);
    expect(row(store, 0)).toBe("a...aa..");
  });
});

describe("line tool", () => {
  it("draws only on release, not while dragging", () => {
    const store = setup();
    store.setTool("line");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(4, 0));
    expect(row(store, 0)).toBe("........");
    pointerUp(store, at(4, 0));
    expect(row(store, 0)).toBe("aaaaa...");
  });

  it("draws a diagonal", () => {
    const store = setup();
    store.setTool("line");
    drag(store, [0, 0], [3, 3]);
    expect([row(store, 0), row(store, 1), row(store, 2), row(store, 3)]).toEqual([
      "a.......",
      ".a......",
      "..a.....",
      "...a....",
    ]);
  });
});

describe("fill tool", () => {
  it("fills the contiguous region on press", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    expect(row(store, 0)).toBe("aaaa");
    expect(row(store, 1)).toBe("aaaa");
  });

  it("records one undo step", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    store.undo();
    expect(row(store, 0)).toBe("....");
  });
});

describe("dropper tool", () => {
  it("picks up the character and both colors", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 2, 1, { char: "z", fg: 6, bg: 7 });
    store.setTool("dropper");
    pointerDown(store, at(2, 1));
    expect(store.getState().brush).toEqual({ char: "z", fg: 6, bg: 7 });
  });

  it("picks up colors from an empty cell without clearing the character", () => {
    const store = setup();
    store.setTool("dropper");
    pointerDown(store, at(2, 1));
    expect(store.getState().brush.char).toBe("a");
    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
  });

  it("reads the composite, so it picks up the border", () => {
    const store = setup(8, 5);
    store.setBorder({ enabled: true, inset: { top: 1, right: 1, bottom: 1, left: 1 } });
    store.setTool("dropper");
    pointerDown(store, at(1, 1));
    expect(store.getState().brush.char).toBe("┌");
  });
});

describe("select tool", () => {
  it("selects a dragged rectangle", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [1, 1], [3, 2]);
    expect(store.getState().selection!.bounds).toEqual({ x: 1, y: 1, width: 3, height: 2 });
  });

  it("adds with shift and subtracts with alt", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [1, 0]);
    drag(store, [4, 0], [5, 0], { shiftKey: true });
    expect(store.getState().selection!.bounds).toEqual({ x: 0, y: 0, width: 6, height: 1 });
    drag(store, [0, 0], [1, 0], { altKey: true });
    expect(store.getState().selection!.bounds).toEqual({ x: 4, y: 0, width: 2, height: 1 });
  });

  it("clears the selection when a subtract empties it", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [1, 0]);
    drag(store, [0, 0], [1, 0], { altKey: true });
    expect(store.getState().selection).toBeNull();
  });
});

describe("lasso tool", () => {
  it("selects the traced shape", () => {
    const store = setup();
    store.setTool("lasso");
    pointerDown(store, at(1, 1));
    pointerMove(store, at(3, 1));
    pointerMove(store, at(3, 2));
    pointerMove(store, at(1, 2));
    pointerUp(store, at(1, 2));
    const selection = store.getState().selection!;
    expect(selection.bounds).toEqual({ x: 1, y: 1, width: 3, height: 2 });
  });

  it("ignores a trace too short to enclose anything", () => {
    const store = setup();
    store.setTool("lasso");
    pointerDown(store, at(1, 1));
    pointerUp(store, at(1, 1));
    expect(store.getState().selection).toBeNull();
  });
});

describe("moving a selection", () => {
  function withSelection(): EditorStore {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    return store;
  }

  it("moves the cells and leaves a hole behind", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0]);
    expect(row(store, 0)).toBe("...aaa..");
  });

  it("carries the selection along with the cells", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0]);
    expect(store.getState().selection!.bounds).toEqual({ x: 3, y: 0, width: 3, height: 1 });
  });

  it("commits as one undo step that restores the original position", () => {
    const store = withSelection();
    const before = store.getState().history.entries.length;
    drag(store, [1, 0], [4, 0]);
    expect(store.getState().history.entries).toHaveLength(before + 1);
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("moves across rows", () => {
    const store = withSelection();
    drag(store, [1, 0], [1, 2]);
    expect(row(store, 0)).toBe("........");
    expect(row(store, 2)).toBe("aaa.....");
  });

  it("starts a new selection instead of moving when shift is held", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0], { shiftKey: true });
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("does not move when the press lands outside the selection", () => {
    const store = withSelection();
    drag(store, [5, 0], [6, 0]);
    expect(row(store, 0)).toBe("aaa.....");
    expect(store.getState().selection!.bounds).toEqual({ x: 5, y: 0, width: 2, height: 1 });
  });
});

describe("crop tool", () => {
  it("keeps the rectangle up after release, then crops on confirm", () => {
    const store = setup();
    store.setTool("crop");
    drag(store, [1, 1], [4, 2]);
    expect(store.getState().drag?.kind).toBe("crop");
    expect(store.getState().plate.width).toBe(8);

    expect(commitCrop(store)).toBe(true);
    expect(store.getState().plate.width).toBe(4);
    expect(store.getState().plate.height).toBe(2);
  });

  it("reports nothing to confirm when no crop is pending", () => {
    expect(commitCrop(setup())).toBe(false);
  });
});

describe("panning", () => {
  it("pans with space held, whatever the tool", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(0, 0, { spaceKey: true }));
    pointerMove(store, at(3, 2, { spaceKey: true }));
    expect(store.getState().viewport.offsetX).toBe(30);
    expect(store.getState().viewport.offsetY).toBe(20);
    pointerUp(store, at(3, 2, { spaceKey: true }));
    expect(row(store, 0)).toBe("........");
  });

  it("pans with the middle button", () => {
    const store = setup();
    pointerDown(store, at(0, 0, { button: 1 }));
    pointerMove(store, at(1, 0, { button: 1 }));
    expect(store.getState().viewport.offsetX).toBe(10);
  });
});

describe("cancelDrag", () => {
  it("abandons an in-progress stroke without recording it", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(3, 0));
    cancelDrag(store);
    expect(store.getState().drag).toBeNull();
    expect(store.getState().history.entries).toHaveLength(0);
  });

  it("does nothing when no drag is in progress", () => {
    const store = setup();
    cancelDrag(store);
    expect(store.getState().drag).toBeNull();
  });
});

describe("wide glyphs", () => {
  it("paints a wide brush across both columns", () => {
    const store = setup();
    store.setTool("brush");
    store.setBrushChar("漢");
    pointerDown(store, at(1, 0));
    pointerUp(store, at(1, 0));
    expect(row(store, 0)).toBe(".漢>.....");
  });

  it("refuses a wide brush in the last column", () => {
    const store = setup();
    store.setTool("brush");
    store.setBrushChar("漢");
    pointerDown(store, at(7, 0));
    pointerUp(store, at(7, 0));
    expect(row(store, 0)).toBe("........");
  });

  it("moves a wide glyph whole", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 0, 0, {
      char: "漢",
      fg: 1,
      bg: COLOR_INHERIT,
    });
    store.setTool("select");
    drag(store, [0, 0], [1, 0]);
    drag(store, [0, 0], [3, 0]);
    expect(row(store, 0)).toBe("...漢>...");
  });
});

describe("current character", () => {
  it("starts loaded, so the brush paints something on a fresh plate", () => {
    const store = new EditorStore({ storage: null });
    expect(store.getState().brush.char).not.toBe("");
  });

  it("follows the last character typed", () => {
    const store = setup();
    store.setCursor(0, 0);
    store.typeText("xy");
    expect(store.getState().brush.char).toBe("y");
  });

  it("follows a hotkey binding", () => {
    const store = setup();
    store.setHotkeySets([createHotkeySet("t", ["─"])]);
    store.setCursor(0, 0);
    store.pressHotkey(0);
    expect(store.getState().brush.char).toBe("─");
  });

  it("is not cleared by a newline", () => {
    const store = setup();
    store.setBrushChar("z");
    store.setCursor(0, 0);
    store.typeText("a\n");
    expect(store.getState().brush.char).toBe("a");
  });
});

describe("double-width brush strokes", () => {
  it("lays a continuous run rather than leaving only the last glyph", () => {
    const store = setup(12, 1);
    store.setTool("brush");
    store.setBrushChar("🌊");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(8, 0));
    pointerUp(store, at(8, 0));
    expect(row(store, 0)).toBe("🌊>🌊>🌊>🌊>🌊>..");
  });

  it("restarts the stride when the stroke changes row", () => {
    const store = setup(6, 2);
    store.setTool("brush");
    store.setBrushChar("🌊");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(0, 1));
    pointerUp(store, at(0, 1));
    expect(row(store, 0)).toBe("🌊>....");
    expect(row(store, 1)).toBe("🌊>....");
  });
});

describe("hover coordinates", () => {
  it("tracks the cell under the pointer", () => {
    const store = setup();
    pointerMove(store, at(3, 2));
    expect(store.getState().hover).toEqual({ x: 3, y: 2 });
  });

  it("drops a position that a crop has put out of bounds", () => {
    const store = setup(8, 4);
    store.setHover({ x: 7, y: 3 });
    store.crop({ x: 0, y: 0, width: 2, height: 2 });
    expect(store.getState().hover).toBeNull();
  });

  it("drops a position that a resize has put out of bounds", () => {
    const store = setup(8, 4);
    store.setHover({ x: 7, y: 3 });
    store.resize(2, 2);
    expect(store.getState().hover).toBeNull();
  });

  it("clamps the cursor into the cropped plate", () => {
    const store = setup(8, 4);
    store.setCursor(7, 3);
    store.crop({ x: 0, y: 0, width: 3, height: 2 });
    expect(store.getState().cursor).toEqual({ x: 2, y: 1 });
  });
});
