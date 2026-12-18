import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import {
  ATTR_BOLD,
  ATTR_UNDERLINE,
  EMPTY,
  type Grid,
  getCell,
  setCell,
  WIDE_CONT,
} from "@/core/grid";
import { createLayer, resetLayerIds } from "@/core/layer";
import {
  activeLayer,
  BUILT_IN_DEFAULTS,
  buildOverlay,
  clonePlate,
  compositePlate,
  contentBounds,
  createPlate,
  hasBorder,
  type Plate,
  plateBorderRect,
  plateCellCleared,
  plateFromDefaults,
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

/** A plate with its frame on, which a new one leaves off. */
function framedPlate(width: number, height: number): Plate {
  const plate = createPlate(width, height);
  plate.frame.enabled = true;
  return plate;
}

/** A small framed plate with a 1-cell inset, so the border hugs the edge. */
function smallPlate(): Plate {
  const plate = framedPlate(8, 5);
  plate.frame.inset = { x: 1, y: 1 };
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

  it("starts with the frame off, a visible Background and both text blocks empty", () => {
    const plate = createPlate();
    expect(plate.frame.enabled).toBe(false);
    expect(hasBorder(plate)).toBe(false);
    expect(plate.backgroundVisible).toBe(true);
    expect(plate.title.text).toBe("");
    expect(plate.caption.text).toBe("");
  });

  it("takes its default colours from the theme", () => {
    const plate = createPlate();
    expect(plate.defaultColors).toMatchObject(getTheme(plate.themeId).defaultColors);
  });

  it("makes a fractional or out-of-range size whole and within the limits", () => {
    const plate = createPlate(80.5, 16.4);
    expect(plate.width).toBe(81);
    expect(plate.height).toBe(16);
    expect(plate.layers[0]!.grid.chars).toHaveLength(81 * 16);
    expect(createPlate(0, Number.NaN)).toMatchObject({ width: 1, height: 1 });
  });

  it("makes a fractional margin from the defaults whole", () => {
    const defaults = {
      ...BUILT_IN_DEFAULTS,
      frame: { ...BUILT_IN_DEFAULTS.frame, inset: { x: 2.6, y: -1 } },
    };
    const plate = plateFromDefaults(defaults, getTheme(BUILT_IN_DEFAULTS.themeId));
    expect(plate.frame.inset).toEqual({ x: 3, y: 0 });
  });
});

describe("plateBorderRect", () => {
  it("insets equally on each axis", () => {
    const plate = createPlate(10, 6);
    plate.frame.inset = { x: 2, y: 1 };
    expect(plateBorderRect(plate)).toEqual({ x: 2, y: 1, width: 6, height: 4 });
  });

  it("centres the rectangle, leaving an odd column inside it", () => {
    const plate = createPlate(11, 7);
    plate.frame.inset = { x: 2, y: 2 };
    const rect = plateBorderRect(plate)!;

    // Equal margins on both sides; the odd column falls inside the border.
    expect(rect.x).toBe(2);
    expect(plate.width - (rect.x + rect.width)).toBe(2);
    expect(rect.y).toBe(2);
    expect(plate.height - (rect.y + rect.height)).toBe(2);
  });

  it("returns null when the inset leaves no room", () => {
    const plate = createPlate(4, 4);
    plate.frame.inset = { x: 2, y: 2 };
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
    plate.frame.border = "double";
    expect(dump(buildOverlay(plate))[1]).toBe(".╔════╗.");
  });

  it("falls back to Single for a style the list no longer offers", () => {
    // The dashed weights, Block, Shade and Blank were dropped; a plate
    // saved with one of them still opens, framed in the default rule.
    const plate = smallPlate();
    plate.frame.border = "dashed3";
    expect(dump(buildOverlay(plate))[1]).toBe(".┌────┐.");
  });

  it("draws nothing when the border is set to none", () => {
    const plate = smallPlate();
    plate.frame.border = BORDER_NONE_ID;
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
    const plate = framedPlate(10, 5);
    plate.frame.inset = { x: 1, y: 1 };
    plate.title.text = "ab";
    expect(dump(buildOverlay(plate))[0]).toBe("....ab....");
  });

  it("stacks wrapped title lines upward from the border", () => {
    const plate = framedPlate(8, 6);
    plate.frame.inset = { x: 1, y: 2 };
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
    const plate = framedPlate(8, 6);
    plate.frame.inset = { x: 1, y: 2 };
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
    const plate = framedPlate(9, 3);
    plate.frame.inset = { x: 1, y: 0 };
    expect(withAmbiguousWidth(2, () => dump(buildOverlay(plate)))[0]).toBe(".┌>─>.┐>.");
  });
});

