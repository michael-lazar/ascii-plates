import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import {
  ATTR_BOLD,
  ATTR_UNDERLINE,
  type Cell,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { Transaction } from "@/core/history";
import { createLayer, resetLayerIds } from "@/core/layer";
import {
  canPaint,
  copySelection,
  eraseCell,
  eraseCellParts,
  eraseSelection,
  fillPlanHolds,
  floodFill,
  type PaintContext,
  paintCell,
  paintLine,
  paintRun,
  planFill,
  sampleCell,
  stampGrid,
} from "@/core/paint";
import { activeLayer, compositePlate, createPlate, type Plate } from "@/core/plate";
import { linePoints, rectSelection, selectAll } from "@/core/selection";

const INK: Cell = { char: "a", fg: 1, bg: 2 };

function setup(width = 6, height = 3): { plate: Plate; ctx: PaintContext; tx: Transaction } {
  const plate = createPlate(width, height);
  plate.frame.border = BORDER_NONE_ID;
  const ctx: PaintContext = { plate, layerId: plate.activeLayerId, selection: null };
  return { plate, ctx, tx: new Transaction(plate) };
}

/** Compact row dump of the active layer. */
function row(plate: Plate, y: number): string {
  const grid = activeLayer(plate).grid;
  let out = "";
  for (let x = 0; x < grid.width; x++) {
    const c = getCell(grid, x, y).char;
    out += c === EMPTY ? "." : c === WIDE_CONT ? ">" : c;
  }
  return out;
}

function gridRow(grid: Grid, y: number): string {
  let out = "";
  for (let x = 0; x < grid.width; x++) {
    const c = getCell(grid, x, y).char;
    out += c === EMPTY ? "." : c === WIDE_CONT ? ">" : c;
  }
  return out;
}

beforeEach(() => {
  resetLayerIds();
});

describe("canPaint", () => {
  it("allows any in-bounds cell by default", () => {
    const { ctx } = setup();
    expect(canPaint(ctx, 0, 0)).toBe(true);
    expect(canPaint(ctx, 6, 0)).toBe(false);
    expect(canPaint(ctx, -1, 0)).toBe(false);
  });

  it("refuses a locked layer", () => {
    const { plate, ctx } = setup();
    activeLayer(plate).locked = true;
    expect(canPaint(ctx, 0, 0)).toBe(false);
  });

  it("refuses cells the layer mask blocks", () => {
    const { plate, ctx } = setup();
    const layer = activeLayer(plate);
    layer.mask = new Uint8Array(layer.grid.chars.length);
    layer.mask[0] = 1;
    expect(canPaint(ctx, 0, 0)).toBe(true);
    expect(canPaint(ctx, 1, 0)).toBe(false);
  });

  it("refuses cells outside the selection", () => {
    const { ctx } = setup();
    ctx.selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 6, 3);
    expect(canPaint(ctx, 1, 0)).toBe(true);
    expect(canPaint(ctx, 2, 0)).toBe(false);
  });
});

describe("paintCell", () => {
  it("writes a cell", () => {
    const { plate, ctx, tx } = setup();
    expect(paintCell(tx, ctx, 1, 0, INK)).toBe(true);
    expect(row(plate, 0)).toBe(".a....");
  });

  it("refuses a wide grapheme whose second column is unpaintable", () => {
    const { plate, ctx, tx } = setup();
    ctx.selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 6, 3);
    // Column 2 is outside the selection, so the glyph is refused whole.
    expect(paintCell(tx, ctx, 1, 0, { char: "漢", fg: 1, bg: 2 })).toBe(false);
    expect(row(plate, 0)).toBe("......");
  });

  it("writes a wide grapheme when both columns are available", () => {
    const { plate, ctx, tx } = setup();
    expect(paintCell(tx, ctx, 1, 0, { char: "漢", fg: 1, bg: 2 })).toBe(true);
    expect(row(plate, 0)).toBe(".漢>...");
  });
});

describe("eraseCell", () => {
  it("erases from either half of a wide grapheme", () => {
    for (const from of [1, 2]) {
      const { plate, ctx, tx } = setup();
      setCell(activeLayer(plate).grid, 1, 0, { char: "漢", fg: 1, bg: 2 });
      expect(eraseCell(tx, ctx, from, 0)).toBe(true);
      expect(row(plate, 0)).toBe("......");
    }
  });

  it("leaves the cell fully transparent", () => {
    const { plate, ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, INK);
    eraseCell(tx, ctx, 0, 0);
    expect(getCell(activeLayer(plate).grid, 0, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_INHERIT,
      bg: COLOR_INHERIT,
    });
  });
});

