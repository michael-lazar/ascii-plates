import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { ATTR_ITALIC, EMPTY, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { createHotkeySet } from "@/core/hotkeys";
import { resetLayerIds } from "@/core/layer";
import { activeLayer } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { createSpline, type Spline, splinePoint } from "@/core/spline";
import {
  cancelDrag,
  canvasPointer,
  commitCrop,
  holdShapeKeys,
  type PointerInfo,
  pointerDown,
  pointerMove,
  pointerUp,
  splineDoubleClick,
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
    // Half as wide as it is tall, which is about what every monospace font
    // measures and what the shape tools square a drag against.
    metrics: {
      cellWidth: 10,
      cellHeight: 20,
      baseline: 16,
      fontSize: 20,
      fontString: "20px monospace",
      drawBlocks: false,
    },
    ...overrides,
  };
}

function setup(width = 8, height = 4): EditorStore {
  const store = new EditorStore({ storage: null });
  store.newDocument(width, height);
  store.setBorderStyle(BORDER_NONE_ID);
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

  it("paints nothing for a press beside the canvas", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(-3, 1));
    pointerUp(store, at(-3, 1));
    expect(row(store, 1)).toBe("........");
    expect(store.canUndo).toBe(false);
  });

  it("starts a stroke from beside the canvas where it crosses onto it", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [-3, 1], [2, 1]);
    expect(row(store, 1)).toBe("aaa.....");
  });

  it("leaves the edge alone when a stroke goes off the canvas", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(6, 0));
    pointerMove(store, at(12, 0));
    pointerMove(store, at(12, 3));
    pointerUp(store, at(12, 3));
    expect(row(store, 0)).toBe("......aa");
    expect(row(store, 3)).toBe("........");
  });

  it("shows the stroke in the composited plate while it is still being drawn", () => {
    const store = setup();
    store.setTool("brush");
    store.composited();
    pointerDown(store, at(0, 0));
    expect(getCell(store.composited(), 0, 0).char).toBe("a");
    pointerMove(store, at(3, 0));
    expect(getCell(store.composited(), 3, 0).char).toBe("a");
  });

  it("does not mark the document dirty for a stroke that changes nothing", () => {
    const store = setup();
    store.set({ dirty: false });
    store.setTool("erase");
    drag(store, [0, 2], [3, 2]);
    expect(store.getState().dirty).toBe(false);
  });

  it("erases only the parts the Erase tool's Affects asks for", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("erase");
    store.setEraseApply({ char: false, fg: false });
    drag(store, [0, 0], [2, 0]);
    const grid = activeLayer(store.getState().plate).grid;
    expect(row(store, 0)).toBe("aaa.....");
    expect(getCell(grid, 1, 0)).toEqual({ char: "a", fg: 1, bg: COLOR_INHERIT });
  });

  it("keeps a right-drag erase whole, whatever the Erase tool is set to", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setEraseApply({ char: false, fg: false });
    pointerDown(store, at(0, 0, { button: 2 }));
    pointerMove(store, at(2, 0, { button: 2 }));
    pointerUp(store, at(2, 0, { button: 2 }));
    expect(row(store, 0)).toBe("........");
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

  it("stamps only the clicked cell on a shift-click", () => {
    const store = setup();
    store.setTool("brush");
    store.setCursor(0, 0);
    pointerDown(store, at(4, 0, { shiftKey: true }));
    pointerUp(store, at(4, 0, { shiftKey: true }));
    expect(row(store, 0)).toBe("....a...");
  });

  it("erases on the right button", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [3, 0]);
    drag(store, [1, 0], [2, 0], { button: 2 });
    expect(row(store, 0)).toBe("a..a....");
  });

  it("leaves the plate alone for the Back and Forward buttons", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [3, 0], { button: 3 });
    drag(store, [0, 1], [3, 1], { button: 4 });
    expect(row(store, 0)).toBe("........");
    expect(row(store, 1)).toBe("........");
    expect(store.getState().history.entries).toHaveLength(0);
  });

  it("leaves a block in hand for the Back and Forward buttons", () => {
    const store = setup();
    store.setCursor(1, 1);
    store.pasteText("bb");
    pointerDown(store, at(6, 3, { button: 3 }));
    pointerUp(store, at(6, 3, { button: 3 }));
    expect(store.getState().floating).not.toBeNull();
    expect(store.getState().tool).toBe("select");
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

describe("a Shift-press with the brush", () => {
  it("draws a straight stroke on from where the last one ended", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(1, 0));
    pointerUp(store, at(1, 0));
    pointerDown(store, at(5, 0, { shiftKey: true }));
    pointerUp(store, at(5, 0, { shiftKey: true }));
    expect(row(store, 0)).toBe(".aaaaa..");
  });

  it("paints just the cell when there is no stroke to carry on from", () => {
    const store = setup();
    store.setTool("brush");
    pointerDown(store, at(5, 0, { shiftKey: true }));
    pointerUp(store, at(5, 0, { shiftKey: true }));
    expect(row(store, 0)).toBe(".....a..");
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
  it("snaps across, down, or to a stair of whole cells a row with Shift", () => {
    const shift = { shiftKey: true };
    function line(from: [number, number], to: [number, number]): string[] {
      const store = setup();
      store.setTool("line");
      drag(store, from, to, shift);
      return [0, 1, 2, 3].map((y) => row(store, y));
    }
    // Cells are 10 wide and 20 tall, as the helper measures them.
    expect(line([0, 1], [20, 2])[1]).toBe("aaaaaaaa");
    expect(line([2, 0], [3, 9])).toEqual(["..a.....", "..a.....", "..a.....", "..a....."]);
    expect(line([0, 0], [3, 3])).toEqual(["a.......", ".a......", "..a.....", "...a...."]);
    // Two a row is 45 degrees on screen, and every run is the same.
    expect(line([0, 0], [6, 3])).toEqual(["aa......", "..aa....", "....aa..", "......aa"]);
    expect(line([0, 0], [6, 2])).toEqual(["aaa.....", "...aaa..", "......aa", "........"]);
    // Leftwards and up, from the other corner.
    expect(line([7, 3], [1, 0])).toEqual(["aa......", "..aa....", "....aa..", "......aa"]);
  });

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

describe("tool size", () => {
  /** Every row of the active layer, so a stroke can be read as a picture. */
  function rows(store: EditorStore): string[] {
    const grid = activeLayer(store.getState().plate).grid;
    return Array.from({ length: grid.height }, (_, y) => row(store, y));
  }

  it("paints a block rather than a cell when the nib is widened", () => {
    const store = setup(7, 5);
    store.setTool("brush");
    store.setNib({ shape: "square", size: 3 });

    pointerDown(store, at(3, 2));
    pointerUp(store, at(3, 2));
    // Five across and three down, centred on the pointer: about as wide on
    // screen as it is tall.
    expect(rows(store)).toEqual([".......", ".aaaaa.", ".aaaaa.", ".aaaaa.", "......."]);
  });

  it("thickens a line", () => {
    const store = setup(8, 3);
    store.setTool("line");
    store.setNib({ shape: "square", size: 2 });

    drag(store, [2, 1], [5, 1]);
    expect(rows(store)).toEqual(["........", ".aaaaaa.", "........"]);
  });

  it("thickens a shape's outline, centred on the edge it traced", () => {
    const store = setup(11, 9);
    store.setTool("box");
    store.setShapeStyle("outline");
    store.setNib({ shape: "square", size: 2 });

    drag(store, [2, 2], [8, 6]);
    expect(rows(store)).toEqual([
      "...........",
      "...........",
      ".aaaaaaaaa.",
      ".aaa...aaa.",
      ".aaa...aaa.",
      ".aaa...aaa.",
      ".aaaaaaaaa.",
      "...........",
      "...........",
    ]);
  });

  it("leaves a filled shape alone, which has no stroke to widen", () => {
    const store = setup(6, 4);
    store.setTool("box");
    store.setShapeStyle("fill");
    store.setNib({ shape: "square", size: 3 });

    drag(store, [2, 1], [3, 2]);
    expect(rows(store)).toEqual(["......", "..aa..", "..aa..", "......"]);
  });

  it("erases a block too", () => {
    const store = setup(6, 4);
    store.setTool("brush");
    drag(store, [0, 0], [5, 0]);
    drag(store, [0, 1], [5, 1]);
    store.setTool("erase");
    store.setNib({ shape: "square", size: 2 });

    pointerDown(store, at(2, 0));
    pointerUp(store, at(2, 0));
    expect(rows(store)).toEqual(["a...aa", "aaaaaa", "......", "......"]);
  });

  it("writes only what the plate will take", () => {
    const store = setup(4, 3);
    store.setTool("brush");
    store.setNib({ shape: "square", size: 3 });

    pointerDown(store, at(0, 0));
    pointerUp(store, at(0, 0));
    expect(rows(store)).toEqual(["aaa.", "aaa.", "...."]);
  });
});

/**
 * A brush loaded with a double-width glyph.
 *
 * The hard part is that a stroke is not one call. Every pointer move
 * widens to a whole block of cells, the block travels with the hand, and
 * a glyph that starts one column off the last one lands across its tail
 * -- which detaches it and leaves half a character behind. These are the
 * tests that the lattice holds the whole way through.
 */
describe("a wide brush", () => {
  /** Every row of the active layer, so a stroke can be read as a picture. */
  function rows(store: EditorStore): string[] {
    const grid = activeLayer(store.getState().plate).grid;
    return Array.from({ length: grid.height }, (_, y) => row(store, y));
  }

  /** A stroke reported a cell at a time, which is how a hand sends one. */
  function stroke(store: EditorStore, from: [number, number], to: [number, number]): void {
    pointerDown(store, at(from[0], from[1]));
    const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
    for (let step = 1; step <= steps; step++) {
      const ratio = step / steps;
      pointerMove(
        store,
        at(
          Math.round(from[0] + (to[0] - from[0]) * ratio),
          Math.round(from[1] + (to[1] - from[1]) * ratio),
        ),
      );
    }
    pointerUp(store, at(to[0], to[1]));
  }

  function wideSetup(width: number, height: number): EditorStore {
    const store = setup(width, height);
    store.setTool("brush");
    store.setBrushChar("\u6f22");
    return store;
  }

  it("lays an unbroken run of glyphs as the hand crosses the plate", () => {
    const store = wideSetup(12, 1);
    store.setNib({ shape: "square", size: 1 });

    stroke(store, [0, 0], [11, 0]);

    expect(rows(store)).toEqual(["\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>"]);
  });

  it("keeps a widened nib on one lattice rather than re-anchoring it each move", () => {
    const store = wideSetup(12, 3);
    store.setNib({ shape: "square", size: 2 });

    stroke(store, [0, 0], [7, 0]);

    // Every glyph stands whole. Before the lattice, each move re-anchored
    // the block a column along and tore the previous one in half.
    expect(rows(store)).toEqual([
      "\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>..",
      "\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>..",
      "............",
    ]);
  });

  it("holds the lattice across rows, so a diagonal stroke does not shear", () => {
    const store = wideSetup(10, 5);
    store.setNib({ shape: "square", size: 2 });

    stroke(store, [0, 0], [4, 4]);

    // Every glyph on the plate, wherever its row began, starts on the
    // same lattice: one parity, not one per row.
    const columns = rows(store).flatMap((line) =>
      [...line].flatMap((char, x) => (char === "\u6f22" ? [x] : [])),
    );
    expect(columns.length).toBeGreaterThan(4);
    expect(new Set(columns.map((x) => x % 2)).size).toBe(1);
  });

  it("leaves no orphaned half of a glyph anywhere it has been", () => {
    const store = wideSetup(12, 4);
    store.setNib({ shape: "square", size: 4 });

    // Out and back again, which is what used to unpick the trail.
    stroke(store, [2, 1], [9, 1]);
    stroke(store, [9, 2], [2, 2]);

    const grid = activeLayer(store.getState().plate).grid;
    let glyphs = 0;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const char = getCell(grid, x, y).char;
        // A continuation is only ever the second column of a glyph, and a
        // glyph always still has one. Either half alone is a torn one.
        if (char === WIDE_CONT) expect(getCell(grid, x - 1, y).char).toBe("\u6f22");
        if (char === "\u6f22") {
          expect(getCell(grid, x + 1, y).char).toBe(WIDE_CONT);
          glyphs++;
        }
      }
    }
    expect(glyphs).toBeGreaterThan(20);
  });

  it("dabs a square of whole glyphs, leaning an even one down and to the right", () => {
    const store = wideSetup(10, 4);
    store.setNib({ shape: "square", size: 2 });

    pointerDown(store, at(4, 1));
    pointerUp(store, at(4, 1));

    expect(rows(store)).toEqual([
      "..........",
      "....\u6f22>\u6f22>..",
      "....\u6f22>\u6f22>..",
      "..........",
    ]);
  });

  it("dabs the cross as a plus of five, one glyph thick", () => {
    const store = wideSetup(12, 5);
    store.setNib({ shape: "cross", size: 3 });

    pointerDown(store, at(5, 2));
    pointerUp(store, at(5, 2));

    expect(rows(store)).toEqual([
      "............",
      ".....\u6f22>.....",
      "...\u6f22>\u6f22>\u6f22>...",
      ".....\u6f22>.....",
      "............",
    ]);
  });

  it("keeps the cross odd at an even size, growing across first", () => {
    const store = wideSetup(12, 3);
    store.setNib({ shape: "cross", size: 2 });

    pointerDown(store, at(5, 1));
    pointerUp(store, at(5, 1));

    expect(rows(store)).toEqual(["............", "...\u6f22>\u6f22>\u6f22>...", "............"]);
  });

  it("dabs the circle with rounded rows, not a block", () => {
    const store = wideSetup(14, 7);
    store.setNib({ shape: "circle", size: 5 });

    pointerDown(store, at(6, 3));
    pointerUp(store, at(6, 3));

    expect(rows(store)).toEqual([
      "..............",
      "....\u6f22>\u6f22>\u6f22>....",
      "..\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>..",
      "..\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>..",
      "..\u6f22>\u6f22>\u6f22>\u6f22>\u6f22>..",
      "....\u6f22>\u6f22>\u6f22>....",
      "..............",
    ]);
  });

  it("erases in columns, whatever glyph the brush holds", () => {
    const store = setup(8, 1);
    store.setTool("brush");
    drag(store, [0, 0], [7, 0]);
    store.setBrushChar("\u6f22");
    store.setTool("erase");
    store.setNib({ shape: "square", size: 2 });

    pointerDown(store, at(3, 0));
    pointerUp(store, at(3, 0));
    expect(rows(store)).toEqual(["aa...aaa"]);
  });
});

describe("recent characters", () => {
  it("records the brush after a stroke that painted something", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    expect(store.getState().prefs.recentChars).toEqual(["a"]);
  });

  it("records nothing for a stroke that could not write", () => {
    const store = setup();
    store.setTool("brush");
    const layer = activeLayer(store.getState().plate);
    store.setLayerLocked(layer.id, true);

    drag(store, [0, 0], [2, 0]);
    expect(store.getState().prefs.recentChars).toEqual([]);
  });

  it("records nothing for an erase, which places no character", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setBrushChar("z");
    store.setTool("erase");

    drag(store, [0, 0], [2, 0]);
    expect(store.getState().prefs.recentChars).toEqual(["a"]);
  });

  it("records nothing for a stroke that only changes colour", () => {
    const store = setup();
    store.setTool("brush");
    store.setApply({ char: false });

    drag(store, [0, 0], [2, 0]);
    expect(store.getState().prefs.recentChars).toEqual([]);
  });

  it("records every character a typed run actually placed", () => {
    const store = setup();
    store.setCursor(0, 0);
    store.typeText("abc");
    // Newest first, which is the order that decides what falls off the end.
    expect(store.getState().prefs.recentChars).toEqual(["c", "b", "a"]);
  });
});

