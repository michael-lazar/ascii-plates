import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import {
  ATTR_BOLD,
  ATTR_ITALIC,
  ATTR_UNDERLINE,
  anchorX,
  type Cell,
  cellWidth,
  clearCell,
  cloneGrid,
  copyRegion,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  gridsEqual,
  plainGrid,
  resizeGrid,
  setCell,
  WIDE_CONT,
} from "@/core/grid";

const FG = 1;
const BG = 2;

function cell(char: string, fg = FG, bg = BG): Cell {
  return { char, fg, bg };
}

/** Compact row dump: "." for empty, ">" for a continuation cell. */
function row(grid: Grid, y: number): string {
  let out = "";
  for (let x = 0; x < grid.width; x++) {
    const c = getCell(grid, x, y).char;
    out += c === EMPTY ? "." : c === WIDE_CONT ? ">" : c;
  }
  return out;
}

describe("cellWidth", () => {
  it("counts empty and continuation cells as one column", () => {
    expect(cellWidth(EMPTY)).toBe(1);
    expect(cellWidth(WIDE_CONT)).toBe(1);
  });

  it("follows grapheme width otherwise", () => {
    expect(cellWidth("a")).toBe(1);
    expect(cellWidth("漢")).toBe(2);
  });
});

describe("createGrid", () => {
  it("starts fully transparent", () => {
    const grid = createGrid(3, 2);
    expect(grid.chars).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      expect(grid.chars[i]).toBe(EMPTY);
      expect(grid.fg[i]).toBe(COLOR_INHERIT);
      expect(grid.bg[i]).toBe(COLOR_INHERIT);
    }
  });
});

describe("setCell", () => {
  let grid: Grid;
  beforeEach(() => {
    grid = createGrid(6, 1);
  });

  it("writes a narrow grapheme into one cell", () => {
    expect(setCell(grid, 2, 0, cell("a"))).toBe(true);
    expect(row(grid, 0)).toBe("..a...");
    expect(getCell(grid, 2, 0)).toEqual({ char: "a", fg: FG, bg: BG });
  });

  it("writes a wide grapheme as an anchor plus continuation", () => {
    expect(setCell(grid, 1, 0, cell("漢"))).toBe(true);
    expect(row(grid, 0)).toBe(".漢>...");
    expect(getCell(grid, 2, 0).char).toBe(WIDE_CONT);
    // The continuation carries the same colors, so the glyph paints as one.
    expect(getCell(grid, 2, 0).fg).toBe(FG);
    expect(getCell(grid, 2, 0).bg).toBe(BG);
  });

  it("refuses a wide grapheme that would overflow the right edge", () => {
    expect(setCell(grid, 5, 0, cell("漢"))).toBe(false);
    expect(row(grid, 0)).toBe("......");
  });

  it("refuses writes outside the grid", () => {
    expect(setCell(grid, -1, 0, cell("a"))).toBe(false);
    expect(setCell(grid, 0, 3, cell("a"))).toBe(false);
  });

  it("detaches a wide grapheme when overwriting its left half", () => {
    setCell(grid, 1, 0, cell("漢"));
    setCell(grid, 1, 0, cell("x"));
    expect(row(grid, 0)).toBe(".x....");
  });

  it("detaches a wide grapheme when overwriting its right half", () => {
    setCell(grid, 1, 0, cell("漢"));
    setCell(grid, 2, 0, cell("x"));
    expect(row(grid, 0)).toBe("..x...");
  });

  it("clears both neighbours when a wide grapheme straddles two others", () => {
    setCell(grid, 0, 0, cell("漢"));
    setCell(grid, 2, 0, cell("字"));
    expect(row(grid, 0)).toBe("漢>字>..");
    setCell(grid, 1, 0, cell("祖"));
    expect(row(grid, 0)).toBe(".祖>...");
  });

  it("never stores a continuation marker as a real grapheme", () => {
    setCell(grid, 0, 0, cell(WIDE_CONT));
    expect(getCell(grid, 0, 0).char).toBe(EMPTY);
  });
});

