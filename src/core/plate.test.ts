import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { EMPTY, type Grid, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { createLayer, resetLayerIds } from "@/core/layer";
import {
  activeLayer,
  buildOverlay,
  clonePlate,
  compositePlate,
  createPlate,
  hasBorder,
  type Plate,
  plateBorderRect,
  textBlockWidth,
} from "@/core/plate";
import { createSpline, splinePoint } from "@/core/spline";
import { getTheme } from "@/core/themes";
import { withAmbiguousWidth } from "@/core/unicode";

/** Compact row dump: "." for empty, ">" for a continuation cell. */
function row(grid: Grid, y: number): string {
  let out = "";
  for (let x = 0; x < grid.width; x++) {
    const c = getCell(grid, x, y).char;
    out += c === EMPTY ? "." : c === WIDE_CONT ? ">" : c;
  }
  return out;
}

function dump(grid: Grid): string[] {
  return Array.from({ length: grid.height }, (_, y) => row(grid, y));
}

/** A small plate with a 1-cell inset, so the border hugs the edge. */
function smallPlate(): Plate {
  const plate = createPlate(8, 5);
  plate.border.inset = { x: 1, y: 1 };
  return plate;
}

beforeEach(() => {
  resetLayerIds();
});

describe("createPlate", () => {
  it("defaults to a horizontal sheet with one layer", () => {
    const plate = createPlate();
    expect(plate.width).toBe(50);
    expect(plate.height).toBe(16);
    expect(plate.layers).toHaveLength(1);
    expect(plate.activeLayerId).toBe(plate.layers[0]!.id);
    expect(activeLayer(plate)).toBe(plate.layers[0]);
  });

  it("starts with a rule, a visible Background and both text blocks empty", () => {
    const plate = createPlate();
    expect(hasBorder(plate)).toBe(true);
    expect(plate.backgroundVisible).toBe(true);
    expect(plate.title.text).toBe("");
    expect(plate.caption.text).toBe("");
  });

  it("takes its default colours from the theme", () => {
    const plate = createPlate();
    expect(plate.defaultColors).toMatchObject(getTheme(plate.themeId).defaultColors);
  });
});

describe("plateBorderRect", () => {
  it("insets equally on each axis", () => {
    const plate = createPlate(10, 6);
    plate.border.inset = { x: 2, y: 1 };
    expect(plateBorderRect(plate)).toEqual({ x: 2, y: 1, width: 6, height: 4 });
  });

  it("centres the rectangle, leaving an odd column inside it", () => {
    const plate = createPlate(11, 7);
    plate.border.inset = { x: 2, y: 2 };
    const rect = plateBorderRect(plate)!;

    // Equal margins on both sides; the odd column falls inside the border.
    expect(rect.x).toBe(2);
    expect(plate.width - (rect.x + rect.width)).toBe(2);
    expect(rect.y).toBe(2);
    expect(plate.height - (rect.y + rect.height)).toBe(2);
  });

  it("returns null when the inset leaves no room", () => {
    const plate = createPlate(4, 4);
    plate.border.inset = { x: 2, y: 2 };
    expect(plateBorderRect(plate)).toBeNull();
  });
});

describe("buildOverlay", () => {
  it("draws the border rectangle and nothing else", () => {
    expect(dump(buildOverlay(smallPlate()))).toEqual([
      "........",
      ".┌────┐.",
      ".│....│.",
      ".└────┘.",
      "........",
    ]);
  });

  it("honours the selected style", () => {
    const plate = smallPlate();
    plate.border.styleId = "double";
    expect(dump(buildOverlay(plate))[1]).toBe(".╔════╗.");
  });

  it("falls back to Single for a style the list no longer offers", () => {
    // The dashed weights, Block, Shade and Blank were dropped; a plate
    // saved with one of them still opens, framed in the default rule.
    const plate = smallPlate();
    plate.border.styleId = "dashed3";
    expect(dump(buildOverlay(plate))[1]).toBe(".┌────┐.");
  });

  it("draws nothing when the border is set to none", () => {
    const plate = smallPlate();
    plate.border.styleId = BORDER_NONE_ID;
    expect(dump(buildOverlay(plate)).join("")).toBe(".".repeat(40));
  });

  it("draws the rule and the lettering in the default ink on nothing", () => {
    const plate = smallPlate();
    plate.title.text = "T";
    const overlay = buildOverlay(plate);
    expect(getCell(overlay, 1, 1)).toEqual({ char: "┌", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    const titleRow = dump(overlay).findIndex((row) => row.includes("T"));
    const titleCol = dump(overlay)[titleRow]!.indexOf("T");
    expect(getCell(overlay, titleCol, titleRow)).toEqual({
      char: "T",
      fg: COLOR_DEFAULT,
      bg: COLOR_INHERIT,
    });
  });

  it("places the title above the border and the caption below it", () => {
    const plate = smallPlate();
    plate.title.text = "TOP";
    plate.caption.text = "LOW";
    expect(dump(buildOverlay(plate))).toEqual([
      "..TOP...",
      ".┌────┐.",
      ".│....│.",
      ".└────┘.",
      "..LOW...",
    ]);
  });

  it("centers text within the border span", () => {
    const plate = createPlate(10, 5);
    plate.border.inset = { x: 1, y: 1 };
    plate.title.text = "ab";
    expect(dump(buildOverlay(plate))[0]).toBe("....ab....");
  });

  it("stacks wrapped title lines upward from the border", () => {
    const plate = createPlate(8, 6);
    plate.border.inset = { x: 1, y: 2 };
    // Wrapping follows the border width; line breaks are typed by hand.
    plate.title.text = "aa\nbb";
    expect(dump(buildOverlay(plate)).slice(0, 2)).toEqual(["...aa...", "...bb..."]);
  });

  it("clips text that does not fit in the margin", () => {
    const plate = smallPlate();
    plate.title.text = "aa\nbb\ncc";
    // Only the last line lands on row 0; earlier lines fall off the top.
    expect(dump(buildOverlay(plate))[0]).toBe("...cc...");
  });

  it("sits directly against the border", () => {
    const plate = createPlate(8, 6);
    plate.border.inset = { x: 1, y: 2 };
    plate.title.text = "T";
    // Row 1 is the last row above the border on row 2.
    expect(dump(buildOverlay(plate))[1]).toBe("...T....");
  });
});

describe("a border where ambiguous characters are wide", () => {
  it("lays each glyph across two columns, the right edge ending on the edge", () => {
    expect(withAmbiguousWidth(2, () => dump(buildOverlay(smallPlate())))).toEqual([
      "........",
      ".┌>─>┐>.",
      ".│>..│>.",
      ".└>─>┘>.",
      "........",
    ]);
  });

  it("leaves a column of the rules open on a frame of odd width", () => {
    const plate = createPlate(9, 3);
    plate.border.inset = { x: 1, y: 0 };
    expect(withAmbiguousWidth(2, () => dump(buildOverlay(plate)))[0]).toBe(".┌>─>.┐>.");
  });
});

describe("textBlockWidth", () => {
  it("follows the border width", () => {
    expect(textBlockWidth(smallPlate())).toBe(6);
  });

  it("falls back to the canvas width with no border rect", () => {
    const plate = createPlate(4, 4);
    plate.border.inset = { x: 2, y: 2 };
    expect(textBlockWidth(plate)).toBe(4);
  });
});

describe("compositePlate", () => {
  it("draws art over the border, not the other way round", () => {
    const plate = smallPlate();
    setCell(activeLayer(plate).grid, 1, 1, { char: "x", fg: 1, bg: 2 });
    // The overlay sits at the bottom of the stack: a stroke carried across
    // the frame has to show, or drawing over the border does nothing.
    expect(dump(compositePlate(plate))[1]).toBe(".x────┐.");
  });

  it("shows the border wherever nothing has been drawn on it", () => {
    const plate = smallPlate();
    setCell(activeLayer(plate).grid, 2, 2, { char: "x", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[2]).toBe(".│x...│.");
  });

  it("lets art cover the title as well", () => {
    const plate = smallPlate();
    plate.title = { ...plate.title, text: "ABC" };
    const titleRow = dump(compositePlate(plate)).findIndex((row) => row.includes("A"));
    setCell(activeLayer(plate).grid, 2, titleRow, { char: "x", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[titleRow]![2]).toBe("x");
  });

  it("stacks layers bottom to top", () => {
    const plate = smallPlate();
    const upper = createLayer(plate.width, plate.height, "Layer 2");
    plate.layers.push(upper);
    setCell(plate.layers[0]!.grid, 2, 2, { char: "a", fg: 1, bg: COLOR_INHERIT });
    setCell(upper.grid, 2, 2, { char: "b", fg: 3, bg: COLOR_INHERIT });
    expect(getCell(compositePlate(plate), 2, 2)).toEqual({ char: "b", fg: 3, bg: COLOR_DEFAULT });
  });

  it("resolves every cell to a non-transparent color", () => {
    const grid = compositePlate(smallPlate());
    for (let i = 0; i < grid.chars.length; i++) {
      expect(grid.fg[i]).not.toBe(COLOR_INHERIT);
      expect(grid.bg[i]).not.toBe(COLOR_INHERIT);
    }
  });

  it("keeps wide graphemes intact through the composite", () => {
    const plate = createPlate(8, 3);
    plate.border.styleId = BORDER_NONE_ID;
    setCell(activeLayer(plate).grid, 1, 1, { char: "漢", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[1]).toBe(".漢>.....");
  });

  it("keeps a wide glyph whole where it straddles the border", () => {
    const plate = smallPlate();
    // The glyph at x=5 covers the right border column. It is on top, so
    // both of its halves survive and the frame gives way under them --
    // which is the one outcome that cannot leave half a glyph behind.
    setCell(activeLayer(plate).grid, 5, 2, { char: "漢", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[2]).toBe(".│...漢>.");
  });

  it("leaves untouched cells as Default, for the default colours to resolve", () => {
    const plate = createPlate(3, 1);
    plate.border.styleId = BORDER_NONE_ID;
    plate.defaultColors = { fg: 9, bg: 4 };
    expect(getCell(compositePlate(plate), 0, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_DEFAULT,
      bg: COLOR_DEFAULT,
    });
  });

  it("keeps Default on a cell painted in it, so the export can say so", () => {
    const plate = createPlate(3, 1);
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(getCell(compositePlate(plate), 0, 0)).toEqual({
      char: "a",
      fg: COLOR_DEFAULT,
      bg: COLOR_DEFAULT,
    });
  });
});

describe("compositePlate with the Background hidden", () => {
  function hidden(): Plate {
    const plate = smallPlate();
    plate.title.text = "T";
    plate.backgroundVisible = false;
    return plate;
  }

  it("drops the rule and the lettering with the paper", () => {
    expect(dump(compositePlate(hidden())).join("")).toBe(".".repeat(40));
  });

  it("leaves a background nothing painted transparent", () => {
    const plate = hidden();
    setCell(activeLayer(plate).grid, 2, 2, { char: "a", fg: 1, bg: COLOR_INHERIT });
    const out = compositePlate(plate);
    expect(getCell(out, 0, 0).bg).toBe(COLOR_INHERIT);
    // A glyph with no background of its own stands on nothing too.
    expect(getCell(out, 2, 2)).toEqual({ char: "a", fg: 1, bg: COLOR_INHERIT });
  });

  it("keeps a background that was painted, Default included", () => {
    const plate = hidden();
    setCell(activeLayer(plate).grid, 2, 2, { char: "a", fg: 1, bg: 3 });
    setCell(activeLayer(plate).grid, 3, 2, { char: "b", fg: 1, bg: COLOR_DEFAULT });
    const out = compositePlate(plate);
    expect(getCell(out, 2, 2).bg).toBe(3);
    expect(getCell(out, 3, 2).bg).toBe(COLOR_DEFAULT);
  });

  it("still inks a glyph painted Default", () => {
    const plate = hidden();
    setCell(activeLayer(plate).grid, 2, 2, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    expect(getCell(compositePlate(plate), 2, 2).fg).toBe(COLOR_DEFAULT);
  });
});

describe("splines and the art", () => {
  it("are nowhere in a flattened plate", () => {
    const plain = createPlate(10, 5);
    const guided = createPlate(10, 5);
    guided.splines = [
      createSpline([splinePoint(1, 1), splinePoint(5, 3), splinePoint(9, 1)]),
      createSpline([splinePoint(0, 0), splinePoint(9, 4)], true, 0),
    ];

    // The promise the whole feature rests on: a guide is drawn over the
    // artwork and is never any part of it.
    expect(compositePlate(guided)).toEqual(compositePlate(plain));
    expect(buildOverlay(guided)).toEqual(buildOverlay(plain));
  });

  it("are copied rather than shared when a plate is cloned", () => {
    const plate = createPlate(10, 5);
    plate.splines = [createSpline([splinePoint(1, 1), splinePoint(5, 3)])];
    const copy = clonePlate(plate);
    copy.splines[0]!.points[0]!.x = 99;
    expect(plate.splines[0]!.points[0]!.x).toBe(1);
  });
});