describe("box and ellipse tools", () => {
  /** Every row of the active layer, so a shape can be read as a picture. */
  function rows(store: EditorStore): string[] {
    const grid = activeLayer(store.getState().plate).grid;
    return Array.from({ length: grid.height }, (_, y) => row(store, y));
  }

  it("draws only on release, not while dragging", () => {
    const store = setup(6, 4);
    store.setTool("box");
    store.setShapeStyle("outline");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(4, 3));
    expect(rows(store)).toEqual(["......", "......", "......", "......"]);
    pointerUp(store, at(4, 3));
    expect(rows(store)).toEqual(["aaaaa.", "a...a.", "a...a.", "aaaaa."]);
  });

  it("fills the box when the style says so", () => {
    const store = setup(6, 3);
    store.setTool("box");
    store.setShapeStyle("fill");
    drag(store, [1, 0], [3, 2]);
    expect(rows(store)).toEqual([".aaa..", ".aaa..", ".aaa.."]);
  });

  it("draws an ellipse corner to corner, whichever way the drag went", () => {
    const ring = [".aaaaa.", "a.....a", "a.....a", "a.....a", ".aaaaa."];
    for (const [from, to] of [
      [
        [0, 0],
        [6, 4],
      ],
      [
        [6, 4],
        [0, 0],
      ],
    ] as const) {
      const store = setup(7, 5);
      store.setTool("ellipse");
      store.setShapeStyle("outline");
      drag(store, [...from], [...to]);
      expect(rows(store)).toEqual(ring);
    }
  });

  it("draws from the middle with Alt held once the drag has begun", () => {
    for (const tool of ["box", "ellipse"] as const) {
      const store = setup(7, 5);
      store.setTool(tool);
      store.setShapeStyle("outline");
      pointerDown(store, at(3, 2));
      pointerMove(store, at(6, 4, { altKey: true }));
      pointerUp(store, at(6, 4, { altKey: true }));
      const end = tool === "box" ? "aaaaaaa" : ".aaaaa.";
      expect(rows(store)).toEqual([end, "a.....a", "a.....a", "a.....a", end]);
    }
  });

  it("still picks up the cell with Alt held before the press", () => {
    const store = setup(7, 5);
    store.setTool("ellipse");
    pointerDown(store, at(3, 2, { altKey: true }));
    expect(store.getState().drag).toBeNull();
  });

  it("takes Shift and Alt while the pointer is still", () => {
    const store = setup(7, 5);
    store.setTool("ellipse");
    pointerDown(store, at(3, 2));
    pointerMove(store, at(5, 3));
    holdShapeKeys(store, { shift: true, alt: true });
    expect(store.getState().drag).toMatchObject({ square: true, centered: true });
    holdShapeKeys(store, { shift: false, alt: false });
    expect(store.getState().drag).toMatchObject({ square: false, centered: false });
  });

  it("squares the box off to the eye, not to the cell count", () => {
    const store = setup(8, 8);
    store.setTool("box");
    store.setShapeStyle("fill");
    // Eight columns of travel is four cell heights across, so the square
    // is four rows tall. Eight rows would draw a tall rectangle.
    drag(store, [0, 0], [7, 1], { shiftKey: true });
    expect(rows(store)).toEqual([
      "aaaaaaaa",
      "aaaaaaaa",
      "aaaaaaaa",
      "aaaaaaaa",
      "........",
      "........",
      "........",
      "........",
    ]);
  });

  it("keeps growing when the drag leaves the plate", () => {
    const store = setup(6, 4);
    store.setTool("box");
    store.setShapeStyle("outline");
    // Released well past the bottom-right corner: the shape is bigger than
    // the canvas, and what lands is the part of it that is on the canvas.
    drag(store, [1, 1], [40, 30]);
    expect(rows(store)).toEqual(["......", ".aaaaa", ".a....", ".a...."]);
  });

  it("draws the arc of a circle that is mostly off the plate", () => {
    const store = setup(8, 4);
    store.setTool("ellipse");
    store.setShapeStyle("outline");
    // From a corner up and left of the plate to one far below it: what
    // crosses the canvas is the shoulder of a shape far bigger than it.
    drag(store, [-8, 1], [8, 27]);
    expect(rows(store)).toEqual(["........", "aaa.....", "...a....", "....a..."]);
  });

  it("erases on the right button instead of drawing", () => {
    const store = setup(6, 3);
    store.setTool("box");
    store.setShapeStyle("fill");
    drag(store, [0, 0], [5, 2]);

    drag(store, [1, 0], [3, 2], { button: 2 });
    expect(rows(store)).toEqual(["a...aa", "a...aa", "a...aa"]);
  });

  it("records one undo step for the whole shape", () => {
    const store = setup(6, 3);
    store.setTool("box");
    drag(store, [0, 0], [5, 2]);
    store.undo();
    expect(rows(store)).toEqual(["......", "......", "......"]);
  });

  it("leaves nothing behind when the drag is cancelled", () => {
    const store = setup(6, 3);
    store.setTool("box");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(5, 2));
    cancelDrag(store);
    expect(store.getState().drag).toBeNull();
    expect(rows(store)).toEqual(["......", "......", "......"]);
  });
});

describe("stamp tool", () => {
  /** Write a row of characters into the active layer, wide ones taking two columns. */
  function put(store: EditorStore, x: number, y: number, chars: string[]): void {
    const grid = activeLayer(store.getState().plate).grid;
    let col = x;
    for (const char of chars) {
      setCell(grid, col, y, { char, fg: 1, bg: 2 });
      col += char === "漢" ? 2 : 1;
    }
  }

  function click(store: EditorStore, x: number, y: number, info: Partial<PointerInfo> = {}) {
    pointerDown(store, at(x, y, info));
    pointerUp(store, at(x, y, info));
  }

  it("picks up the cell clicked, and stamps it where it is clicked next", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x"]);
    store.setTool("stamp");
    click(store, 0, 0);
    expect(store.getState().stamp?.width).toBe(1);
    click(store, 4, 1);
    expect(row(store, 0)).toBe("x.......");
    expect(row(store, 1)).toBe("....x...");
    expect(store.undoLabel).toBe("Stamp");
  });

  it("picks up the whole of a wide glyph from either half", () => {
    const store = setup(8, 2);
    put(store, 2, 0, ["漢"]);
    store.setTool("stamp");
    click(store, 3, 0);
    expect(store.getState().stamp?.width).toBe(2);
    click(store, 5, 1);
    expect(row(store, 1)).toBe(".....漢>.");
  });

  it("takes exactly the box dragged, leaving a wide glyph the edge cuts through", () => {
    const store = setup(8, 3);
    put(store, 0, 0, ["漢", "b"]);
    put(store, 0, 1, ["c", "d", "e"]);
    store.setTool("stamp");
    // Columns 1 and 2: the right half of 漢 on the top row, which is left out.
    drag(store, [1, 0], [2, 1]);
    const stamp = store.getState().stamp!;
    expect(stamp.width).toBe(2);
    expect(stamp.height).toBe(2);
    // Held by its middle, leaning down and right: with no middle to a
    // 2 × 2 block, the pointer is on its top-left cell.
    click(store, 4, 1);
    expect(row(store, 1)).toBe("cde..b..");
    expect(row(store, 2)).toBe("....de..");
  });

  it("will not pick up a cell that shows nothing with a click", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x"]);
    store.setTool("stamp");
    click(store, 3, 0);
    expect(store.getState().stamp).toBeNull();
    expect(store.getState().message).toBe("Nothing to pick up");
    // Nor cut one: nothing lifts and no step is made.
    click(store, 3, 0, { altKey: true });
    expect(store.getState().floating).toBeNull();
    expect(store.canUndo).toBe(false);
    // With a stamp loaded, a refused Alt-click keeps it.
    click(store, 0, 0);
    click(store, 3, 1, { altKey: true });
    expect(store.getState().stamp?.width).toBe(1);
    click(store, 5, 1);
    expect(row(store, 1)).toBe(".....x..");
  });

  it("picks up a space with a background, which shows a color", () => {
    const store = setup(8, 2);
    setCell(activeLayer(store.getState().plate).grid, 2, 0, { char: " ", fg: 1, bg: 4 });
    store.setTool("stamp");
    click(store, 2, 0);
    expect(store.getState().stamp?.width).toBe(1);
  });

  it("takes a drag over cells that show nothing", () => {
    const store = setup(8, 2);
    store.setTool("stamp");
    drag(store, [2, 0], [3, 1]);
    expect(store.getState().stamp?.width).toBe(2);
    expect(store.getState().stamp?.height).toBe(2);
  });

  it("holds a block by its middle", () => {
    const store = setup(8, 4);
    put(store, 0, 0, ["a", "b", "c"]);
    store.setTool("stamp");
    drag(store, [0, 0], [2, 0]);
    click(store, 5, 2);
    expect(row(store, 2)).toBe("....abc.");
  });

  it("tiles a block along a drag rather than smearing it", () => {
    const store = setup(12, 2);
    put(store, 0, 0, ["a", "b"]);
    store.setTool("stamp");
    drag(store, [0, 0], [1, 0]);
    pointerDown(store, at(2, 1));
    pointerMove(store, at(3, 1));
    pointerMove(store, at(7, 1));
    pointerUp(store, at(7, 1));
    expect(row(store, 1)).toBe("..ababab....");
    expect(store.undoLabel).toBe("Stamp");
  });

  it("cuts with Alt, carries the cells, and sets them down as one step", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x"]);
    store.setTool("stamp");
    click(store, 0, 0, { altKey: true });
    expect(row(store, 0)).toBe("........");
    expect(store.getState().floating?.stamp).toBe(true);
    pointerMove(store, at(5, 1));
    click(store, 5, 1);
    expect(row(store, 1)).toBe(".....x..");
    expect(store.getState().floating).toBeNull();
    // Set down, the stamp is empty: the next click picks up again.
    expect(store.getState().stamp).toBeNull();
    expect(store.undoLabel).toBe("Move cells");
    store.undo();
    expect(row(store, 0)).toBe("x.......");
    expect(row(store, 1)).toBe("........");
  });

  it("shows a cut glyph set down where it came from", () => {
    // Cut and set down on its own cells, the step comes to nothing and
    // is not recorded, but the composite made while it was in hand had
    // it gone, and the canvas and the Dropper went on reading that.
    for (const half of [2, 3]) {
      const store = setup(8, 2);
      put(store, 2, 0, ["漢"]);
      store.setTool("stamp");
      store.setStampPick("cut");
      click(store, half, 0);
      expect(getCell(store.composited(), 2, 0).char).toBe(EMPTY);
      click(store, 2, 0);
      expect(row(store, 0)).toBe("..漢>....");
      expect(getCell(store.composited(), 2, 0).char).toBe("漢");
      expect(store.canUndo).toBe(false);
    }
  });

  it("cuts without Alt when the switch says Cut, and copies with it", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x"]);
    store.setTool("stamp");
    store.setStampPick("cut");
    click(store, 0, 0, { altKey: true });
    expect(store.getState().stamp?.width).toBe(1);
    expect(row(store, 0)).toBe("x.......");
    store.clearStamp();
    click(store, 0, 0);
    expect(store.getState().floating?.stamp).toBe(true);
  });

  it("puts cut cells back on Esc's command, and on Undo", () => {
    for (const back of [(s: EditorStore) => s.clearStamp(), (s: EditorStore) => s.undo()]) {
      const store = setup(8, 2);
      put(store, 0, 0, ["x"]);
      store.setTool("stamp");
      click(store, 0, 0, { altKey: true });
      back(store);
      expect(row(store, 0)).toBe("x.......");
      expect(store.getState().floating).toBeNull();
      expect(store.canUndo).toBe(false);
    }
  });

  it("puts cut cells back when another tool is picked up", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x"]);
    store.setTool("stamp");
    click(store, 0, 0, { altKey: true });
    pointerMove(store, at(4, 1));
    store.setTool("brush");
    expect(row(store, 0)).toBe("x.......");
    expect(row(store, 1)).toBe("........");
  });

  it("picks up afresh with Alt while loaded, and empties on clear", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x", "y"]);
    store.setTool("stamp");
    click(store, 0, 0);
    store.setStampPick("cut");
    // Alt flips Cut back to Copy.
    click(store, 1, 0, { altKey: true });
    expect(row(store, 0)).toBe("xy......");
    click(store, 3, 1);
    expect(row(store, 1)).toBe("...y....");
    store.clearStamp();
    expect(store.getState().stamp).toBeNull();
  });

  it("lays a character from the panel once on Cut, and again and again on Copy", () => {
    for (const [pick, rows] of [
      ["cut", ["*.......", "........"]],
      ["copy", ["*.......", "...*...."]],
    ] as const) {
      const store = setup(8, 2);
      store.setTool("stamp");
      store.setStampPick(pick);
      store.chooseBrushChar("*");
      click(store, 0, 0);
      expect(store.getState().stamp === null).toBe(pick === "cut");
      // Empty again, so on Cut the next click picks up rather than lays.
      click(store, 3, 1);
      expect([row(store, 0), row(store, 1)]).toEqual(rows);
    }
  });

  it("erases with the right button", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["x", "y"]);
    store.setTool("stamp");
    click(store, 1, 0, { button: 2 });
    expect(row(store, 0)).toBe("x.......");
    expect(store.getState().stamp).toBeNull();
  });

  it("lands by the paste mode", () => {
    const store = setup(8, 2);
    put(store, 0, 0, ["a"]);
    put(store, 2, 1, ["z"]);
    store.setTool("stamp");
    drag(store, [0, 0], [1, 0]);
    store.setPasteMode("over");
    click(store, 1, 1);
    expect(row(store, 1)).toBe(".a......");
    store.setPasteMode("transparent");
    put(store, 5, 1, ["z"]);
    click(store, 4, 1);
    expect(row(store, 1)).toBe(".a..az..");
  });

  it("is loaded with one character from a function key or the picker", () => {
    const store = setup(8, 2);
    store.setTool("stamp");
    store.chooseBrushChar("q");
    expect(store.getState().tool).toBe("stamp");
    click(store, 2, 1);
    expect(row(store, 1)).toBe("..q.....");
  });
});