describe("textBlockWidth", () => {
  it("follows the border width", () => {
    expect(textBlockWidth(smallPlate())).toBe(6);
  });

  it("falls back to the canvas width with no border rect", () => {
    const plate = createPlate(4, 4);
    plate.frame.inset = { x: 2, y: 2 };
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
    plate.frame.border = BORDER_NONE_ID;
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
    plate.frame.border = BORDER_NONE_ID;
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

  it("keeps the rule and the lettering, standing on nothing", () => {
    const out = compositePlate(hidden());
    expect(dump(out)).toEqual(["...T....", ".┌────┐.", ".│....│.", ".└────┘.", "........"]);
    expect(getCell(out, 1, 1).bg).toBe(COLOR_INHERIT);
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

describe("plateCellCleared", () => {
  /** An emoji on the top layer, over a lower one. */
  function stacked(): { plate: Plate; top: string } {
    const plate = createPlate(6, 2);
    const upper = createLayer(plate.width, plate.height, "Layer 2");
    plate.layers.push(upper);
    plate.activeLayerId = upper.id;
    setCell(upper.grid, 2, 0, { char: "😀", fg: 1, bg: 4 });
    return { plate, top: upper.id };
  }

  it("shows the layers below through the cleared cell", () => {
    const { plate, top } = stacked();
    setCell(plate.layers[0]!.grid, 2, 0, { char: "x", fg: 3, bg: 5 });
    expect(plateCellCleared(plate, top)(2, 0)).toEqual({ char: "x", fg: 3, bg: 5 });
  });

  it("shows the paper where nothing is below", () => {
    const { plate, top } = stacked();
    expect(plateCellCleared(plate, top)(3, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_DEFAULT,
      bg: COLOR_DEFAULT,
    });
  });

  it("shows no half of a wide glyph from below", () => {
    const { plate, top } = stacked();
    setCell(plate.layers[0]!.grid, 2, 0, { char: "🐱", fg: 3, bg: 5 });
    const cleared = plateCellCleared(plate, top);
    expect(cleared(2, 0)).toEqual({ char: EMPTY, fg: 3, bg: 5 });
    expect(cleared(3, 0)).toEqual({ char: EMPTY, fg: 3, bg: 5 });
  });
});

describe("compositePlate with the frame off", () => {
  it("draws no rule and no lettering", () => {
    const plate = smallPlate();
    plate.title.text = "T";
    plate.frame.enabled = false;
    expect(hasBorder(plate)).toBe(false);
    expect(dump(compositePlate(plate)).join("")).toBe(".".repeat(40));
  });

  it("masks nothing, whatever the mask is set to", () => {
    const plate = smallPlate();
    plate.frame.enabled = false;
    plate.frame.masked = true;
    setCell(activeLayer(plate).grid, 0, 0, { char: "o", fg: 1, bg: 2 });
    expect(getCell(compositePlate(plate), 0, 0).char).toBe("o");
  });
});

describe("compositePlate with the frame masked", () => {
  /** Art in the margin, on the border line, and inside, with the frame masking it. */
  function masked(): Plate {
    const plate = smallPlate();
    plate.frame.masked = true;
    const grid = activeLayer(plate).grid;
    setCell(grid, 0, 0, { char: "o", fg: 1, bg: 2 }); // in the margin
    setCell(grid, 1, 1, { char: "b", fg: 1, bg: 2 }); // on the border line
    setCell(grid, 3, 2, { char: "i", fg: 1, bg: 2 }); // inside it
    return plate;
  }

  it("hides the art on the margin and the border line, and shows it inside", () => {
    const out = compositePlate(masked());
    expect(dump(out)).toEqual(["........", ".┌────┐.", ".│.i..│.", ".└────┘.", "........"]);
  });

  it("hides the art's background too, leaving the paper", () => {
    expect(getCell(compositePlate(masked()), 0, 0)).toEqual({
      char: EMPTY,
      fg: COLOR_DEFAULT,
      bg: COLOR_DEFAULT,
    });
  });

  it("leaves nothing at all there with the paper hidden", () => {
    const plate = masked();
    plate.backgroundVisible = false;
    expect(getCell(compositePlate(plate), 0, 0).bg).toBe(COLOR_INHERIT);
  });

  it("hides rather than erases", () => {
    const plate = masked();
    compositePlate(plate);
    expect(getCell(activeLayer(plate).grid, 0, 0).char).toBe("o");
  });

  it("hides every layer, not just the active one", () => {
    const plate = masked();
    const upper = createLayer(plate.width, plate.height, "Layer 2");
    setCell(upper.grid, 7, 4, { char: "x", fg: 1, bg: 2 });
    plate.layers.push(upper);
    expect(getCell(compositePlate(plate), 7, 4).char).toBe(EMPTY);
  });

  it("leaves the border line to the art when no rule is drawn", () => {
    const plate = masked();
    plate.frame.border = BORDER_NONE_ID;
    const out = compositePlate(plate);
    expect(getCell(out, 0, 0).char).toBe(EMPTY);
    expect(getCell(out, 1, 1).char).toBe("b");
  });

  it("hides a wide glyph whole when its tail reaches the border", () => {
    const plate = smallPlate();
    plate.frame.masked = true;
    const lower = createLayer(plate.width, plate.height, "Under");
    setCell(lower.grid, 5, 2, { char: "z", fg: 1, bg: COLOR_INHERIT });
    plate.layers.unshift(lower);
    // Anchored inside, at x=5, with its tail on the right border column.
    setCell(activeLayer(plate).grid, 5, 2, { char: "漢", fg: 1, bg: COLOR_INHERIT });
    // What was under its head shows instead of half of it.
    expect(dump(compositePlate(plate))[2]).toBe(".│...z│.");
  });

  it("hides a wide glyph whole when its head is on the border", () => {
    const plate = smallPlate();
    plate.frame.masked = true;
    setCell(activeLayer(plate).grid, 1, 2, { char: "漢", fg: 1, bg: COLOR_INHERIT });
    expect(dump(compositePlate(plate))[2]).toBe(".│....│.");
  });
});

describe("splines and the art", () => {
  it("are nowhere in a flattened plate", () => {
    const plain = createPlate(10, 5);
    const guided = createPlate(10, 5);
    guided.splines = [
      createSpline([splinePoint(1, 1), splinePoint(5, 3), splinePoint(9, 1)]),
      createSpline([splinePoint(0, 0), splinePoint(9, 4)]),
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

describe("contentBounds", () => {
  const ink = { fg: COLOR_INHERIT, bg: COLOR_INHERIT };

  it("is null on a blank plate", () => {
    expect(contentBounds(createPlate(8, 5))).toBeNull();
  });

  it("is the rectangle round every drawn cell", () => {
    const plate = createPlate(10, 6);
    const { grid } = activeLayer(plate);
    setCell(grid, 2, 1, { char: "a", ...ink });
    setCell(grid, 6, 4, { char: "b", ...ink });
    expect(contentBounds(plate)).toEqual({ x: 2, y: 1, width: 5, height: 4 });
  });

  it("counts a background with no grapheme, and a marked space, but not a plain one", () => {
    const plate = createPlate(10, 6);
    const { grid } = activeLayer(plate);
    setCell(grid, 0, 0, { char: " ", ...ink });
    setCell(grid, 9, 5, { char: " ", ...ink, attrs: ATTR_BOLD });
    expect(contentBounds(plate)).toBeNull();

    setCell(grid, 3, 2, { char: EMPTY, fg: COLOR_INHERIT, bg: 2 });
    setCell(grid, 5, 3, { char: " ", ...ink, attrs: ATTR_UNDERLINE });
    expect(contentBounds(plate)).toEqual({ x: 3, y: 2, width: 3, height: 2 });
  });

  it("takes in both cells of a wide glyph", () => {
    const plate = createPlate(10, 6);
    setCell(activeLayer(plate).grid, 4, 2, { char: "\u{1F600}", ...ink });
    expect(contentBounds(plate)).toEqual({ x: 4, y: 2, width: 2, height: 1 });
  });

  it("measures hidden layers too", () => {
    const plate = createPlate(10, 6);
    setCell(activeLayer(plate).grid, 1, 1, { char: "a", ...ink });
    const hidden = createLayer(10, 6, "Hidden");
    hidden.visible = false;
    setCell(hidden.grid, 8, 4, { char: "b", ...ink });
    plate.layers.push(hidden);
    expect(contentBounds(plate)).toEqual({ x: 1, y: 1, width: 8, height: 4 });
  });
});