describe("eraseCellParts", () => {
  const BOLD_INK: Cell = { ...INK, attrs: ATTR_BOLD };

  it("clears only the background, and keeps the character and its color", () => {
    const { plate, ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, BOLD_INK);
    expect(eraseCellParts(tx, ctx, 0, 0, { char: false, fg: false, bg: true, attr: false })).toBe(
      true,
    );
    expect(getCell(activeLayer(plate).grid, 0, 0)).toEqual({
      char: "a",
      fg: 1,
      bg: COLOR_INHERIT,
      attrs: ATTR_BOLD,
    });
  });

  it("takes the attributes with the character, and leaves the colors", () => {
    const { plate, ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, BOLD_INK);
    eraseCellParts(tx, ctx, 0, 0, { char: true, fg: false, bg: false, attr: false });
    expect(getCell(activeLayer(plate).grid, 0, 0)).toEqual({ char: EMPTY, fg: 1, bg: 2 });
  });

  it("clears the attributes alone, and keeps the character and its colors", () => {
    const { plate, ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, BOLD_INK);
    expect(eraseCellParts(tx, ctx, 0, 0, { char: false, fg: false, bg: false, attr: true })).toBe(
      true,
    );
    expect(getCell(activeLayer(plate).grid, 0, 0)).toEqual({ char: "a", fg: 1, bg: 2 });
  });

  it("reports nothing erased when the parts asked for are already clear", () => {
    const { ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
    expect(eraseCellParts(tx, ctx, 0, 0, { char: false, fg: false, bg: true, attr: false })).toBe(
      false,
    );
  });

  it("recolors a wide grapheme whole, from either half", () => {
    const { plate, ctx, tx } = setup();
    setCell(activeLayer(plate).grid, 1, 0, { char: "漢", fg: 1, bg: 2 });
    eraseCellParts(tx, ctx, 2, 0, { char: false, fg: true, bg: false, attr: false });
    expect(row(plate, 0)).toBe(".漢>...");
    expect(getCell(activeLayer(plate).grid, 1, 0).fg).toBe(COLOR_INHERIT);
  });

  it("is a whole erase when every part is asked for", () => {
    const { plate, ctx, tx } = setup();
    paintCell(tx, ctx, 0, 0, BOLD_INK);
    eraseCellParts(tx, ctx, 0, 0, { char: true, fg: true, bg: true, attr: false });
    expect(getCell(activeLayer(plate).grid, 0, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_INHERIT,
      bg: COLOR_INHERIT,
    });
  });
});

describe("paintLine", () => {
  it("paints every cell along the run", () => {
    const { plate, ctx, tx } = setup();
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 3, y: 0 }, INK);
    expect(row(plate, 0)).toBe("aaaa..");
  });

  it("stops at the selection edge rather than clipping mid-stroke", () => {
    const { plate, ctx, tx } = setup();
    ctx.selection = rectSelection({ x: 0, y: 0, width: 2, height: 3 }, 6, 3);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 5, y: 0 }, INK);
    expect(row(plate, 0)).toBe("aa....");
  });
});

describe("the drawable region", () => {
  /** A plate with its frame on and its border shown. */
  function bordered(width = 20, height = 12) {
    const plate = createPlate(width, height);
    plate.frame.enabled = true;
    plate.frame.inset = { x: 4, y: 2 };
    const ctx: PaintContext = { plate, layerId: plate.activeLayerId, selection: null };
    return { plate, ctx, tx: new Transaction(plate) };
  }

  it("is the whole canvas, border and margin included", () => {
    const { ctx } = bordered();

    // The border sits at x=4..15, y=2..9, and none of it is out of bounds:
    // a drawing that breaks its own frame is a drawing.
    expect(canPaint(ctx, 0, 0)).toBe(true);
    expect(canPaint(ctx, 4, 2)).toBe(true); // on the border itself
    expect(canPaint(ctx, 5, 3)).toBe(true); // first interior cell
    expect(canPaint(ctx, 19, 11)).toBe(true); // far corner of the margin
  });

  it("paints into the margin", () => {
    const { plate, ctx, tx } = bordered();

    paintCell(tx, ctx, 1, 1, INK);

    expect(getCell(activeLayer(plate).grid, 1, 1).char).toBe("a");
  });

  it("lets a fill run out past the border", () => {
    const { plate, ctx, tx } = bordered();

    floodFill(tx, ctx, 6, 4, INK);

    // The layer is empty everywhere -- the border is an overlay, not a
    // cell on it -- so the fill is the whole canvas.
    expect(getCell(activeLayer(plate).grid, 5, 3).char).toBe("a");
    expect(getCell(activeLayer(plate).grid, 4, 2).char).toBe("a");
    expect(getCell(activeLayer(plate).grid, 0, 0).char).toBe("a");
  });

  it("carries a stroke right across the plate", () => {
    const { plate, ctx, tx } = bordered();

    paintRun(
      tx,
      ctx,
      Array.from({ length: 20 }, (_, x) => ({ x, y: 5 })),
      () => INK,
    );

    const grid = activeLayer(plate).grid;
    expect(getCell(grid, 2, 5).char).toBe("a");
    expect(getCell(grid, 5, 5).char).toBe("a");
    expect(getCell(grid, 17, 5).char).toBe("a");
  });

  it("still stops at the canvas edge", () => {
    const { ctx } = bordered();

    expect(canPaint(ctx, -1, 0)).toBe(false);
    expect(canPaint(ctx, 20, 0)).toBe(false);
    expect(canPaint(ctx, 0, 12)).toBe(false);
  });
});