describe("fill tool", () => {
  /** A press and a release in the one cell. */
  function click(store: EditorStore, x: number, y: number): void {
    pointerDown(store, at(x, y));
    pointerUp(store, at(x, y));
  }

  it("shows the region on press and fills it on release", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    const drag = store.getState().drag;
    expect(drag?.kind === "fill" && drag.plan?.region).toHaveLength(8);
    expect(row(store, 0)).toBe("....");

    pointerUp(store, at(0, 0));
    expect(row(store, 0)).toBe("aaaa");
    expect(row(store, 1)).toBe("aaaa");
  });

  it("makes the fill the press planned rather than working it out again", () => {
    const store = setup(4, 1);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    const drag = store.getState().drag!;
    if (drag.kind !== "fill" || !drag.plan) throw new Error("no plan");
    // A plan that only the press could have made, to tell the two apart.
    const plan = { ...drag.plan, spots: drag.plan.spots.slice(0, 2) };
    store.set({ drag: { ...drag, plan } });

    pointerUp(store, at(0, 0));
    expect(row(store, 0)).toBe("aa..");
  });

  it("works the fill out again when the brush changed during the press", () => {
    const store = setup(4, 1);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    store.setBrushChar("b");
    pointerUp(store, at(0, 0));
    expect(row(store, 0)).toBe("bbbb");
  });

  it("fills from where it was pressed when let go elsewhere in the region", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(3, 1));
    pointerUp(store, at(3, 1));
    expect(row(store, 0)).toBe("aaaa");
  });

  it("fills nothing when the press slides out of the region first", () => {
    const store = setup(5, 1);
    setCell(activeLayer(store.getState().plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(2, 0));
    const drag = store.getState().drag;
    expect(drag?.kind === "fill" && drag.inside).toBe(false);
    pointerUp(store, at(2, 0));
    expect(row(store, 0)).toBe("..#..");
  });

  it("fills after all when the press slides back in before release", () => {
    const store = setup(5, 1);
    setCell(activeLayer(store.getState().plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(2, 0));
    pointerMove(store, at(1, 0));
    pointerUp(store, at(1, 0));
    expect(row(store, 0)).toBe("aa#..");
  });

  it("fills nothing for a press beside the canvas", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    click(store, 5, 0);
    expect(row(store, 0)).toBe("....");
  });

  it("fills nothing when the press is cancelled", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    cancelDrag(store);
    expect(store.getState().drag).toBeNull();
    expect(row(store, 0)).toBe("....");
  });

  it("records one undo step", () => {
    const store = setup(4, 2);
    store.setTool("fill");
    click(store, 0, 0);
    expect(row(store, 0)).toBe("aaaa");
    store.undo();
    expect(row(store, 0)).toBe("....");
  });

  it("fills every matching cell on the layer when Reach is Layer", () => {
    const store = setup(5, 1);
    setCell(activeLayer(store.getState().plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    store.setTool("fill");
    store.setFillContiguous(false);
    click(store, 0, 0);
    expect(row(store, 0)).toBe("aa#aa");
  });
});

describe("a hidden or locked layer", () => {
  function onLayer(state: "hidden" | "locked"): EditorStore {
    const store = setup();
    const id = store.getState().plate.activeLayerId;
    store.renameLayer(id, "Sky");
    if (state === "hidden") store.setLayerVisible(id, false);
    else store.setLayerLocked(id, true);
    return store;
  }

  it("refuses the painting tools, and says why", () => {
    for (const tool of ["brush", "line", "box", "fill"] as const) {
      const store = onLayer("hidden");
      store.setTool(tool);
      drag(store, [0, 0], [3, 2]);
      expect(row(store, 0)).toBe("........");
      expect(store.getState().message).toBe("Layer “Sky” is hidden. Show it to paint on it.");
    }
  });

  it("refuses typing, deleting and pasting", () => {
    const store = onLayer("locked");
    store.setTool("type");
    store.typeText("ab");
    expect(row(store, 0)).toBe("........");
    expect(store.getState().message).toBe("Layer “Sky” is locked. Unlock it to paint on it.");

    store.setClipboard(activeLayer(store.getState().plate).grid);
    store.paste();
    expect(store.getState().floating).toBeNull();
  });

  it("refuses moving a selection off it", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 1, 0, { char: "#", fg: 1, bg: 2 });
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    store.setLayerVisible(store.getState().plate.activeLayerId, false);
    drag(store, [1, 0], [4, 1]);
    expect(row(store, 0)).toBe(".#......");
    expect(store.getState().floating).toBeNull();
  });

  it("still lets Alt-click pick up a cell", () => {
    const store = onLayer("hidden");
    store.setTool("brush");
    pointerDown(store, at(0, 0, { altKey: true }));
    expect(store.getState().message).toBe("");
  });
});

describe("Alt with a painting tool", () => {
  it("picks up the cell under the pointer and keeps the tool", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 3, 1, { char: "#", fg: 5, bg: 6 });
    for (const tool of ["brush", "line", "box", "fill"] as const) {
      store.setTool(tool);
      store.setBrushChar("a");
      pointerDown(store, at(3, 1, { altKey: true }));
      pointerUp(store, at(3, 1, { altKey: true }));
      expect(store.getState().brush.char).toBe("#");
      expect(store.getState().brush.fg).toBe(5);
      expect(store.getState().tool).toBe(tool);
      expect(store.canUndo).toBe(false);
    }
  });
});

