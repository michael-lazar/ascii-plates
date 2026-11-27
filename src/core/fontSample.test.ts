import { describe, expect, it } from "vitest";
import { directColor } from "@/core/colors";
import { FONT_STRIP, previewGrid, sampleGrid } from "@/core/fontSample";
import { ATTR_BOLD, ATTR_ITALIC, getCell, setCell } from "@/core/grid";
import { textToGrid } from "@/core/transfer";
import { setAmbiguousWidth } from "@/core/unicode";

const RED = directColor(200, 0, 0);

describe("sampleGrid", () => {
  it("leaves a cell of room on every side", () => {
    const grid = sampleGrid();
    expect(grid.width).toBe(39);
    expect(grid.height).toBe(13);
    expect(getCell(grid, 0, 1).char).toBe("");
    expect(getCell(grid, 1, 1).char).toBe("A");
    expect(getCell(grid, 37, 1).char).toBe("9");
    expect(getCell(grid, 38, 1).char).toBe("");
  });

  it("keeps its boxes a column to a character in a document set to wide", () => {
    setAmbiguousWidth(2);
    try {
      const grid = sampleGrid();
      expect(grid.width).toBe(39);
      expect(getCell(grid, 1, 5).char).toBe("┌");
      expect(getCell(grid, 2, 5).char).toBe("─");
      expect(getCell(grid, 17, 5).char).toBe("┐");
    } finally {
      setAmbiguousWidth(1);
    }
  });

  it("has a strip short enough for a row of the list", () => {
    expect([...FONT_STRIP].length).toBeLessThanOrEqual(24);
  });
});

describe("previewGrid", () => {
  it("returns the grid itself when there is nothing to change", () => {
    const grid = textToGrid("ab");
    expect(previewGrid(grid, 0, null, RED)).toBe(grid);
  });

  it("sets the styles on every character and leaves the empty cells alone", () => {
    const grid = textToGrid("a b");
    const out = previewGrid(grid, ATTR_BOLD | ATTR_ITALIC, null, RED);
    expect(getCell(out, 0, 0).attrs).toBe(ATTR_BOLD | ATTR_ITALIC);
    expect(getCell(out, 1, 0).attrs).toBeUndefined();
    expect(getCell(grid, 0, 0).attrs).toBeUndefined();
  });

  it("keeps a style a cell already had", () => {
    const grid = textToGrid("a");
    setCell(grid, 0, 0, { ...getCell(grid, 0, 0), attrs: ATTR_ITALIC });
    expect(getCell(previewGrid(grid, ATTR_BOLD, null, RED), 0, 0).attrs).toBe(
      ATTR_BOLD | ATTR_ITALIC,
    );
  });

  it("marks the characters picked out as missing", () => {
    const grid = textToGrid("a─");
    const out = previewGrid(grid, 0, (char) => char === "─", RED);
    expect(getCell(out, 0, 0).fg).toBe(getCell(grid, 0, 0).fg);
    expect(getCell(out, 1, 0).fg).toBe(RED);
  });
});