describe("floodFill", () => {
  it("fills a contiguous region of matching cells", () => {
    const { plate, ctx, tx } = setup(4, 2);
    expect(floodFill(tx, ctx, 0, 0, INK)).toBe(8);
    expect(row(plate, 0)).toBe("aaaa");
    expect(row(plate, 1)).toBe("aaaa");
  });

  it("stops at cells that do not match the seed", () => {
    const { plate, ctx, tx } = setup(5, 1);
    setCell(activeLayer(plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    floodFill(tx, ctx, 0, 0, INK);
    expect(row(plate, 0)).toBe("aa#..");
  });

  it("tells a styled cell from a plain one", () => {
    const { plate, ctx, tx } = setup(4, 1);
    paintCell(tx, ctx, 0, 0, INK);
    paintCell(tx, ctx, 1, 0, { ...INK, attrs: ATTR_BOLD });
    paintCell(tx, ctx, 2, 0, INK);
    expect(floodFill(tx, ctx, 0, 0, { char: "#", fg: 1, bg: 2 })).toBe(1);
    expect(row(plate, 0)).toBe("#aa.");
  });

  it("restyles a region that differs from the fill only in style", () => {
    const { plate, ctx, tx } = setup(3, 1);
    for (let x = 0; x < 3; x++) paintCell(tx, ctx, x, 0, INK);
    expect(floodFill(tx, ctx, 0, 0, { ...INK, attrs: ATTR_BOLD })).toBe(3);
    expect(getCell(activeLayer(plate).grid, 2, 0).attrs).toBe(ATTR_BOLD);
  });

  it("does nothing when the seed already matches the fill", () => {
    const { ctx, tx } = setup(3, 1);
    paintCell(tx, ctx, 0, 0, INK);
    expect(floodFill(tx, ctx, 0, 0, INK)).toBe(0);
  });

  it("stays inside the selection", () => {
    const { plate, ctx, tx } = setup(5, 1);
    ctx.selection = rectSelection({ x: 0, y: 0, width: 3, height: 1 }, 5, 1);
    floodFill(tx, ctx, 0, 0, INK);
    expect(row(plate, 0)).toBe("aaa..");
  });

  it("steps two columns when filling with a double-width character", () => {
    const { plate, ctx, tx } = setup(5, 1);
    expect(floodFill(tx, ctx, 0, 0, { char: "漢", fg: 1, bg: 2 })).toBe(2);
    // The odd trailing column is left alone rather than half-covered.
    expect(row(plate, 0)).toBe("漢>漢>.");
  });

  it("matches on colors as well as the grapheme", () => {
    const { plate, ctx, tx } = setup(4, 1);
    setCell(activeLayer(plate).grid, 1, 0, { char: EMPTY, fg: 9, bg: 9 });
    floodFill(tx, ctx, 0, 0, INK);
    // The recolored blank at x=1 is a different cell, so the fill stops.
    expect(row(plate, 0)).toBe("a...");
  });

  describe("with a double-width character", () => {
    const WIDE: Cell = { char: "漢", fg: 1, bg: 2 };

    it("phases the columns on the cell that was clicked", () => {
      const { plate, ctx, tx } = setup(6, 1);

      // Clicking column 1 puts the glyphs on the odd columns, not the even
      // ones a left-to-right run would have chosen.
      floodFill(tx, ctx, 1, 0, WIDE);

      expect(row(plate, 0)).toBe(".漢>漢>.");
    });

    it("keeps the same phase on every row", () => {
      const { plate, ctx, tx } = setup(6, 2);
      // A notch on the second row would otherwise restart the phase there.
      setCell(activeLayer(plate).grid, 0, 1, { char: "#", fg: 1, bg: 2 });

      floodFill(tx, ctx, 0, 0, WIDE);

      expect(row(plate, 0)).toBe("漢>漢>漢>");
      // Row 1 starts at column 1, but the glyphs stay on the even columns.
      expect(row(plate, 1)).toBe("#.漢>漢>");
    });

    it("will not place a glyph whose second column is outside the region", () => {
      const { plate, ctx, tx } = setup(4, 1);
      // The region is columns 0 and 1 only; column 2 is something else.
      setCell(activeLayer(plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
      setCell(activeLayer(plate).grid, 1, 0, { char: "#", fg: 1, bg: 2 });

      floodFill(tx, ctx, 0, 0, WIDE);

      // Column 0 is empty and in the region, but column 1 is not, so
      // placing the glyph would overwrite it. Leave column 0 alone.
      expect(row(plate, 0)).toBe(".##.");
    });

    it("leaves an odd trailing column rather than half-covering it", () => {
      const { plate, ctx, tx } = setup(5, 1);

      expect(floodFill(tx, ctx, 0, 0, WIDE)).toBe(2);

      expect(row(plate, 0)).toBe("漢>漢>.");
    });

    it("stays inside the selection", () => {
      const { plate, ctx, tx } = setup(6, 1);
      ctx.selection = rectSelection({ x: 0, y: 0, width: 3, height: 1 }, 6, 1);

      floodFill(tx, ctx, 0, 0, WIDE);

      // Only one glyph fits in three columns without spilling out.
      expect(row(plate, 0)).toBe("漢>....");
    });
  });

  describe("options", () => {
    it("reaches every identical cell on the layer when not contiguous", () => {
      const { plate, ctx, tx } = setup(5, 1);
      setCell(activeLayer(plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
      expect(floodFill(tx, ctx, 0, 0, INK, { contiguous: false })).toBe(4);
      expect(row(plate, 0)).toBe("aa#aa");
    });

    it("stops at a cell that differs only in its color", () => {
      const { plate, ctx, tx } = setup(3, 1);
      const grid = activeLayer(plate).grid;
      setCell(grid, 0, 0, { char: "#", fg: 9, bg: 2 });
      setCell(grid, 1, 0, { char: "#", fg: 8, bg: 2 });
      setCell(grid, 2, 0, { char: "#", fg: 9, bg: 2 });
      expect(floodFill(tx, ctx, 0, 0, INK)).toBe(1);
      expect(row(plate, 0)).toBe("a##");
    });

    it("composes the written cell from the clicked one", () => {
      const { plate, ctx, tx } = setup(3, 1);
      const grid = activeLayer(plate).grid;
      for (const x of [0, 1, 2]) setCell(grid, x, 0, { char: "#", fg: 9, bg: 2 });
      const recolor = (existing: Cell): Cell => ({ ...existing, fg: 4 });
      floodFill(tx, ctx, 0, 0, recolor);
      expect(row(plate, 0)).toBe("###");
      expect([0, 1, 2].map((x) => getCell(grid, x, 0).fg)).toEqual([4, 4, 4]);
    });
  });
});

describe("planFill", () => {
  it("names the region and the cells it would write, and writes nothing", () => {
    const { plate, ctx } = setup(4, 1);
    setCell(activeLayer(plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    const plan = planFill(ctx, 0, 0, INK);
    expect(plan?.region).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(plan?.spots.map((spot) => spot.x)).toEqual([0, 1]);
    expect(row(plate, 0)).toBe("..#.");
  });

  it("keeps the region but writes nothing when the cell already holds the brush", () => {
    const { plate, ctx } = setup(3, 1);
    for (const x of [0, 1, 2]) setCell(activeLayer(plate).grid, x, 0, INK);
    const plan = planFill(ctx, 0, 0, INK);
    expect(plan?.region).toHaveLength(3);
    expect(plan?.spots).toEqual([]);
  });

  it("is null over a cell that cannot be painted", () => {
    const { ctx } = setup(3, 1);
    ctx.selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 3, 1);
    expect(planFill(ctx, 0, 0, INK)).toBeNull();
  });
});

describe("fillPlanHolds", () => {
  it("holds over any cell of the region, and nowhere else", () => {
    const { plate, ctx } = setup(4, 2);
    setCell(activeLayer(plate).grid, 2, 0, { char: "#", fg: 1, bg: 2 });
    const plan = planFill(ctx, 0, 0, INK)!;
    expect(fillPlanHolds(plan, { x: 0, y: 0 }, 3, 1)).toBe(true);
    expect(fillPlanHolds(plan, { x: 0, y: 0 }, 3, 0)).toBe(true);
    expect(fillPlanHolds(plan, { x: 0, y: 0 }, 2, 0)).toBe(false);
  });

  it("holds for a wide glyph only in step with the column it was made from", () => {
    const { ctx } = setup(6, 1);
    const plan = planFill(ctx, 0, 0, { char: "漢", fg: 1, bg: 2 })!;
    expect(fillPlanHolds(plan, { x: 0, y: 0 }, 2, 0)).toBe(true);
    expect(fillPlanHolds(plan, { x: 0, y: 0 }, 1, 0)).toBe(false);
  });
});

describe("paintRun", () => {
  it("steps two columns for a double-width brush", () => {
    const { plate, ctx, tx } = setup(9, 1);
    const wide: Cell = { char: "漢", fg: 1, bg: 2 };
    const points = Array.from({ length: 9 }, (_, x) => ({ x, y: 0 }));
    expect(paintRun(tx, ctx, points, () => wide)).toBe(4);
    expect(row(plate, 0)).toBe("漢>漢>漢>漢>.");
  });

  it("leaves no gaps when the stroke travels leftwards", () => {
    // A shallow leftward drag walks a row in descending columns. Treating
    // "left of the last column" as already covered dropped all of them.
    const { plate, ctx, tx } = setup(6, 2);
    const points = linePoints(5, 0, 0, 1);

    paintRun(tx, ctx, points, () => INK);

    // The line starts at the right of row 0 and ends at the left of row 1.
    expect(row(plate, 0)).toBe("...aaa");
    expect(row(plate, 1)).toBe("aaa...");
  });

  it("leaves no gaps travelling leftwards and upwards", () => {
    const { plate, ctx, tx } = setup(6, 2);

    paintRun(tx, ctx, linePoints(5, 1, 0, 0), () => INK);

    expect(row(plate, 0)).toBe("aaa...");
    expect(row(plate, 1)).toBe("...aaa");
  });

  it("still spaces a wide brush travelling leftwards", () => {
    const { plate, ctx, tx } = setup(8, 1);
    const wide: Cell = { char: "漢", fg: 1, bg: 2 };
    const points = Array.from({ length: 8 }, (_, i) => ({ x: 7 - i, y: 0 }));

    paintRun(tx, ctx, points, () => wide);

    // Each glyph stands clear of the one before it rather than detaching it.
    expect(row(plate, 0)).toBe("漢>漢>漢>漢>");
  });

  it("steps one column for a narrow brush", () => {
    const { plate, ctx, tx } = setup(4, 1);
    const points = Array.from({ length: 4 }, (_, x) => ({ x, y: 0 }));
    expect(paintRun(tx, ctx, points, () => INK)).toBe(4);
    expect(row(plate, 0)).toBe("aaaa");
  });

  it("restarts the stride on each new row", () => {
    const { plate, ctx, tx } = setup(4, 2);
    const wide: Cell = { char: "漢", fg: 1, bg: 2 };
    paintRun(
      tx,
      ctx,
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ],
      () => wide,
    );
    expect(row(plate, 0)).toBe("漢>..");
    expect(row(plate, 1)).toBe("漢>..");
  });

  it("does not advance the stride past a refused write", () => {
    const { plate, ctx, tx } = setup(3, 1);
    const wide: Cell = { char: "漢", fg: 1, bg: 2 };
    // x=2 cannot hold a wide glyph, so the run ends with one placed.
    paintRun(
      tx,
      ctx,
      [
        { x: 2, y: 0 },
        { x: 0, y: 0 },
      ],
      () => wide,
    );
    expect(row(plate, 0)).toBe("漢>.");
  });
});

describe("eraseSelection", () => {
  it("clears the selected cells only", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 4, y: 0 }, INK);
    ctx.selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 5, 1);
    eraseSelection(tx, ctx, ctx.selection!.bounds);
    expect(row(plate, 0)).toBe("a..aa");
  });

  it("removes a wide grapheme once, not twice", () => {
    const { plate, ctx, tx } = setup(4, 1);
    setCell(activeLayer(plate).grid, 0, 0, { char: "漢", fg: 1, bg: 2 });
    ctx.selection = selectAll(4, 1);
    expect(eraseSelection(tx, ctx)).toBe(1);
    expect(row(plate, 0)).toBe("....");
  });
});

describe("stampGrid", () => {
  function source(): Grid {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { char: "x", fg: 1, bg: 2 });
    setCell(grid, 2, 0, { char: "z", fg: 1, bg: 2 });
    return grid; // middle cell is blank
  }

  it("over mode writes blanks too", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 4, y: 0 }, INK);
    stampGrid(tx, ctx, source(), 1, 0, "over");
    expect(row(plate, 0)).toBe("ax.za");
  });

  it("transparent mode leaves the destination under blanks", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 4, y: 0 }, INK);
    stampGrid(tx, ctx, source(), 1, 0, "transparent");
    expect(row(plate, 0)).toBe("axaza");
  });

  it("transparent mode sees through a plain typed space", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 4, y: 0 }, INK);
    const words = createGrid(3, 1);
    setCell(words, 0, 0, { char: "x", fg: 1, bg: COLOR_INHERIT });
    setCell(words, 1, 0, { char: " ", fg: 1, bg: COLOR_INHERIT });
    setCell(words, 2, 0, { char: "z", fg: 1, bg: COLOR_INHERIT });
    stampGrid(tx, ctx, words, 1, 0, "transparent");
    expect(row(plate, 0)).toBe("axaza");
  });

  it("transparent mode keeps a space that draws a line or a background", () => {
    const { plate, ctx, tx } = setup(3, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 2, y: 0 }, INK);
    const marks = createGrid(3, 1);
    setCell(marks, 0, 0, { char: " ", fg: 1, bg: COLOR_INHERIT, attrs: ATTR_UNDERLINE });
    setCell(marks, 1, 0, { char: " ", fg: 1, bg: 2 });
    setCell(marks, 2, 0, { char: " ", fg: 1, bg: COLOR_INHERIT, attrs: ATTR_BOLD });
    stampGrid(tx, ctx, marks, 0, 0, "transparent");
    expect(row(plate, 0)).toBe("  a");
  });

  it("under mode writes over a plain space", () => {
    const { plate, ctx, tx } = setup(3, 1);
    paintCell(tx, ctx, 1, 0, { char: " ", fg: 1, bg: COLOR_INHERIT });
    stampGrid(tx, ctx, source(), 0, 0, "under");
    expect(row(plate, 0)).toBe("x.z");
  });

  it("under mode only writes where the destination is empty", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintCell(tx, ctx, 1, 0, INK);
    stampGrid(tx, ctx, source(), 1, 0, "under");
    expect(row(plate, 0)).toBe(".a.z.");
  });

  it("clips a stamp that runs off the canvas", () => {
    const { plate, ctx, tx } = setup(4, 1);
    stampGrid(tx, ctx, source(), 3, 0, "transparent");
    expect(row(plate, 0)).toBe("...x");
  });
});