describe("dropper tool", () => {
  it("picks up the character and both colors", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 2, 1, { char: "z", fg: 6, bg: 7 });
    store.setTool("dropper");
    pointerDown(store, at(2, 1));
    expect(store.getState().brush).toEqual({ char: "z", fg: 6, bg: 7, attrs: 0 });
  });

  it("picks up the cell's attributes, plain included", () => {
    const store = setup();
    const grid = activeLayer(store.getState().plate).grid;
    setCell(grid, 2, 1, { char: "z", fg: 6, bg: 7, attrs: ATTR_ITALIC });
    setCell(grid, 3, 1, { char: "y", fg: 6, bg: 7 });
    store.setTool("dropper");
    pointerDown(store, at(2, 1));
    expect(store.getState().brush.attrs).toBe(ATTR_ITALIC);

    pointerDown(store, at(3, 1));
    expect(store.getState().brush.attrs).toBe(0);
  });

  it("picks up the attributes alone, keeping the brush's character", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 2, 1, {
      char: "z",
      fg: 6,
      bg: 7,
      attrs: ATTR_ITALIC,
    });
    store.setTool("dropper");
    store.setPickApply({ char: false, fg: false, bg: false });
    const before = store.getState().brush;
    pointerDown(store, at(2, 1));
    expect(store.getState().brush).toEqual({ ...before, attrs: ATTR_ITALIC });
  });

  it("picks up colors from an empty cell without clearing the character", () => {
    const store = setup();
    store.setTool("dropper");
    pointerDown(store, at(2, 1));
    expect(store.getState().brush.char).toBe("a");
    expect(store.getState().brush.fg).toBe(COLOR_DEFAULT);
  });

  it("picks up only the parts Picks asks for", () => {
    const store = setup();
    // Both cells before the first sample: the composite is cached by
    // revision, and a raw grid write does not bump it.
    setCell(activeLayer(store.getState().plate).grid, 2, 1, { char: "z", fg: 6, bg: 7 });
    setCell(activeLayer(store.getState().plate).grid, 3, 1, { char: "q", fg: 4, bg: 5 });
    store.setTool("dropper");
    store.setPickApply({ char: false });
    pointerDown(store, at(2, 1));
    expect(store.getState().brush).toEqual({ char: "a", fg: 6, bg: 7, attrs: 0 });

    store.setPickApply({ char: true, fg: false, bg: false });
    pointerDown(store, at(3, 1));
    expect(store.getState().brush).toEqual({ char: "q", fg: 6, bg: 7, attrs: 0 });
  });

  it("reads the composite, so it picks up the border", () => {
    const store = setup(8, 5);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setMargin("x", 1);
    store.setMargin("y", 1);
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

  it("drops the old selection the moment a replacing drag leaves its cell", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [1, 0]);

    pointerDown(store, at(4, 1));
    expect(store.getState().selection).not.toBeNull();
    pointerMove(store, at(5, 2));
    expect(store.getState().selection).toBeNull();

    pointerUp(store, at(5, 2));
    expect(store.getState().selection!.bounds).toEqual({ x: 4, y: 1, width: 2, height: 2 });
  });

  it("keeps the old selection while shift adds to it", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [1, 0]);

    pointerDown(store, at(4, 0, { shiftKey: true }));
    expect(store.getState().selection).not.toBeNull();
    pointerMove(store, at(5, 0));
    pointerUp(store, at(5, 0));
    expect(store.getState().selection!.bounds).toEqual({ x: 0, y: 0, width: 6, height: 1 });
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

  it("drops the old selection at a replacing trace's first step", () => {
    const store = setup();
    store.setTool("lasso");
    pointerDown(store, at(1, 1));
    pointerMove(store, at(3, 1));
    pointerMove(store, at(3, 2));
    pointerUp(store, at(3, 2));
    expect(store.getState().selection).not.toBeNull();

    pointerDown(store, at(6, 0));
    expect(store.getState().selection).not.toBeNull();
    pointerMove(store, at(7, 0));
    expect(store.getState().selection).toBeNull();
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

  /**
   * Set the block down, which is what a press outside it does.
   *
   * A move does not land on release: the cells stay in hand, so they can
   * be nudged again without picking up whatever they were put down on.
   */
  function clickAway(store: EditorStore): void {
    drag(store, [7, 3], [7, 3]);
  }

  it("moves the cells and leaves a hole behind", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0]);
    clickAway(store);
    expect(row(store, 0)).toBe("...aaa..");
  });

  it("carries the block off the plate however it was grabbed", () => {
    // Grabbed by its left end and carried left: with the pointer held to
    // the plate this went nowhere, since the pointer was at the edge.
    const store = withSelection();
    drag(store, [0, 0], [-2, 0]);
    expect(store.getState().floating).toMatchObject({ at: { x: -2, y: 0 } });

    // And the part hanging off is there to take hold of again.
    drag(store, [-1, 0], [5, 0]);
    clickAway(store);
    expect(row(store, 0)).toBe("....aaa.");
  });

  it("copies a held block as it is held, and keeps it in hand", () => {
    // Setting it down to copy it cut away the cells hanging off the plate.
    const store = withSelection();
    drag(store, [0, 0], [-2, 0]);
    const grid = store.copy();
    expect(grid?.width).toBe(3);
    expect(grid?.chars.slice(0, 3)).toEqual(["a", "a", "a"]);
    expect(store.getState().floating).toMatchObject({ at: { x: -2, y: 0 } });
  });

  it("deletes a block carried wholly off, as one step", () => {
    const store = withSelection();
    drag(store, [0, 0], [-6, 0]);
    expect(store.getState().selection).toBeNull();

    store.deleteSelection();
    expect(store.getState().floating).toBeNull();
    expect(row(store, 0)).toBe("........");
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("cuts a held block, copying all of it, as one step", () => {
    const store = withSelection();
    drag(store, [0, 0], [-6, 0]);
    const grid = store.cut();
    expect(grid?.width).toBe(3);
    expect(store.getState().floating).toBeNull();
    expect(store.undoLabel).toBe("Delete selection");
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("is not taken hold of from beside the plate", () => {
    // The selection runs along the left edge; a press out past it is not
    // inside it, though the nearest cell on the plate is.
    const store = withSelection();
    drag(store, [-4, 0], [2, 0]);
    expect(store.getState().floating).toBeNull();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("carries the block wholly off, and loses it there in a step that undoes", () => {
    const store = withSelection();
    drag(store, [2, 0], [-5, 0]);
    expect(store.getState().floating).toMatchObject({ at: { x: -7, y: 0 } });
    expect(store.getState().selection).toBeNull();

    clickAway(store);
    expect(row(store, 0)).toBe("........");
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("holds the cells until something commits them", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0]);

    // Released, and still in hand: the layer has the hole it was lifted
    // from and nothing where it is being held.
    expect(row(store, 0)).toBe("........");
    expect(store.getState().floating).toMatchObject({ at: { x: 3, y: 0 } });
    expect(store.getState().drag).toBeNull();

    clickAway(store);
    expect(store.getState().floating).toBeNull();
    expect(row(store, 0)).toBe("...aaa..");
  });

  it("picks the same block up again rather than what it was carried over", () => {
    const store = withSelection();
    // Something for it to be carried over on the way.
    const tx = store.transaction();
    setCell(activeLayer(store.getState().plate).grid, 6, 0, { char: "#", fg: 1, bg: 2 });
    store.commit(tx, "seed");

    drag(store, [1, 0], [4, 0]); // the block, now at 3..5
    drag(store, [4, 0], [5, 0]); // nudged over the "#", to 4..6
    drag(store, [5, 0], [4, 0]); // and back to 3..5
    clickAway(store);

    // Three cells of "a" where it was left, and the "#" it was held over
    // still there: it was never set down on it, and never picked it up.
    expect(row(store, 0)).toBe("...aaa#.");
  });

  it("costs one undo step however many times it is nudged", () => {
    const store = withSelection();
    const before = store.getState().history.entries.length;

    drag(store, [1, 0], [4, 0]);
    drag(store, [4, 0], [6, 0]);
    drag(store, [6, 0], [5, 0]);
    clickAway(store);

    expect(store.getState().history.entries).toHaveLength(before + 1);
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  /**
   * Everything that writes to the plate, reads it out, or rearranges it
   * has to set a held block down first -- otherwise it works on a plate
   * with a hole in it where the block was lifted from.
   */
  describe("is settled by anything that would work around it", () => {
    function held(): EditorStore {
      const store = withSelection();
      drag(store, [1, 0], [4, 0]);
      expect(store.getState().floating).not.toBeNull();
      return store;
    }

    it("by a press that is not about the block", () => {
      const store = held();
      drag(store, [7, 3], [7, 3]);
      expect(row(store, 0)).toBe("...aaa..");
    });

    it("by reaching for a tool that cannot hold a selection", () => {
      const store = held();
      store.setTool("brush");
      expect(store.getState().floating).toBeNull();
      expect(row(store, 0)).toBe("...aaa..");
    });

    it("but not by the lasso or the pan, which can", () => {
      const store = held();
      store.setTool("lasso");
      expect(store.getState().floating).not.toBeNull();
      store.setTool("pan");
      expect(store.getState().floating).not.toBeNull();
      expect(row(store, 0)).toBe("........");
    });

    it("by an edit somewhere else", () => {
      const store = held();
      store.deleteAtCursor();
      expect(store.getState().floating).toBeNull();
      expect(row(store, 0)).toBe("...aaa..");
    });

    it("by a crop, which is built from the plate as it stands", () => {
      const store = held();
      store.crop({ x: 0, y: 0, width: 8, height: 2 });
      expect(store.getState().floating).toBeNull();
      expect(row(store, 0)).toBe("...aaa..");
    });

    it("by choosing another selection, which is what holds it", () => {
      const store = held();
      store.selectAll();
      expect(store.getState().floating).toBeNull();
      expect(row(store, 0)).toBe("...aaa..");
    });

    it("by an undo, which then takes the whole move with it", () => {
      const store = held();
      store.undo();
      expect(store.getState().floating).toBeNull();
      expect(row(store, 0)).toBe("aaa.....");
    });
  });

  it("puts the block back where it came from on Escape", () => {
    const store = withSelection();
    drag(store, [1, 0], [4, 0]);
    store.cancelFloating();

    expect(store.getState().floating).toBeNull();
    expect(row(store, 0)).toBe("aaa.....");
    expect(store.getState().selection!.bounds).toMatchObject({ x: 0, y: 0 });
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
    clickAway(store);
    expect(store.getState().history.entries).toHaveLength(before + 1);
    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("moves across rows", () => {
    const store = withSelection();
    drag(store, [1, 0], [1, 2]);
    clickAway(store);
    expect(row(store, 0)).toBe("........");
    expect(row(store, 2)).toBe("aaa.....");
  });

  /**
   * A move is one more way of putting a block of cells down, so it lands
   * the way the paste setting says a block lands -- the same setting the
   * stamp and Ctrl+V read. It used to insist on "transparent" whatever
   * the rest of the editor had been told.
   */
  describe("lands the way the paste setting says", () => {
    /**
     * A three-cell block with a gap down the middle -- "a.a" -- and two
     * other characters four columns along for it to be dragged onto. The
     * gap lands on one of them and a glyph lands on the other, which is
     * what tells the three modes apart.
     */
    function withGappedSelection(): EditorStore {
      const store = setup();
      store.setTool("brush");
      drag(store, [0, 0], [0, 0]);
      drag(store, [2, 0], [2, 0]);
      store.setBrushChar("b");
      drag(store, [5, 0], [5, 0]);
      store.setBrushChar("c");
      drag(store, [6, 0], [6, 0]);
      store.setTool("select");
      drag(store, [0, 0], [2, 0]);
      expect(row(store, 0)).toBe("a.a..bc.");
      return store;
    }

    it("skips its blanks on transparent, leaving what they pass over", () => {
      const store = withGappedSelection();
      store.setPasteMode("transparent");
      drag(store, [0, 0], [4, 0]);
      clickAway(store);
      // The gap lets the b show through; the glyph replaces the c.
      expect(row(store, 0)).toBe("....aba.");
    });

    it("carries its blanks on over, clearing what they land on", () => {
      const store = withGappedSelection();
      store.setPasteMode("over");
      drag(store, [0, 0], [4, 0]);
      clickAway(store);
      // The same gap now wipes the b, because over writes blanks too.
      expect(row(store, 0)).toBe("....a.a.");
    });

    it("gives way to what is already there on under", () => {
      const store = withGappedSelection();
      store.setPasteMode("under");
      drag(store, [0, 0], [4, 0]);
      clickAway(store);
      // Only the cell landing on an empty place arrives. The one that
      // would have covered the c is lost -- which is what under means,
      // and what the preview shows while the drag is still in hand.
      expect(row(store, 0)).toBe("....abc.");
    });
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

  it("leaves what it passes over untouched", () => {
    // The cells travel as a preview and are only written down on release,
    // so dragging across other artwork must not plough through it.
    const store = withSelection();
    store.setBrushChar("#");
    const tx = store.transaction();
    setCell(activeLayer(store.getState().plate).grid, 4, 0, { char: "#", fg: 1, bg: 2 });
    store.commit(tx, "seed");

    pointerDown(store, at(1, 0));
    pointerMove(store, at(4, 0));
    pointerMove(store, at(6, 0));
    pointerUp(store, at(6, 0));
    clickAway(store);

    // The "#" at column 4 was crossed mid-drag and has to still be there.
    expect(row(store, 0)).toBe("....#aaa");
  });

  it("writes nothing to the layer while the block is being carried", () => {
    const store = withSelection();

    pointerDown(store, at(1, 0));
    pointerMove(store, at(4, 0));

    // Lifted from the start, and not set down anywhere yet.
    expect(row(store, 0)).toBe("........");
    expect(store.getState().floating).toMatchObject({ at: { x: 3, y: 0 } });

    pointerUp(store, at(4, 0));
    expect(row(store, 0)).toBe("........");
  });

  it("puts the cells back when the drag is cancelled", () => {
    const store = withSelection();

    pointerDown(store, at(1, 0));
    pointerMove(store, at(5, 0));
    cancelDrag(store);

    expect(row(store, 0)).toBe("aaa.....");
    expect(store.getState().drag).toBeNull();
  });
});

describe("pasting", () => {
  /** A plate with "bb" on the clipboard, pasted at the cursor. */
  function pasted(at: [number, number] = [0, 0], tool: "brush" | "select" = "brush"): EditorStore {
    const store = setup();
    store.setTool(tool);
    store.setCursor(at[0], at[1]);
    store.pasteText("bb");
    return store;
  }

  it("holds the block over the plate, under Select, instead of writing it", () => {
    const store = pasted([1, 1]);

    expect(row(store, 1)).toBe("........");
    expect(store.getState().floating).toMatchObject({ at: { x: 1, y: 1 }, pasted: true });
    expect(store.getState().selection?.bounds).toEqual({ x: 1, y: 1, width: 2, height: 1 });
    expect(store.getState().tool).toBe("select");
  });

  it("leaves a selection tool in hand as it was", () => {
    const store = setup();
    store.setTool("lasso");
    store.pasteText("bb");
    expect(store.getState().tool).toBe("lasso");
  });

  it("drags into place, and lands where it is let go once something sets it down", () => {
    const store = pasted([0, 0]);
    drag(store, [0, 0], [4, 2]);

    expect(row(store, 2)).toBe("........");
    expect(store.getState().floating).toMatchObject({ at: { x: 4, y: 2 } });

    drag(store, [0, 3], [0, 3]);
    expect(store.getState().floating).toBeNull();
    expect(row(store, 0)).toBe("........");
    expect(row(store, 2)).toBe("....bb..");
  });

  it("is one undo step, however far it was carried", () => {
    const store = pasted([0, 0]);
    drag(store, [0, 0], [2, 0]);
    drag(store, [2, 0], [5, 1]);
    store.commitFloating();
    expect(row(store, 1)).toBe(".....bb.");

    store.undo();
    expect(row(store, 1)).toBe("........");
    expect(row(store, 0)).toBe("........");
  });

  it("goes entirely when it is cancelled, since it was never anywhere", () => {
    const store = pasted([1, 1]);
    drag(store, [1, 1], [3, 2]);

    store.cancelFloating();
    expect(store.getState().floating).toBeNull();
    expect(store.getState().selection).toBeNull();
    for (let y = 0; y < 4; y++) expect(row(store, y)).toBe("........");
  });

  it("sets down where it is on a click that does not move it", () => {
    const store = pasted([2, 1]);
    drag(store, [2, 1], [2, 1]);

    expect(store.getState().floating).toBeNull();
    expect(row(store, 1)).toBe("..bb....");
  });

  it("keeps the part that hung off the edge selected once it is carried back on", () => {
    const store = setup();
    store.setTool("select");
    store.setCursor(0, 0);
    store.pasteText("abcdefghijkl");
    expect(store.getState().selection?.bounds).toEqual({ x: 0, y: 0, width: 8, height: 1 });

    drag(store, [5, 0], [1, 0]);
    expect(store.getState().selection?.bounds).toEqual({ x: 0, y: 0, width: 8, height: 1 });

    // The half that came on from past the edge is part of the block, so a
    // press on it takes hold of the block rather than opening a marquee.
    drag(store, [6, 0], [6, 1]);
    expect(store.getState().floating).toMatchObject({ at: { x: -4, y: 1 } });
    store.commitFloating();
    expect(row(store, 1)).toBe("efghijkl");
  });

  it("is still set down by a click when it was pasted hanging off the edge", () => {
    const store = setup();
    store.setTool("select");
    store.pasteText("bbbb");
    store.cancelFloating();
    store.paste({ x: -2, y: 1 });
    drag(store, [0, 1], [0, 1]);

    expect(store.getState().floating).toBeNull();
    expect(row(store, 1)).toBe("bb......");
  });
});

describe("undo and the selection", () => {
  function selected(): EditorStore {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    return store;
  }

  const bounds = (store: EditorStore) => store.getState().selection?.bounds ?? null;
  const home = { x: 0, y: 0, width: 3, height: 1 };

  it("takes the selection back to where a moved block came from", () => {
    const store = selected();
    drag(store, [1, 0], [4, 0]);
    store.commitFloating();
    expect(bounds(store)).toEqual({ ...home, x: 3 });

    store.undo();
    expect(row(store, 0)).toBe("aaa.....");
    expect(bounds(store)).toEqual(home);
    store.redo();
    expect(bounds(store)).toEqual({ ...home, x: 3 });
  });

  it("brings back the selection a delete cleared, and redo clears it again", () => {
    const store = selected();
    store.deleteSelection();
    expect(bounds(store)).toBeNull();

    store.undo();
    expect(bounds(store)).toEqual(home);
    store.redo();
    expect(bounds(store)).toBeNull();
  });

  it("puts back what was selected before a paste", () => {
    const store = selected();
    store.copy();
    store.clearSelection();
    store.setCursor(4, 2);
    store.paste();
    store.commitFloating();

    store.undo();
    expect(bounds(store)).toBeNull();
    store.redo();
    expect(bounds(store)).toEqual({ ...home, x: 4, y: 2 });
  });

  it("leaves a step that did not move the selection alone", () => {
    const store = selected();
    store.setTool("brush");
    drag(store, [5, 3], [6, 3]);
    store.setTool("select");
    drag(store, [4, 1], [5, 2]);

    store.undo();
    expect(bounds(store)).toEqual({ x: 4, y: 1, width: 2, height: 2 });
  });

  it("brings none back under a tool that holds no selection", () => {
    const store = selected();
    store.deleteSelection();
    store.setTool("brush");

    store.undo();
    expect(bounds(store)).toBeNull();
  });
});

describe("switching between typing and selecting", () => {
  it("places the cursor on a plain click in the Type tool", () => {
    const store = setup();
    pointerDown(store, at(3, 1));
    pointerUp(store, at(3, 1));

    expect(store.getState().tool).toBe("type");
    expect(store.getState().cursor).toEqual({ x: 3, y: 1 });
    expect(store.getState().selection).toBeNull();
  });

  it("draws nothing for a press that has not moved yet", () => {
    const store = setup();
    pointerDown(store, at(3, 1));

    // A marquee here would flash a one-cell box on every click.
    expect(store.getState().drag).toEqual({ kind: "typePress", from: { x: 3, y: 1 } });
  });

  it("turns a drag in the Type tool into a selection", () => {
    const store = setup();

    pointerDown(store, at(1, 0));
    pointerMove(store, at(4, 1));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().drag).toMatchObject({ kind: "marquee", from: { x: 1, y: 0 } });

    pointerUp(store, at(4, 1));
    expect(store.getState().selection!.bounds).toEqual({ x: 1, y: 0, width: 4, height: 2 });
    expect(store.getState().tool).toBe("select");
  });

  it("goes back to typing when a click in the Select tool does not drag", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [3, 1]);
    expect(store.getState().selection).not.toBeNull();

    pointerDown(store, at(6, 2));
    // Held, nothing has changed yet: dropping the selection here greyed
    // out its commands until the release took them away.
    expect(store.getState().selection).not.toBeNull();
    pointerUp(store, at(6, 2));

    expect(store.getState().tool).toBe("type");
    expect(store.getState().selection).toBeNull();
    expect(store.getState().cursor).toEqual({ x: 6, y: 2 });
  });

  it("selects a single cell when the drag leaves it and comes back", () => {
    const store = setup();
    store.setTool("select");

    pointerDown(store, at(3, 1));
    pointerMove(store, at(4, 2));
    pointerMove(store, at(3, 1));
    pointerUp(store, at(3, 1));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection!.bounds).toEqual({ x: 3, y: 1, width: 1, height: 1 });
  });

  it("selects a single cell from the Type tool the same way", () => {
    const store = setup();

    pointerDown(store, at(3, 1));
    pointerMove(store, at(4, 1));
    pointerMove(store, at(3, 1));
    pointerUp(store, at(3, 1));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection!.bounds).toEqual({ x: 3, y: 1, width: 1, height: 1 });
  });

  it("goes back to typing when the click lands inside the selection", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);

    pointerDown(store, at(1, 0));
    pointerUp(store, at(1, 0));

    expect(store.getState().tool).toBe("type");
    expect(store.getState().selection).toBeNull();
    // The cells were lifted for a possible move; they have to be back.
    expect(row(store, 0)).toBe("aaa.....");
  });

  it("keeps the selection when a move is carried away and brought back", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);

    pointerDown(store, at(1, 0));
    pointerMove(store, at(4, 2));
    pointerMove(store, at(1, 0));
    pointerUp(store, at(1, 0));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection!.bounds).toEqual({ x: 0, y: 0, width: 3, height: 1 });
  });

  it("keeps a pasted block in hand when it is carried away and brought back", () => {
    const store = setup();
    store.setTool("select");
    store.setCursor(1, 1);
    store.pasteText("bb");

    pointerDown(store, at(1, 1));
    pointerMove(store, at(4, 2));
    pointerMove(store, at(1, 1));
    pointerUp(store, at(1, 1));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().floating).toMatchObject({ at: { x: 1, y: 1 }, pasted: true });
  });

  it("goes back to typing from the Lasso tool too", () => {
    const store = setup();
    store.setTool("lasso");

    pointerDown(store, at(2, 1));
    pointerUp(store, at(2, 1));

    expect(store.getState().tool).toBe("type");
    expect(store.getState().cursor).toEqual({ x: 2, y: 1 });
  });

  it("keeps the tool when a modifier says the click was deliberate", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [3, 0]);

    // Shift-clicking adds a cell to the selection; it is not a stray click.
    pointerDown(store, at(6, 2, { shiftKey: true }));
    pointerUp(store, at(6, 2, { shiftKey: true }));

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection).not.toBeNull();
  });

  it("leaves the painting tools alone", () => {
    const store = setup();
    store.setTool("brush");

    pointerDown(store, at(2, 1));
    pointerUp(store, at(2, 1));

    // A single click is how you place one cell; it must not switch tools.
    expect(store.getState().tool).toBe("brush");
    expect(row(store, 1)).toBe("..a.....");
  });
});

