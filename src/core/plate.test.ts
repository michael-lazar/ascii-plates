import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { EMPTY, type Grid, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { createLayer, resetLayerIds } from "@/core/layer";
import {
  activeLayer,
  buildOverlay,
  compositePlate,
  createPlate,
  type Plate,
  plateBorderRect,
  textBlockWidth,
} from "@/core/plate";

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
  plate.border.inset = { top: 1, right: 1, bottom: 1, left: 1 };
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

  it("starts with the border on and both text blocks empty", () => {
    const plate = createPlate();
    expect(plate.border.enabled).toBe(true);
    expect(plate.title.text).toBe("");
    expect(plate.caption.text).toBe("");
  });
});

describe("plateBorderRect", () => {
  it("insets from every edge", () => {
    const plate = createPlate(10, 6);
    plate.border.inset = { top: 1, right: 2, bottom: 1, left: 3 };
    expect(plateBorderRect(plate)).toEqual({ x: 3, y: 1, width: 5, height: 4 });
  });

  it("returns null when the inset leaves no room", () => {
    const plate = createPlate(4, 4);
    plate.border.inset = { top: 2, right: 2, bottom: 2, left: 2 };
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

  it("draws nothing when the border is disabled", () => {
    const plate = smallPlate();
    plate.border.enabled = false;
    expect(dump(buildOverlay(plate)).join("")).toBe(".".repeat(40));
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
    plate.border.inset = { top: 1, right: 1, bottom: 1, left: 1 };
    plate.title.text = "ab";
    expect(dump(buildOverlay(plate))[0]).toBe("....ab....");
  });

  it("respects alignment", () => {
    const plate = smallPlate();
    plate.title.text = "ab";
    plate.title.align = "left";
    expect(dump(buildOverlay(plate))[0]).toBe(".ab.....");
    plate.title.align = "right";
    expect(dump(buildOverlay(plate))[0]).toBe(".....ab.");
  });

  it("pushes the title further out with a gap", () => {
    const plate = createPlate(8, 6);
    plate.border.inset = { top: 2, right: 1, bottom: 1, left: 1 };
    plate.title.text = "T";
    plate.title.gap = 1;
    // gap 1 leaves row 1 blank between the text and the border on row 2.
    expect(dump(buildOverlay(plate))[0]).toBe("...T....");
    expect(dump(buildOverlay(plate))[1]).toBe("........");
  });

  it("stacks wrapped title lines upward from the border", () => {
    const plate = createPlate(8, 6);
    plate.border.inset = { top: 2, right: 1, bottom: 1, left: 1 };
    plate.title.text = "aa bb";
    plate.title.wrapWidth = 2;
    expect(dump(buildOverlay(plate)).slice(0, 2)).toEqual(["...aa...", "...bb..."]);
  });

  it("clips text that does not fit in the margin", () => {
    const plate = smallPlate();
    plate.title.text = "aa bb cc";
    plate.title.wrapWidth = 2;
    // Only the last line lands on row 0; earlier lines fall off the top.
    expect(dump(buildOverlay(plate))[0]).toBe("...cc...");
  });
});

describe("textBlockWidth", () => {
  it("follows the border width when unset", () => {
    expect(textBlockWidth(smallPlate(), smallPlate().title)).toBe(6);
  });

  it("uses an explicit wrap width when set", () => {
    const plate = smallPlate();
    plate.title.wrapWidth = 3;
    expect(textBlockWidth(plate, plate.title)).toBe(3);
  });

  it("falls back to the canvas width with no border rect", () => {
    const plate = createPlate(4, 4);
    plate.border.inset = { top: 2, right: 2, bottom: 2, left: 2 };
    expect(textBlockWidth(plate, plate.title)).toBe(4);
  });
});

describe("compositePlate", () => {
  it("draws the border over the art", () => {
    const plate = smallPlate();
    setCell(activeLayer(plate).grid, 1, 1, { char: "x", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[1]).toBe(".┌────┐.");
  });

  it("keeps art inside the border", () => {
    const plate = smallPlate();
    setCell(activeLayer(plate).grid, 2, 2, { char: "x", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[2]).toBe(".│x...│.");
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
    plate.border.enabled = false;
    setCell(activeLayer(plate).grid, 1, 1, { char: "漢", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[1]).toBe(".漢>.....");
  });

  it("does not leave a half glyph when the overlay lands on a wide cell", () => {
    const plate = smallPlate();
    // The glyph at x=5 straddles the right border column, so the border
    // overwrites its continuation and the anchor is detached with it.
    setCell(activeLayer(plate).grid, 5, 2, { char: "漢", fg: 1, bg: 2 });
    expect(dump(compositePlate(plate))[2]).toBe(".│....│.");
  });

  it("applies canvas defaults to untouched cells", () => {
    const plate = createPlate(3, 1);
    plate.border.enabled = false;
    plate.defaultFg = 9;
    plate.defaultBg = 4;
    expect(getCell(compositePlate(plate), 0, 0)).toEqual({ char: EMPTY, fg: 9, bg: 4 });
  });
});