describe("copySelection", () => {
  it("lifts the bounding box of the selection", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 1, y: 0 }, { x: 3, y: 0 }, INK);
    const selection = rectSelection({ x: 1, y: 0, width: 3, height: 1 }, 5, 1)!;
    expect(gridRow(copySelection(plate, plate.activeLayerId, selection), 0)).toBe("aaa");
  });

  it("drops cells the stencil excludes rather than copying the box", () => {
    const { plate, ctx, tx } = setup(5, 1);
    paintLine(tx, ctx, { x: 0, y: 0 }, { x: 4, y: 0 }, INK);
    const mask = new Uint8Array(5);
    mask[0] = 1;
    mask[2] = 1;
    const selection = { width: 5, height: 1, mask, bounds: { x: 0, y: 0, width: 3, height: 1 } };
    expect(gridRow(copySelection(plate, plate.activeLayerId, selection), 0)).toBe("a.a");
  });
});

describe("sampleCell", () => {
  it("reads the composited cell", () => {
    const { plate, ctx, tx } = setup(4, 1);
    paintCell(tx, ctx, 1, 0, INK);
    expect(sampleCell(compositePlate(plate), 1, 0)).toEqual({ char: "a", fg: 1, bg: 2 });
  });

  it("reads the anchor when the dropper lands on a wide glyph's right half", () => {
    const { plate, ctx, tx } = setup(4, 1);
    paintCell(tx, ctx, 0, 0, { char: "漢", fg: 1, bg: 2 });
    expect(sampleCell(compositePlate(plate), 1, 0)!.char).toBe("漢");
  });

  it("returns null outside the grid", () => {
    const { plate } = setup(4, 1);
    expect(sampleCell(compositePlate(plate), 9, 0)).toBeNull();
  });
});