describe("the crop tool", () => {
  /**
   * A press at a cell's own top-left corner, in pixels.
   *
   * The frame's handles are hit where they are drawn rather than by the
   * cell under them, so a crop gesture has to say where it is on screen as
   * well as which cell it is over. The test metrics make a cell ten wide
   * and twenty deep.
   */
  function corner(x: number, y: number, overrides: Partial<PointerInfo> = {}): PointerInfo {
    return at(x, y, { px: x * 10, py: y * 20, ...overrides });
  }

  function dragFrame(store: EditorStore, from: PointerInfo, to: PointerInfo): void {
    pointerDown(store, from);
    pointerMove(store, to);
    pointerUp(store, to);
  }

  it("arms a frame around the whole canvas when the tool is picked up", () => {
    const store = setup();
    store.setTool("crop");

    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 8, height: 4 });
    // And there is nothing to apply: the frame is already the canvas.
    expect(commitCrop(store)).toBe(false);
  });

  it("drops the frame when another tool is picked up", () => {
    const store = setup();
    store.setTool("crop");
    store.setTool("brush");

    expect(store.getState().crop).toBeNull();
  });

  it("cuts the canvas to an edge dragged inwards", () => {
    const store = setup();
    store.setFrameEnabled(false);
    store.setTool("crop");

    // The east edge, which sits at the right of the sheet, three columns in.
    dragFrame(store, corner(8, 2), corner(5, 2));
    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 5, height: 4 });

    expect(commitCrop(store)).toBe(true);
    expect(store.getState().plate.width).toBe(5);
    expect(store.getState().plate.height).toBe(4);
  });

  it("lets the canvas out when an edge is dragged outwards", () => {
    const store = setup();
    store.setTool("crop");

    // The west edge, two columns past the sheet, which is the half the old
    // tool could not do at all.
    dragFrame(store, corner(0, 2), corner(-2, 2));
    expect(store.getState().crop).toEqual({ x: -2, y: 0, width: 10, height: 4 });

    expect(commitCrop(store)).toBe(true);
    expect(store.getState().plate.width).toBe(10);
  });

  it("stops an edge dragged inwards where the plate's frame would no longer fit", () => {
    const store = setup(20, 10);
    store.setFrameEnabled(true);
    store.setMargin("x", 2);
    store.setMargin("y", 1);
    store.setTool("crop");

    // No rule, so the margin either side and the two cells it is clamped
    // to leave: six columns, however far in the edge is carried.
    dragFrame(store, corner(20, 5), corner(1, 5));
    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 6, height: 10 });

    expect(commitCrop(store)).toBe(true);
    expect(store.getState().plate.frame.inset).toEqual({ x: 2, y: 1 });
  });

  it("moves both edges that meet at a corner", () => {
    const store = setup();
    store.setFrameEnabled(false);
    store.setTool("crop");

    dragFrame(store, corner(8, 4), corner(6, 3));

    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 6, height: 3 });
  });

  it("moves the whole frame from a press inside it", () => {
    const store = setup();
    store.setTool("crop");
    store.set({ crop: { x: 1, y: 1, width: 3, height: 2 } });

    dragFrame(store, corner(2, 2), corner(4, 2));

    expect(store.getState().crop).toEqual({ x: 3, y: 1, width: 3, height: 2 });
  });

  it("ignores a drag that begins out past the frame", () => {
    const store = setup();
    store.setTool("crop");
    const framed = { x: 0, y: 0, width: 3, height: 2 };
    store.set({ crop: framed });

    // Out past the frame's east edge, where a press used to throw the
    // frame away and drag a fresh one out from under the pointer.
    dragFrame(store, corner(5, 1), corner(7, 3));

    expect(store.getState().crop).toEqual(framed);
    expect(store.getState().drag).toBeNull();
  });

  it("ignores a click out past the frame", () => {
    const store = setup();
    store.setTool("crop");
    const framed = { x: 0, y: 0, width: 3, height: 2 };
    store.set({ crop: framed });

    pointerDown(store, corner(6, 2));
    expect(store.getState().drag).toBeNull();

    pointerUp(store, corner(6, 2));
    expect(store.getState().crop).toEqual(framed);
  });

  it("puts the frame back where the press found it when a drag is cancelled", () => {
    const store = setup();
    store.setTool("crop");
    const framed = { x: 1, y: 1, width: 4, height: 2 };
    store.set({ crop: framed });

    pointerDown(store, corner(5, 2));
    pointerMove(store, corner(2, 2));
    expect(store.getState().crop).not.toEqual(framed);

    cancelDrag(store);
    expect(store.getState().crop).toEqual(framed);
  });

  it("keeps the frame through a pan", () => {
    const store = setup();
    store.setTool("crop");
    const framed = { x: 1, y: 1, width: 4, height: 2 };
    store.set({ crop: framed });

    dragFrame(store, at(0, 0, { spaceKey: true }), at(3, 2, { spaceKey: true }));

    expect(store.getState().viewport.offsetX).toBe(30);
    expect(store.getState().crop).toEqual(framed);
  });

  it("puts the frame back around the canvas once a crop is applied", () => {
    const store = setup();
    store.setTool("crop");
    store.set({ crop: { x: 1, y: 1, width: 4, height: 2 } });

    expect(commitCrop(store)).toBe(true);

    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 4, height: 2 });
    // Which is the tool armed again on the result, and nothing to apply.
    expect(commitCrop(store)).toBe(false);
  });

  it("puts the frame back around the canvas when a crop is undone", () => {
    const store = setup();
    store.setTool("crop");
    store.set({ crop: { x: 1, y: 1, width: 4, height: 2 } });
    commitCrop(store);

    store.undo();

    expect(store.getState().crop).toEqual({ x: 0, y: 0, width: 8, height: 4 });
  });

  it("reports nothing to confirm when no frame is armed", () => {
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

  it("keeps a zoom taken mid-pan, and goes on panning from it", () => {
    const store = setup();
    pointerDown(store, at(0, 0, { button: 1 }));
    pointerMove(store, at(1, 0, { button: 1 }));
    store.zoomAround(2, 0, 0);
    const zoomed = store.getState().viewport;
    expect(zoomed.zoom).toBe(2);

    pointerMove(store, at(3, 0, { button: 1 }));
    expect(store.getState().viewport).toEqual({ ...zoomed, offsetX: zoomed.offsetX + 20 });
  });
});