describe("styles", () => {
  it("reads a plain cell back without a style", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, cell("a"));
    expect(getCell(grid, 0, 0)).toEqual({ char: "a", fg: FG, bg: BG });
  });

  it("keeps a style with its grapheme", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { ...cell("a"), attrs: ATTR_BOLD | ATTR_ITALIC });
    expect(getCell(grid, 0, 0).attrs).toBe(ATTR_BOLD | ATTR_ITALIC);
  });

  it("styles both halves of a wide grapheme", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 0, 0, { ...cell("漢"), attrs: ATTR_UNDERLINE });
    expect(getCell(grid, 0, 0).attrs).toBe(ATTR_UNDERLINE);
    expect(getCell(grid, 1, 0).attrs).toBe(ATTR_UNDERLINE);
  });

  it("drops a style that has no grapheme to belong to", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: EMPTY, fg: FG, bg: BG, attrs: ATTR_BOLD });
    expect(getCell(grid, 0, 0).attrs).toBeUndefined();
  });

  it("drops bits that are not a style", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { ...cell("a"), attrs: 0xc0 | ATTR_BOLD });
    expect(getCell(grid, 0, 0).attrs).toBe(ATTR_BOLD);
  });

  it("clears the style with the cell", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { ...cell("a"), attrs: ATTR_BOLD });
    clearCell(grid, 0, 0);
    expect(grid.attrs[0]).toBe(0);
  });

  it("tells grids apart by style alone", () => {
    const a = createGrid(1, 1);
    setCell(a, 0, 0, cell("a"));
    const b = cloneGrid(a);
    expect(gridsEqual(a, b)).toBe(true);
    setCell(b, 0, 0, { ...cell("a"), attrs: ATTR_BOLD });
    expect(gridsEqual(a, b)).toBe(false);
  });

  it("copies styles with a region", () => {
    const grid = createGrid(3, 1);
    setCell(grid, 1, 0, { ...cell("a"), attrs: ATTR_ITALIC });
    expect(getCell(copyRegion(grid, 1, 0, 1, 1), 0, 0).attrs).toBe(ATTR_ITALIC);
  });
});

describe("clearCell", () => {
  it("erases both halves of a wide grapheme from either side", () => {
    for (const from of [1, 2]) {
      const grid = createGrid(4, 1);
      setCell(grid, 1, 0, cell("漢"));
      clearCell(grid, from, 0);
      expect(row(grid, 0)).toBe("....");
    }
  });

  it("resets colors to transparent", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, cell("a"));
    clearCell(grid, 0, 0);
    expect(getCell(grid, 0, 0)).toEqual({ char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT });
  });
});

describe("anchorX", () => {
  it("maps a continuation cell back to its anchor", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, cell("漢"));
    expect(anchorX(grid, 1, 0)).toBe(1);
    expect(anchorX(grid, 2, 0)).toBe(1);
    expect(anchorX(grid, 3, 0)).toBe(3);
  });
});

describe("copyRegion", () => {
  it("extracts a sub-rectangle", () => {
    const grid = createGrid(4, 2);
    setCell(grid, 1, 1, cell("a"));
    const out = copyRegion(grid, 1, 1, 2, 1);
    expect(row(out, 0)).toBe("a.");
  });

  it("drops a wide grapheme clipped by the right edge rather than half-copying it", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 1, 0, cell("漢"));
    const out = copyRegion(grid, 0, 0, 2, 1);
    expect(row(out, 0)).toBe("..");
  });

  it("keeps a wide grapheme whose anchor is clipped away from leaking in", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 0, 0, cell("漢"));
    const out = copyRegion(grid, 1, 0, 2, 1);
    expect(row(out, 0)).toBe("..");
  });

  it("fills out-of-range cells as transparent", () => {
    const grid = createGrid(2, 1);
    const out = copyRegion(grid, 0, 0, 4, 1);
    expect(row(out, 0)).toBe("....");
  });
});

describe("resizeGrid", () => {
  it("keeps content anchored at the top-left when growing", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, cell("a"));
    const out = resizeGrid(grid, 4, 2);
    expect(out.width).toBe(4);
    expect(out.height).toBe(2);
    expect(row(out, 0)).toBe("a...");
  });

  it("truncates when shrinking", () => {
    const grid = createGrid(4, 1);
    setCell(grid, 3, 0, cell("a"));
    expect(row(resizeGrid(grid, 2, 1), 0)).toBe("..");
  });
});

describe("plainGrid", () => {
  it("keeps the characters and drops the colours and attributes", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 1, attrs: ATTR_BOLD | ATTR_UNDERLINE });
    const plain = plainGrid(grid, true);

    expect(getCell(plain, 0, 0)).toEqual({ char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(getCell(plain, 1, 0)).toEqual({ char: EMPTY, fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(getCell(grid, 0, 0).fg).toBe(4);
  });

  it("leaves every background transparent with the Background hidden", () => {
    const grid = createGrid(1, 1);
    setCell(grid, 0, 0, { char: "a", fg: 4, bg: 1 });

    expect(getCell(plainGrid(grid, false), 0, 0).bg).toBe(COLOR_INHERIT);
  });
});

describe("cloneGrid / gridsEqual", () => {
  it("clones independently", () => {
    const grid = createGrid(2, 1);
    setCell(grid, 0, 0, cell("a"));
    const copy = cloneGrid(grid);
    expect(gridsEqual(grid, copy)).toBe(true);
    setCell(copy, 1, 0, cell("b"));
    expect(gridsEqual(grid, copy)).toBe(false);
    expect(row(grid, 0)).toBe("a.");
  });

  it("treats different sizes as unequal", () => {
    expect(gridsEqual(createGrid(2, 1), createGrid(1, 2))).toBe(false);
  });
});