describe("layer isolation", () => {
  it("paints only on the targeted layer", () => {
    const { plate, tx } = setup(4, 1);
    const upper = createLayer(4, 1, "Layer 2");
    plate.layers.push(upper);
    const ctx: PaintContext = { plate, layerId: upper.id, selection: null };
    paintCell(tx, ctx, 0, 0, INK);
    expect(getCell(plate.layers[0]!.grid, 0, 0).char).toBe(EMPTY);
    expect(getCell(upper.grid, 0, 0).char).toBe("a");
  });
});

/**
 * A wide grapheme belongs to a selection or a mask only when both of its
 * halves are inside it. One the edge cuts through is not copied, cut,
 * moved, erased or written over by anything done inside the selection.
 */
describe("a wide grapheme cut by the edge of a selection", () => {
  const WIDE: Cell = { char: "漢", fg: 1, bg: 2 };

  /** "A漢B字C" across seven columns. */
  function lettered(): ReturnType<typeof setup> {
    const made = setup(7, 1);
    const grid = activeLayer(made.plate).grid;
    setCell(grid, 0, 0, { char: "A", fg: 1, bg: 2 });
    setCell(grid, 1, 0, WIDE);
    setCell(grid, 3, 0, { char: "B", fg: 1, bg: 2 });
    setCell(grid, 4, 0, { char: "字", fg: 1, bg: 2 });
    setCell(grid, 6, 0, { char: "C", fg: 1, bg: 2 });
    return made;
  }

  it("is not erased by a selection that ends on its left half", () => {
    const { plate, ctx, tx } = lettered();
    ctx.selection = rectSelection({ x: 2, y: 0, width: 3, height: 1 }, 7, 1);
    eraseSelection(tx, ctx, ctx.selection!.bounds);
    expect(row(plate, 0)).toBe("A漢>.字>C");
  });

  it("is copied no more than it is erased", () => {
    const { plate, ctx } = lettered();
    ctx.selection = rectSelection({ x: 2, y: 0, width: 3, height: 1 }, 7, 1);
    expect(gridRow(copySelection(plate, plate.activeLayerId, ctx.selection!), 0)).toBe(".B.");
  });

  it("is not erased from either half when the other is outside", () => {
    for (const x of [0, 1]) {
      const { plate, ctx, tx } = setup(4, 1);
      setCell(activeLayer(plate).grid, 0, 0, WIDE);
      ctx.selection = rectSelection({ x, y: 0, width: 1, height: 1 }, 4, 1);
      expect(eraseCell(tx, ctx, x, 0)).toBe(false);
      const recolor = { char: false, fg: true, bg: false, attr: false };
      expect(eraseCellParts(tx, ctx, x, 0, recolor)).toBe(false);
      expect(row(plate, 0)).toBe("漢>..");
    }
  });

  it("is not written through from its half inside the selection", () => {
    const { plate, ctx, tx } = setup(4, 1);
    setCell(activeLayer(plate).grid, 0, 0, WIDE);
    ctx.selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 4, 1);
    expect(paintCell(tx, ctx, 1, 0, INK)).toBe(false);
    expect(row(plate, 0)).toBe("漢>..");
  });

  it("is not written through by a wide glyph laid beside it", () => {
    const { plate, ctx, tx } = setup(5, 1);
    setCell(activeLayer(plate).grid, 2, 0, WIDE);
    ctx.selection = rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 5, 1);
    expect(paintCell(tx, ctx, 1, 0, { char: "字", fg: 1, bg: 2 })).toBe(false);
    expect(row(plate, 0)).toBe("..漢>.");
  });

  it("is not written through from the half a layer mask lets through", () => {
    const { plate, ctx, tx } = setup(4, 1);
    const layer = activeLayer(plate);
    setCell(layer.grid, 0, 0, WIDE);
    layer.mask = new Uint8Array([1, 0, 0, 0]);
    layer.maskEnabled = true;
    expect(paintCell(tx, ctx, 0, 0, INK)).toBe(false);
    expect(eraseCell(tx, ctx, 0, 0)).toBe(false);
    expect(row(plate, 0)).toBe("漢>..");
  });

  it("is still written over whole where both halves are inside", () => {
    const { plate, ctx, tx } = setup(4, 1);
    setCell(activeLayer(plate).grid, 0, 0, WIDE);
    ctx.selection = rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 4, 1);
    expect(paintCell(tx, ctx, 1, 0, INK)).toBe(true);
    expect(row(plate, 0)).toBe(".a..");
  });

  it("is blanked whole in a lasso copy that takes only one half", () => {
    const { plate } = setup(4, 2);
    const grid = activeLayer(plate).grid;
    for (const y of [0, 1]) {
      setCell(grid, 0, y, { char: "a", fg: 1, bg: 2 });
      setCell(grid, 1, y, WIDE);
      setCell(grid, 3, y, { char: "b", fg: 1, bg: 2 });
    }
    // The first row takes the anchor and not the tail, the second the tail and not the anchor.
    const mask = new Uint8Array(8);
    mask[0] = 1;
    mask[1] = 1;
    mask[4 + 2] = 1;
    mask[4 + 3] = 1;
    const selection = { width: 4, height: 2, mask, bounds: { x: 0, y: 0, width: 4, height: 2 } };
    const out = copySelection(plate, plate.activeLayerId, selection);
    expect(gridRow(out, 0)).toBe("a...");
    expect(gridRow(out, 1)).toBe("...b");
  });
});