describe("a text cursor the keys brought out", () => {
  it("goes away at a press on the canvas", () => {
    const store = setup();
    store.setTool("brush");
    store.moveCursor(1, 0);
    expect(store.getState().cursorShown).toBe(true);

    pointerDown(store, at(3, 1));
    pointerUp(store, at(3, 1));
    expect(store.getState().cursorShown).toBe(false);
  });

  it("stays through a pan, which is only looking", () => {
    const store = setup();
    store.setTool("brush");
    store.moveCursor(1, 0);

    pointerDown(store, at(0, 0, { button: 1 }));
    pointerUp(store, at(0, 0, { button: 1 }));
    expect(store.getState().cursorShown).toBe(true);
  });
});

describe("the pan tool", () => {
  it("pans on a plain drag", () => {
    const store = setup();
    store.setTool("pan");
    const before = store.getState().viewport;

    pointerDown(store, at(1, 1));
    pointerMove(store, at(4, 3));
    pointerUp(store, at(4, 3));

    const after = store.getState().viewport;
    expect(after.offsetX).toBe(before.offsetX + 30);
    expect(after.offsetY).toBe(before.offsetY + 20);
  });

  it("writes nothing to the plate", () => {
    const store = setup();
    store.setTool("pan");
    const revision = store.getState().revision;

    pointerDown(store, at(1, 1));
    pointerMove(store, at(4, 1));
    pointerUp(store, at(4, 1));

    expect(row(store, 1)).toBe("........");
    // Panning is a view change, so it records no edit at all.
    expect(store.getState().revision).toBe(revision);
    expect(store.getState().history.entries).toHaveLength(0);
  });

  it("leaves the selection alone", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    const selection = store.getState().selection;

    store.setTool("pan");
    pointerDown(store, at(1, 0));
    pointerMove(store, at(5, 2));
    pointerUp(store, at(5, 2));

    expect(store.getState().selection).toBe(selection);
  });
});

describe("a selection and the tool that made it", () => {
  /** Select the left three cells of the top row. */
  function selectSome(store: EditorStore): void {
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    expect(store.getState().selection).not.toBeNull();
  }

  it("is dropped by reaching for a tool that draws", () => {
    for (const tool of ["erase", "brush", "line", "box", "fill", "type"] as const) {
      const store = setup();
      selectSome(store);

      store.setTool(tool);

      // Ants left crawling under the eraser claim the next thing erased
      // has something to do with that rectangle.
      expect(store.getState().selection).toBeNull();
    }
  });

  it("survives the tools that are about selecting, and the one that scrolls", () => {
    for (const tool of ["lasso", "select", "pan"] as const) {
      const store = setup();
      selectSome(store);
      const selection = store.getState().selection;

      store.setTool(tool);

      expect(store.getState().selection).toBe(selection);
    }
  });

  it("goes when picking a character hands the brush over", () => {
    const store = setup();
    selectSome(store);

    // The picker reaches for the brush from any tool that would not write
    // what was picked, which is a change of tool like any other.
    store.chooseBrushChar("#");

    expect(store.getState().tool).toBe("brush");
    expect(store.getState().selection).toBeNull();
  });

  it("brings Select with it when a command makes one under a tool that draws", () => {
    for (const tool of ["brush", "type", "crop"] as const) {
      const store = setup();
      store.setTool(tool);

      store.selectAll();

      // Left under the stamp, the ants had no click and no button on the
      // bar that would clear them.
      expect(store.getState().tool).toBe("select");
      expect(store.getState().selection).not.toBeNull();
      expect(store.getState().crop).toBeNull();
    }
  });

  it("leaves a tool that keeps a selection in hand", () => {
    for (const tool of ["lasso", "select", "pan"] as const) {
      const store = setup();
      store.setTool(tool);

      store.selectAll();

      expect(store.getState().tool).toBe(tool);
      expect(store.getState().selection).not.toBeNull();
    }
  });

  it("takes up Select to invert nothing into everything", () => {
    const store = setup();
    store.setTool("brush");

    store.invertSelection();

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection).not.toBeNull();
  });

  it("takes up Select to turn a mask into a selection", () => {
    const store = setup();
    selectSome(store);
    const id = store.getState().plate.activeLayerId;
    store.maskFromSelection(id);
    store.setTool("brush");

    store.selectLayerMask(id);

    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection?.bounds).toMatchObject({ x: 0, y: 0, width: 3, height: 1 });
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

  it("puts back the selection a marquee was replacing", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 0], [2, 1]);
    pointerDown(store, at(5, 2));
    pointerMove(store, at(6, 3));
    expect(store.getState().selection).toBeNull();

    cancelDrag(store);
    expect(store.getState().selection?.bounds).toEqual({ x: 0, y: 0, width: 3, height: 2 });
  });

  it("puts back the selection a lasso was replacing", () => {
    const store = setup();
    store.setTool("lasso");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(3, 0));
    pointerMove(store, at(0, 2));
    pointerUp(store, at(0, 2));
    const before = store.getState().selection;
    expect(before).not.toBeNull();
    pointerDown(store, at(5, 2));
    pointerMove(store, at(6, 3));

    cancelDrag(store);
    expect(store.getState().selection).toBe(before);
  });
});

describe("a gesture cut across", () => {
  /** A press in pixels, which is what a guide is hit in. */
  function atPx(px: number, py: number): PointerInfo {
    return at(Math.floor(px / 10), Math.floor(py / 20), { px, py });
  }

  /** A guide drawn and finished, as one step. */
  function drawnSpline(store: EditorStore): void {
    store.setTool("spline");
    pointerDown(store, atPx(5, 5));
    pointerUp(store, atPx(5, 5));
    pointerDown(store, atPx(50, 5));
    pointerUp(store, atPx(50, 5));
    store.finishDraft();
  }

  describe("by Undo and Redo", () => {
    it("leaves a stroke under way alone, and the steps before it", () => {
      const store = setup();
      store.markSaved("Plate", null);
      store.setTool("brush");
      drag(store, [0, 0], [3, 0]);
      store.setBrushChar("b");
      pointerDown(store, at(2, 0));
      pointerMove(store, at(2, 1));

      expect(store.canUndo).toBe(false);
      store.undo();
      expect(row(store, 0)).toBe("aaba....");

      pointerUp(store, at(2, 1));
      expect(store.undoLabel).toBe("Paint");
      store.undo();
      expect(row(store, 0)).toBe("aaaa....");
      store.undo();
      expect(row(store, 0)).toBe("........");
      expect(store.getState().dirty).toBe(false);
      store.redo();
      store.redo();
      expect(row(store, 0)).toBe("aaba....");
      expect(row(store, 1)).toBe("..b.....");
    });

    it("leave a guide in hand alone", () => {
      const store = setup();
      drawnSpline(store);
      pointerDown(store, atPx(50, 5));
      pointerMove(store, atPx(60, 40));
      pointerUp(store, atPx(60, 40));
      store.undo();
      pointerDown(store, atPx(50, 5));
      pointerMove(store, atPx(30, 40));

      expect(store.canRedo).toBe(false);
      store.redo();
      expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 3, y: 2 });
      pointerUp(store, atPx(30, 40));
      expect(store.undoLabel).toBe("Move point");
      store.undo();
      expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 0.25 });
    });

    it("leave a point being dragged alone", () => {
      const store = setup();
      drawnSpline(store);
      pointerDown(store, atPx(50, 5));
      pointerMove(store, atPx(60, 40));

      store.undo();
      expect(store.getState().plate.splines).toHaveLength(1);
      pointerUp(store, atPx(60, 40));
      expect(store.undoLabel).toBe("Move point");
      store.undo();
      expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 0.25 });
      store.undo();
      expect(store.getState().plate.splines).toHaveLength(0);
    });
  });

  describe("by a change of tool", () => {
    it("lands a stroke under way as a step of its own", () => {
      const store = setup();
      store.markSaved("Plate", null);
      store.setTool("brush");
      pointerDown(store, at(0, 0));
      pointerMove(store, at(3, 0));
      store.chooseTool("line");
      pointerMove(store, at(5, 0));
      pointerUp(store, at(5, 0));

      expect(row(store, 0)).toBe("aaaa....");
      expect(store.undoLabel).toBe("Paint");
      expect(store.getState().dirty).toBe(true);
      // An Escape on a later drag has nothing of it left to take back.
      pointerDown(store, at(0, 2));
      pointerMove(store, at(3, 2));
      cancelDrag(store);
      expect(row(store, 0)).toBe("aaaa....");
      store.undo();
      expect(row(store, 0)).toBe("........");
      expect(store.getState().dirty).toBe(false);
    });

    it("lands a point being dragged as a step of its own", () => {
      const store = setup();
      store.markSaved("Plate", null);
      drawnSpline(store);
      store.markSaved("Plate", null);
      pointerDown(store, atPx(50, 5));
      pointerMove(store, atPx(60, 40));
      store.chooseTool("brush");
      pointerUp(store, atPx(60, 40));

      expect(store.undoLabel).toBe("Move point");
      expect(store.getState().dirty).toBe(true);
      store.undo();
      expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 0.25 });
      expect(store.getState().dirty).toBe(false);
      // The flag still follows the history afterwards.
      drag(store, [0, 3], [1, 3]);
      expect(store.getState().dirty).toBe(true);
    });
  });

  it("lands a stroke under way before a paste is taken up", () => {
    const store = setup();
    store.setTool("select");
    drag(store, [0, 3], [1, 3]);
    store.copy();
    store.setTool("brush");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(3, 0));
    store.paste({ x: 5, y: 2 });
    pointerMove(store, at(6, 0));
    pointerUp(store, at(6, 0));

    expect(row(store, 0)).toBe("aaaa....");
    expect(store.undoLabel).toBe("Paint");
    store.undo();
    expect(row(store, 0)).toBe("........");
  });

  it("ends a stroke when another layer is taken up", () => {
    const store = setup();
    const first = store.getState().plate.activeLayerId;
    store.addLayer();
    const second = store.getState().plate.activeLayerId;
    store.setTool("brush");
    pointerDown(store, at(0, 0));
    pointerMove(store, at(2, 0));
    store.selectLayer(first);
    pointerMove(store, at(5, 0));
    pointerUp(store, at(5, 0));

    expect(row(store, 0)).toBe("........");
    store.selectLayer(second);
    expect(row(store, 0)).toBe("aaa.....");
    expect(store.undoLabel).toBe("Paint");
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
    drag(store, [7, 3], [7, 3]);
    expect(row(store, 0)).toBe("...漢>...");
  });
});