describe("a lasso's block", () => {
  function lassoed(): { plate: Plate; ctx: PaintContext; tx: Transaction; block: Grid } {
    const made = setup(4, 2);
    paintLine(made.tx, made.ctx, { x: 0, y: 0 }, { x: 1, y: 0 }, INK);
    // An L: the whole first row of two, and the left cell of the second.
    const mask = new Uint8Array(8);
    mask[0] = 1;
    mask[1] = 1;
    mask[4] = 1;
    const selection = { width: 4, height: 2, mask, bounds: { x: 0, y: 0, width: 2, height: 2 } };
    return { ...made, block: copySelection(made.plate, made.plate.activeLayerId, selection) };
  }

  it("lands only the cells the lasso took, even in over mode", () => {
    const { plate, ctx, tx, block } = lassoed();
    const grid = activeLayer(plate).grid;
    setCell(grid, 2, 1, { char: "#", fg: 1, bg: 2 });
    setCell(grid, 3, 1, { char: "#", fg: 1, bg: 2 });
    stampGrid(tx, ctx, block, 2, 0, "over");
    expect(row(plate, 0)).toBe("aaaa");
    // The second row's right cell was outside the lasso: a hole, not a blank.
    expect(row(plate, 1)).toBe("...#");
  });

  it("still lands a blank the lasso took", () => {
    const { plate, ctx, tx, block } = lassoed();
    setCell(activeLayer(plate).grid, 2, 1, { char: "#", fg: 1, bg: 2 });
    stampGrid(tx, ctx, block, 2, 0, "over");
    expect(row(plate, 1)).toBe("....");
  });
});