describe("current character", () => {
  it("starts loaded, so the brush paints something on a fresh plate", () => {
    const store = new EditorStore({ storage: null });
    expect(store.getState().brush.char).not.toBe("");
  });

  it("stays put when text is typed", () => {
    const store = setup();
    store.setBrushChar("z");
    store.setCursor(0, 0);
    store.typeText("xy\n");
    expect(store.getState().brush.char).toBe("z");
  });

  it("stays put when a hotkey types its binding", () => {
    const store = setup();
    store.setBrushChar("z");
    store.setHotkeySets([createHotkeySet("t", ["─"])]);
    store.setCursor(0, 0);
    store.pressHotkey(0);
    expect(store.getState().brush.char).toBe("z");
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

  it("keeps its stride when the drag arrives one cell at a time", () => {
    // A pointer reports every cell it crosses, so the stride has to hold
    // across events: resetting it on each one re-anchored the glyph a
    // single column along, which detached the one just placed.
    const store = setup(12, 1);
    store.setTool("brush");
    store.setBrushChar("🌊");
    pointerDown(store, at(0, 0));
    for (let x = 1; x <= 8; x++) pointerMove(store, at(x, 0));
    pointerUp(store, at(8, 0));
    expect(row(store, 0)).toBe("🌊>🌊>🌊>🌊>🌊>..");
  });

  it("keeps its stride dragging leftwards one cell at a time", () => {
    const store = setup(12, 1);
    store.setTool("brush");
    store.setBrushChar("🌊");
    pointerDown(store, at(10, 0));
    for (let x = 9; x >= 2; x--) pointerMove(store, at(x, 0));
    pointerUp(store, at(2, 0));
    expect(row(store, 0)).toBe("..🌊>🌊>🌊>🌊>🌊>");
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

describe("the spline tool", () => {
  /** A press at a point in cells, in the pixels a guide is hit in. */
  function atCell(cx: number, cy: number, overrides: Partial<PointerInfo> = {}): PointerInfo {
    return at(Math.floor(cx), Math.floor(cy), {
      px: cx * 10,
      py: cy * 20,
      ...overrides,
    });
  }

  function splined(store: EditorStore): EditorStore {
    store.setTool("spline");
    return store;
  }

  /** Put a straight guide on the plate, which is the easiest kind to aim at. */
  function given(store: EditorStore, ...points: Array<[number, number]>): Spline {
    const spline = createSpline(points.map(([x, y]) => splinePoint(x, y)));
    store.set({ plate: { ...store.getState().plate, splines: [spline] } });
    return spline;
  }

  it("starts a path on a press in open space, without touching the document", () => {
    const store = splined(setup());
    store.markSaved("Plate", null);

    pointerDown(store, atCell(2, 1));
    pointerUp(store, atCell(2, 1));

    expect(store.getState().draft?.points).toHaveLength(1);
    expect(store.getState().plate.splines).toHaveLength(0);
    // A path still being drawn is held out of the document, so it has not
    // changed one: nothing here is worth a save prompt yet.
    expect(store.getState().dirty).toBe(false);
  });

  it("appends a point per press, and lands the path as one undo step", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [4, 2],
      [7, 1],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    expect(store.getState().draft?.points).toHaveLength(3);

    store.finishDraft();
    expect(store.getState().plate.splines).toHaveLength(1);

    store.undo();
    expect(store.getState().plate.splines).toHaveLength(0);
    store.redo();
    expect(store.getState().plate.splines[0]!.points).toHaveLength(3);
  });

  it("places a point where the pointer is, between cells", () => {
    const store = splined(setup());
    pointerDown(store, atCell(2.5, 1.25));
    expect(store.getState().draft?.points[0]).toEqual({ x: 2.5, y: 1.25 });
  });

  it("leaves a point where the pointer is with the accel key held", () => {
    const store = splined(setup());
    pointerDown(store, atCell(2.8, 1.1, { accelKey: true }));
    expect(store.getState().draft?.points[0]).toEqual({ x: 2.8, y: 1.1 });
  });

  it("snaps a point placed with shift to 15-degree steps from the one before", () => {
    const store = splined(setup());
    pointerDown(store, atCell(1, 1));
    pointerUp(store, atCell(1, 1));
    // 2 cells across and 1.1 down is 48 degrees on screen, so 45.
    pointerDown(store, atCell(3, 2.1, { shiftKey: true }));
    const point = store.getState().draft!.points[1]!;
    expect((point.x - 1) * 10).toBeCloseTo((point.y - 1) * 20);
    expect(point.x).toBeCloseTo(3.1);
  });

  it("keeps the point just placed on its angle while it is dragged with shift", () => {
    const store = splined(setup());
    pointerDown(store, atCell(1, 1));
    pointerUp(store, atCell(1, 1));
    pointerDown(store, atCell(3, 1));
    pointerMove(store, atCell(5, 1.2, { shiftKey: true }));
    pointerUp(store, atCell(5, 1.2, { shiftKey: true }));
    const point = store.getState().draft!.points[1]!;
    expect(point.x).toBeCloseTo(5);
    expect(point.y).toBeCloseTo(1);
  });

  it("trails the pointer at the snapped angle with shift held", () => {
    const store = splined(setup());
    pointerDown(store, atCell(1, 1));
    pointerUp(store, atCell(1, 1));
    pointerMove(store, atCell(1.2, 3, { shiftKey: true }));
    const trail = store.getState().splinePointer!;
    expect(trail.x).toBeCloseTo(1);
    expect(trail.y).toBeCloseTo(3);
  });

  it("carries the point just placed until the press is let go", () => {
    const store = splined(setup());
    pointerDown(store, atCell(1, 1));
    pointerMove(store, atCell(3, 2));
    pointerUp(store, atCell(3, 2));
    expect(store.getState().draft?.points[0]).toEqual({ x: 3, y: 2 });
  });

  it("closes the path on a press back at its first point", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [4, 2],
      [6, 1],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    pointerDown(store, atCell(1, 1));

    const splines = store.getState().plate.splines;
    expect(store.getState().draft).toBeNull();
    expect(splines).toHaveLength(1);
    expect(splines[0]!.points).toHaveLength(4);
    expect(splines[0]!.points.at(-1)).toEqual(splines[0]!.points[0]);
  });

  it("drags the corner a path closed on as one point", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [4, 2],
      [6, 1],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    pointerDown(store, atCell(1, 1));

    pointerDown(store, atCell(1, 1));
    pointerMove(store, atCell(2, 3));
    pointerUp(store, atCell(2, 3));

    const points = store.getState().plate.splines[0]!.points;
    expect(points[0]).toEqual({ x: 2, y: 3 });
    expect(points.at(-1)).toEqual({ x: 2, y: 3 });
  });

  it("throws away a path of one point", () => {
    const store = splined(setup());
    pointerDown(store, atCell(2, 1));
    pointerUp(store, atCell(2, 1));
    store.finishDraft();
    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("finishes the path when another tool is picked up", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [5, 2],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    store.setTool("brush");
    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(1);
  });

  it("drags a point of a guide already drawn, as one step", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    pointerDown(store, atCell(5, 1));
    pointerMove(store, atCell(6, 3));
    pointerUp(store, atCell(6, 3));

    expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 6, y: 3 });
    store.undo();
    expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 1 });
  });

  it("measures a drag from where the press landed, so doubling back lands home", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    pointerDown(store, atCell(5, 1));
    pointerMove(store, atCell(7, 3));
    pointerMove(store, atCell(5, 1));
    pointerUp(store, atCell(5, 1));

    expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 1 });
    // Nothing moved, so nothing was recorded.
    expect(store.canUndo).toBe(false);
  });

  it("holds a drag to 15-degree steps from where it started with shift", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    pointerDown(store, atCell(5, 1));
    pointerMove(store, atCell(7, 1.1, { shiftKey: true }));
    pointerUp(store, atCell(7, 1.1, { shiftKey: true }));

    const point = store.getState().plate.splines[0]!.points[1]!;
    expect(point.x).toBeCloseTo(7);
    expect(point.y).toBeCloseTo(1);
  });

  it("carries the whole guide when the curve itself is grabbed", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    // Halfway along a straight guide, which is curve rather than point.
    pointerDown(store, atCell(3, 1));
    pointerMove(store, atCell(3, 2));
    pointerUp(store, atCell(3, 2));

    expect(store.getState().plate.splines[0]!.points).toEqual([
      { x: 1, y: 2 },
      { x: 5, y: 2 },
    ]);
  });

  it("takes a point away on an alt-press, and the guide with the last pair", () => {
    const store = splined(setup());
    given(store, [1, 1], [3, 1], [5, 1]);

    pointerDown(store, atCell(3, 1, { altKey: true }));
    expect(store.getState().plate.splines[0]!.points).toHaveLength(2);

    pointerDown(store, atCell(1, 1, { altKey: true }));
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("puts a point on the curve on an alt-press, and carries it", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    pointerDown(store, atCell(3, 1, { altKey: true }));
    pointerMove(store, atCell(3, 3));
    pointerUp(store, atCell(3, 3));

    expect(store.getState().plate.splines[0]!.points).toEqual([
      { x: 1, y: 1 },
      { x: 3, y: 3 },
      { x: 5, y: 1 },
    ]);
  });

  it("does nothing on an alt-press over empty space", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);
    pointerDown(store, atCell(2, 3, { altKey: true }));
    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines[0]!.points).toHaveLength(2);
  });

  it("selects the guide a press took hold of", () => {
    const store = splined(setup());
    const spline = given(store, [1, 1], [5, 1]);
    pointerDown(store, atCell(5, 1));
    expect(store.getState().activeSpline).toEqual({ id: spline.id, point: 1 });
    pointerUp(store, atCell(5, 1));

    pointerDown(store, atCell(3, 1));
    expect(store.getState().activeSpline).toEqual({ id: spline.id, point: null });
  });

  it("puts a cancelled drag back where it started", () => {
    const store = splined(setup());
    given(store, [1, 1], [5, 1]);

    pointerDown(store, atCell(5, 1));
    pointerMove(store, atCell(7, 3));
    cancelDrag(store);

    expect(store.getState().plate.splines[0]!.points[1]).toEqual({ x: 5, y: 1 });
    expect(store.getState().drag).toBeNull();
  });

  it("ends the path on a double-click, without the point the pair added twice", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [4, 2],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    // The two presses of the double-click, then the event itself.
    pointerDown(store, atCell(7, 1));
    pointerUp(store, atCell(7, 1));
    pointerDown(store, atCell(7, 1));
    pointerUp(store, atCell(7, 1));
    splineDoubleClick(store);

    expect(store.getState().draft).toBeNull();
    const points = store.getState().plate.splines[0]!.points;
    expect(points.map((point) => point.x)).toEqual([1, 4, 7]);
  });

  it("lets the next press start a fresh path once one is finished", () => {
    const store = splined(setup());
    for (const [cx, cy] of [
      [1, 1],
      [4, 2],
    ] as const) {
      pointerDown(store, atCell(cx, cy));
      pointerUp(store, atCell(cx, cy));
    }
    store.finishDraft();

    // Well clear of the first guide, so this is open canvas and not a grab.
    pointerDown(store, atCell(7, 3.5));
    expect(store.getState().draft?.points).toHaveLength(1);
    expect(store.getState().plate.splines).toHaveLength(1);
  });

  it("keeps drawing after a double-click on bare canvas, with its one point", () => {
    const store = splined(setup());
    pointerDown(store, atCell(3, 2));
    pointerUp(store, atCell(3, 2));
    pointerDown(store, atCell(3, 2));
    pointerUp(store, atCell(3, 2));
    splineDoubleClick(store);

    // One point is not a line, so there is nothing to finish yet.
    expect(store.getState().draft?.points).toHaveLength(1);
    expect(store.getState().plate.splines).toHaveLength(0);
  });

  it("says how a spline ends as one is begun", () => {
    const store = splined(setup());
    pointerDown(store, atCell(3, 2));
    pointerUp(store, atCell(3, 2));
    expect(store.getState().message).toBe(
      "Click to add points. Press Enter to finish or Esc to cancel.",
    );
  });

  it("leaves a placed guide alone on a double-click when no path is being drawn", () => {
    const store = splined(setup());
    const spline = given(store, [1, 1], [3, 2], [5, 1]);

    splineDoubleClick(store);
    expect(store.getState().plate.splines).toEqual([spline]);
    expect(store.getState().history.entries).toHaveLength(0);
  });

  it("follows the pointer to the pixel, and only under its own tool", () => {
    const store = splined(setup());
    pointerMove(store, atCell(3.4, 1.6));
    expect(store.getState().splinePointer).toEqual({ x: 3.4, y: 1.6 });

    // The cell readout is still the cell; this is the finer thing.
    expect(store.getState().hover).toEqual({ x: 3, y: 1 });

    store.setTool("brush");
    expect(store.getState().splinePointer).toBeNull();
    pointerMove(store, atCell(2.5, 1.5));
    expect(store.getState().splinePointer).toBeNull();
  });

  it("gives up the selection, the way every tool that does not use one does", () => {
    const store = setup();
    store.selectAll();
    store.setTool("spline");
    expect(store.getState().selection).toBeNull();
  });

  it("writes no cells at all", () => {
    const store = splined(setup());
    pointerDown(store, atCell(2, 1));
    pointerMove(store, atCell(5, 2));
    pointerUp(store, atCell(5, 2));
    expect(row(store, 1)).toBe("........");
    expect(row(store, 2)).toBe("........");
  });
});

describe("the reference tool", () => {
  /**
   * A press at a cell's own top-left corner, in pixels. The picture's
   * handles are hit where they are drawn, as the crop frame's are; the
   * test metrics make a cell ten wide and twenty deep.
   */
  function point(x: number, y: number, overrides: Partial<PointerInfo> = {}): PointerInfo {
    return at(x, y, { px: x * 10, py: y * 20, ...overrides });
  }

  /** A 20 by 10 cell plate with a picture on it at (4, 2), 8 by 4 cells. */
  function withPicture(): EditorStore {
    const store = setup(20, 10);
    store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
    store.moveReference({ x: 4, y: 2, width: 8, height: 4 });
    return store;
  }

  const rect = (store: EditorStore) => store.referenceFrame();

  it("moves the picture when it is dragged from inside", () => {
    const store = withPicture();
    pointerDown(store, point(6, 3));
    pointerMove(store, point(9, 5));
    pointerUp(store, point(9, 5));
    expect(rect(store)).toEqual({ x: 7, y: 4, width: 8, height: 4 });
  });

  it("resizes it freely from a corner", () => {
    const store = withPicture();
    pointerDown(store, point(12, 6));
    pointerMove(store, point(16, 7));
    pointerUp(store, point(16, 7));
    expect(rect(store)).toEqual({ x: 4, y: 2, width: 12, height: 5 });
  });

  it("keeps its shape from a corner while Shift is held", () => {
    const store = withPicture();
    pointerDown(store, point(12, 6));
    pointerMove(store, point(16, 7, { shiftKey: true }));
    pointerUp(store, point(16, 7, { shiftKey: true }));
    expect(rect(store)).toEqual({ x: 4, y: 2, width: 12, height: 6 });
  });

  it("takes hold of nothing off the picture", () => {
    const store = withPicture();
    pointerDown(store, point(18, 9));
    expect(store.getState().drag).toBeNull();
    pointerMove(store, point(19, 9));
    expect(rect(store)).toEqual({ x: 4, y: 2, width: 8, height: 4 });
  });

  it("takes hold of nothing while the picture is hidden", () => {
    const store = withPicture();
    store.toggleReference();
    pointerDown(store, point(6, 3));
    expect(store.getState().drag).toBeNull();
  });

  it("puts the picture back where it was when the drag is cancelled", () => {
    const store = withPicture();
    pointerDown(store, point(6, 3));
    pointerMove(store, point(9, 5));
    cancelDrag(store);
    expect(rect(store)).toEqual({ x: 4, y: 2, width: 8, height: 4 });
  });

  it("leaves the art and the undo history alone", () => {
    const store = withPicture();
    pointerDown(store, point(6, 3));
    pointerMove(store, point(9, 5));
    pointerUp(store, point(9, 5));
    expect(store.canUndo).toBe(false);
    expect(row(store, 3)).toBe(".".repeat(20));
  });
});