describe("filling a wide glyph", () => {
  it("fills from either half, and only that glyph", () => {
    const { plate, ctx, tx } = setup(6, 1);
    const grid = activeLayer(plate).grid;
    setCell(grid, 0, 0, { char: "😀", fg: 1, bg: 2 });
    setCell(grid, 4, 0, { char: "🐱", fg: 1, bg: 2 });
    floodFill(tx, ctx, 1, 0, INK, { contiguous: false });
    expect(row(plate, 0)).toBe("aa..🐱>");
  });

  it("does not run down a column of other glyphs' right halves", () => {
    const { plate, ctx, tx } = setup(4, 2);
    const grid = activeLayer(plate).grid;
    setCell(grid, 0, 0, { char: "😀", fg: 1, bg: 2 });
    setCell(grid, 0, 1, { char: "🐱", fg: 1, bg: 2 });
    floodFill(tx, ctx, 1, 0, INK);
    expect(row(plate, 0)).toBe("aa..");
    expect(row(plate, 1)).toBe("🐱>..");
  });

  it("finds every copy of the glyph from its right half", () => {
    const { plate, ctx, tx } = setup(6, 1);
    const grid = activeLayer(plate).grid;
    setCell(grid, 0, 0, { char: "😀", fg: 1, bg: 2 });
    setCell(grid, 3, 0, { char: "😀", fg: 1, bg: 2 });
    floodFill(tx, ctx, 4, 0, INK, { contiguous: false });
    expect(row(plate, 0)).toBe("aa.aa.");
  });
});