describe("the right button with a tool that does not draw", () => {
  it("does nothing with the selection tools", () => {
    for (const tool of ["select", "lasso"] as const) {
      const store = setup();
      store.setTool(tool);
      drag(store, [0, 0], [3, 2], { button: 2 });
      expect(store.getState().selection).toBeNull();
      expect(store.getState().drag).toBeNull();
    }
  });

  it("leaves a block in hand where it is", () => {
    const store = setup();
    store.setTool("brush");
    drag(store, [0, 0], [2, 0]);
    store.setTool("select");
    drag(store, [0, 0], [2, 0]);
    drag(store, [1, 0], [4, 0]);
    drag(store, [7, 3], [7, 3], { button: 2 });
    expect(store.getState().floating).not.toBeNull();
  });

  it("picks nothing up with the Dropper", () => {
    const store = setup();
    setCell(activeLayer(store.getState().plate).grid, 2, 1, { char: "z", fg: 6, bg: 7 });
    store.setTool("dropper");
    pointerDown(store, at(2, 1, { button: 2 }));
    pointerUp(store, at(2, 1, { button: 2 }));
    expect(store.getState().brush.char).toBe("a");
  });

  it("starts no path with the Spline", () => {
    const store = setup();
    store.setTool("spline");
    drag(store, [2, 1], [4, 1], { button: 2 });
    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toEqual([]);
  });

  it("takes hold of nothing with the Crop or the Reference", () => {
    const store = setup(20, 10);
    store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
    store.moveReference({ x: 4, y: 2, width: 8, height: 4 });
    store.setTool("reference");
    drag(store, [6, 3], [9, 5], { button: 2, px: 60, py: 60 });
    expect(store.referenceFrame()).toEqual({ x: 4, y: 2, width: 8, height: 4 });
    store.setTool("crop");
    pointerDown(store, at(10, 5, { button: 2, px: 100, py: 100 }));
    expect(store.getState().drag).toBeNull();
  });
});

describe("canvasPointer", () => {
  const keys = (alt = false, shift = false) => ({ alt, shift });

  it("is the pipette with the Dropper, held key or not", () => {
    const store = setup();
    store.setTool("dropper");
    expect(canvasPointer(store.getState(), keys(), null)).toBe("pick");
  });

  it("is the pipette with Alt and a painting tool, and only then", () => {
    const store = setup();
    for (const tool of ["brush", "erase", "fill", "line", "box", "ellipse"] as const) {
      store.setTool(tool);
      expect(canvasPointer(store.getState(), keys(true), null)).toBe("pick");
      expect(canvasPointer(store.getState(), keys(), null)).toBe("cross");
    }
    // Mid-stroke Alt picks nothing up, so it shows nothing.
    store.setTool("brush");
    pointerDown(store, at(1, 1));
    expect(canvasPointer(store.getState(), keys(true), null)).toBe("cross");
  });

  it("leaves the Stamp and the Text tool with the crosshair under Alt", () => {
    const store = setup();
    for (const tool of ["stamp", "type", "crop"] as const) {
      store.setTool(tool);
      expect(canvasPointer(store.getState(), keys(true, true), null)).toBe("cross");
    }
  });

  it("marks adding and subtracting with the selection tools, Shift first", () => {
    const store = setup();
    for (const tool of ["select", "lasso"] as const) {
      store.setTool(tool);
      expect(canvasPointer(store.getState(), keys(false, true), null)).toBe("add");
      expect(canvasPointer(store.getState(), keys(true), null)).toBe("subtract");
      expect(canvasPointer(store.getState(), keys(true, true), null)).toBe("add");
      expect(canvasPointer(store.getState(), keys(), null)).toBe("cross");
    }
  });

  it("keeps a marquee's mark while it is dragged, keys let go or not", () => {
    const store = setup();
    store.setTool("select");
    pointerDown(store, at(0, 0, { altKey: true }));
    pointerMove(store, at(2, 1, { altKey: true }));
    expect(canvasPointer(store.getState(), keys(), null)).toBe("subtract");
  });

  it("marks the Spline's Alt by what is under the pointer", () => {
    const store = setup(20, 10);
    store.setTool("spline");
    const spline = createSpline([splinePoint(2, 2), splinePoint(10, 2)]);
    store.set({ plate: { ...store.getState().plate, splines: [spline] } });
    const metrics = at(0, 0).metrics;
    const over = (cx: number, cy: number) => ({ px: cx * 10, py: cy * 20, metrics });
    expect(canvasPointer(store.getState(), keys(true), over(2, 2))).toBe("subtract");
    expect(canvasPointer(store.getState(), keys(true), over(6, 2))).toBe("add");
    expect(canvasPointer(store.getState(), keys(true), over(6, 6))).toBe("cross");
    expect(canvasPointer(store.getState(), keys(), over(6, 2))).toBe("move");
    expect(canvasPointer(store.getState(), keys(), over(2, 2))).toBe("cross");
  });

  it("shows the move pointer over a spline's line, but not while one is being drawn", () => {
    const store = setup(20, 10);
    store.setTool("spline");
    const spline = createSpline([splinePoint(2, 2), splinePoint(10, 2)]);
    store.set({ plate: { ...store.getState().plate, splines: [spline] } });
    const metrics = at(0, 0).metrics;
    const over = { px: 60, py: 40, metrics };
    expect(canvasPointer(store.getState(), keys(), over)).toBe("move");
    store.startDraft({ x: 15, y: 8 });
    expect(canvasPointer(store.getState(), keys(), over)).toBe("cross");
  });
});

describe("Replace mode", () => {
  /** A row of cells: a red # on blue, a blue # on black, an empty cell on blue, a green # on green. */
  function painted(): EditorStore {
    const store = setup();
    const grid = activeLayer(store.getState().plate).grid;
    setCell(grid, 0, 0, { char: "#", fg: 1, bg: 4 });
    setCell(grid, 1, 0, { char: "#", fg: 4, bg: 0 });
    setCell(grid, 2, 0, { char: EMPTY, fg: 4, bg: 4 });
    setCell(grid, 3, 0, { char: "#", fg: 2, bg: 2, attrs: ATTR_ITALIC });
    // Find blue, paint cyan.
    store.setBrushColor("fg", 6);
    store.setBrushColor("bg", 4);
    store.setPaintMode("replace");
    return store;
  }
  const cell = (store: EditorStore, x: number) =>
    getCell(activeLayer(store.getState().plate).grid, x, 0);

  it("turns the background color to the foreground color along a brush stroke, and nothing else", () => {
    const store = painted();
    store.setTool("brush");
    drag(store, [0, 0], [3, 0]);
    expect(cell(store, 0)).toMatchObject({ char: "#", fg: 1, bg: 6 });
    expect(cell(store, 1)).toMatchObject({ char: "#", fg: 6, bg: 0 });
    // An empty cell's foreground shows nowhere, so it is left alone.
    expect(cell(store, 2)).toMatchObject({ char: EMPTY, fg: 4, bg: 6 });
    expect(cell(store, 3)).toEqual({ char: "#", fg: 2, bg: 2, attrs: ATTR_ITALIC });
    expect(store.undoLabel).toBe("Replace color");
  });

  it("looks only where Affects says", () => {
    const store = painted();
    store.setTool("brush");
    store.setApply({ bg: false });
    drag(store, [0, 0], [1, 0]);
    expect(cell(store, 0)).toMatchObject({ fg: 1, bg: 4 });
    expect(cell(store, 1)).toMatchObject({ fg: 6, bg: 0 });
  });

  it("runs along a line and around a box, under their own tools", () => {
    const line = painted();
    line.setTool("line");
    drag(line, [0, 0], [1, 0]);
    expect(cell(line, 0)).toMatchObject({ char: "#", bg: 6 });
    expect(line.undoLabel).toBe("Replace color");

    const box = painted();
    box.setTool("box");
    drag(box, [0, 0], [1, 1]);
    expect(cell(box, 1)).toMatchObject({ char: "#", fg: 6 });
    expect(box.undoLabel).toBe("Replace color");
  });

  it("leaves the fill alone, which is not a painting tool", () => {
    const store = painted();
    store.setTool("fill");
    pointerDown(store, at(0, 0));
    pointerUp(store, at(0, 0));
    expect(cell(store, 0)).toMatchObject({ char: "a", fg: 6, bg: 4 });
  });

  it("lays down the brush's character again once the mode is Paint", () => {
    const store = painted();
    store.setTool("brush");
    store.setPaintMode("paint");
    drag(store, [0, 0], [0, 0]);
    expect(cell(store, 0)).toMatchObject({ char: "a", fg: 6, bg: 4 });
    expect(store.undoLabel).toBe("Paint");
  });
});

/**
 * A wide glyph is one cell two columns wide. A stroke that keeps the
 * character it passes over -- Char off, or Replace -- acts on the glyph
 * from either half, as Fill and Erase do. A stroke that brings a
 * character of its own writes it in the column under the pointer.
 */
describe("a stroke on a wide glyph's right half", () => {
  function withEmoji(): EditorStore {
    const store = setup();
    const grid = activeLayer(store.getState().plate).grid;
    setCell(grid, 2, 0, { char: "😀", fg: 1, bg: 4 });
    store.setTool("brush");
    return store;
  }
  const cell = (store: EditorStore, x: number) =>
    getCell(activeLayer(store.getState().plate).grid, x, 0);
  const click = (store: EditorStore, x: number) => {
    pointerDown(store, at(x, 0));
    pointerUp(store, at(x, 0));
  };

  it("recolours the whole glyph with Char off", () => {
    const store = withEmoji();
    store.setApply({ char: false, fg: false });
    click(store, 3);
    expect(row(store, 0)).toBe("..😀>....");
    expect(cell(store, 2)).toMatchObject({ char: "😀", fg: 1, bg: 2 });
    expect(cell(store, 3)).toMatchObject({ char: WIDE_CONT, bg: 2 });
  });

  it("recolours the foreground of the whole glyph", () => {
    const store = withEmoji();
    store.setApply({ char: false, bg: false });
    click(store, 3);
    expect(cell(store, 2)).toMatchObject({ char: "😀", fg: 1, bg: 4 });
    store.setBrushColor("fg", 5);
    click(store, 3);
    expect(cell(store, 2)).toMatchObject({ char: "😀", fg: 5, bg: 4 });
  });

  it("keeps the glyph whole through a drag begun on its right half", () => {
    const store = withEmoji();
    store.setApply({ char: false, fg: false });
    drag(store, [3, 0], [6, 0]);
    expect(row(store, 0)).toBe("..😀>....");
    for (const x of [2, 3, 4, 5, 6]) expect(cell(store, x).bg).toBe(2);
  });

  it("recolours every glyph a drag crosses, wherever each one stands", () => {
    const store = withEmoji();
    // Its left half is an odd number of columns from the first one's.
    setCell(activeLayer(store.getState().plate).grid, 5, 0, { char: "🐱", fg: 1, bg: 4 });
    store.setApply({ char: false, fg: false });
    drag(store, [0, 0], [7, 0]);
    expect(row(store, 0)).toBe("..😀>.🐱>.");
    expect(cell(store, 2).bg).toBe(2);
    expect(cell(store, 5).bg).toBe(2);
  });

  it("replaces the colour of the whole glyph in Replace mode", () => {
    const store = withEmoji();
    store.setBrushColor("fg", 6);
    store.setBrushColor("bg", 4);
    store.setPaintMode("replace");
    click(store, 3);
    expect(cell(store, 2)).toMatchObject({ char: "😀", bg: 6 });
    expect(cell(store, 3)).toMatchObject({ char: WIDE_CONT, bg: 6 });
  });

  it("writes a character of the brush's own in the right half's column", () => {
    const store = withEmoji();
    click(store, 3);
    expect(row(store, 0)).toBe("...a....");
  });
});
