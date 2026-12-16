import { beforeEach, describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, directFromHex } from "@/core/colors";
import { ATTR_BOLD, createGrid, EMPTY, type Grid, getCell, setCell, WIDE_CONT } from "@/core/grid";
import { commit, createHistory, type History, redo, Transaction, undo } from "@/core/history";
import { createLayer, resetLayerIds } from "@/core/layer";
import {
  addLayer,
  clampDimension,
  clampSize,
  clearPlate,
  convertDefaultColors,
  countDefaultColors,
  cropPlate,
  defaultTargets,
  duplicateLayer,
  invertLayerMask,
  mergeLayerDown,
  moveLayer,
  relayAmbiguous,
  removeAttributes,
  removeColors,
  removeLayer,
  renameLayer,
  resizePlate,
  setAmbiguousWidth,
  setLayerLocked,
  setLayerMask,
  setLayerMaskEnabled,
  setLayerVisible,
} from "@/core/ops";
import { activeLayer, createPlate, type Plate } from "@/core/plate";
import { createSpline, splinePoint } from "@/core/spline";
import { withAmbiguousWidth } from "@/core/unicode";

function setup(width = 6, height = 4): { plate: Plate; history: History } {
  const plate = createPlate(width, height);
  plate.frame.border = BORDER_NONE_ID;
  plate.frame.inset = { x: 1, y: 1 };
  return { plate, history: createHistory() };
}

function names(plate: Plate): string[] {
  return plate.layers.map((l) => l.name);
}

beforeEach(() => {
  resetLayerIds();
});

describe("clampDimension", () => {
  it("rounds and clamps into range", () => {
    expect(clampDimension(10.4, 1000)).toBe(10);
    expect(clampDimension(0, 1000)).toBe(1);
    expect(clampDimension(-5, 1000)).toBe(1);
    expect(clampDimension(99999, 1000)).toBe(1000);
    expect(clampDimension(99999, 5000)).toBe(5000);
    expect(clampDimension(Number.NaN, 1000)).toBe(1);
  });
});

describe("clampSize", () => {
  it("lets either side reach its limit, but not both", () => {
    expect(clampSize(200, 5000)).toEqual({ width: 200, height: 5000 });
    expect(clampSize(1000, 1000)).toEqual({ width: 1000, height: 1000 });
    // Past a million cells the rows give way, and the columns stay.
    expect(clampSize(1000, 5000)).toEqual({ width: 1000, height: 1000 });
    expect(clampSize(400, 5000)).toEqual({ width: 400, height: 2500 });
  });
});

describe("resizePlate", () => {
  it("resizes every layer and keeps art at the top-left", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    plate.layers.push(createLayer(6, 4, "Layer 2"));

    const next = resizePlate(history, plate, 10, 8);
    expect(next.width).toBe(10);
    expect(next.height).toBe(8);
    for (const layer of next.layers) {
      expect(layer.grid.width).toBe(10);
      expect(layer.grid.height).toBe(8);
    }
    expect(getCell(next.layers[0]!.grid, 0, 0).char).toBe("a");
  });

  it("is a no-op at the same size", () => {
    const { plate, history } = setup();
    expect(resizePlate(history, plate, 6, 4)).toBe(plate);
    expect(history.entries).toHaveLength(0);
  });

  it("clamps the border inset so it cannot outgrow the canvas", () => {
    const { plate, history } = setup(20, 20);
    plate.frame.inset = { x: 8, y: 8 };
    const next = resizePlate(history, plate, 6, 6);
    expect(next.frame.inset.x * 2).toBeLessThanOrEqual(4);
    expect(next.frame.inset.y * 2).toBeLessThanOrEqual(4);
  });

  it("undoes back to the original size with its art", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 5, 3, { char: "z", fg: 1, bg: 2 });
    const next = resizePlate(history, plate, 2, 2);
    expect(getCell(activeLayer(next).grid, 5, 3).char).toBe(EMPTY);

    const back = undo(history, next)!;
    expect(back.width).toBe(6);
    expect(getCell(activeLayer(back).grid, 5, 3).char).toBe("z");
  });
});

describe("splines and the canvas", () => {
  it("carries the guides with a crop, origin and all", () => {
    const { plate, history } = setup();
    plate.splines = [createSpline([splinePoint(2, 1), splinePoint(5, 3)])];
    const next = cropPlate(history, plate, { x: 2, y: 1, width: 2, height: 2 });
    expect(next.splines[0]!.points).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 2 },
    ]);
  });

  it("keeps a point the crop put outside the canvas", () => {
    const { plate, history } = setup();
    plate.splines = [createSpline([splinePoint(0, 0), splinePoint(5, 3)])];
    const next = cropPlate(history, plate, { x: 2, y: 1, width: 2, height: 2 });
    expect(next.splines[0]!.points[0]).toEqual({ x: -2, y: -1 });
  });

  it("leaves the guides where they are on a resize", () => {
    const { plate, history } = setup();
    plate.splines = [createSpline([splinePoint(1, 1), splinePoint(3, 2)])];
    const next = resizePlate(history, plate, 20, 12);
    expect(next.splines[0]!.points).toEqual(plate.splines[0]!.points);
  });
});

describe("cropPlate", () => {
  it("crops to the rectangle", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 2, 1, { char: "a", fg: 1, bg: 2 });
    const next = cropPlate(history, plate, { x: 2, y: 1, width: 2, height: 2 });
    expect(next.width).toBe(2);
    expect(next.height).toBe(2);
    expect(getCell(activeLayer(next).grid, 0, 0).char).toBe("a");
  });

  it("crops the layer mask alongside the grid", () => {
    const { plate, history } = setup();
    const layer = activeLayer(plate);
    layer.mask = new Uint8Array(layer.grid.chars.length);
    layer.mask[1 * 6 + 2] = 1;
    const next = cropPlate(history, plate, { x: 2, y: 1, width: 2, height: 2 });
    expect(next.layers[0]!.mask![0]).toBe(1);
    expect(next.layers[0]!.mask!.length).toBe(4);
  });

  it("lets the canvas out where the rectangle reaches past it", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    const next = cropPlate(history, plate, { x: -2, y: 0, width: 8, height: 4 });

    expect(next.width).toBe(8);
    // The art keeps its place on the sheet rather than its coordinates, and
    // the two columns the crop brought in are blank.
    expect(getCell(activeLayer(next).grid, 2, 0).char).toBe("a");
    expect(getCell(activeLayer(next).grid, 0, 0).char).toBe(EMPTY);
  });

  it("grows the frame with the canvas", () => {
    const { plate, history } = setup();
    const next = cropPlate(history, plate, { x: -2, y: -1, width: 10, height: 6 });

    // Room added on every side, and the border stays one cell in.
    expect(next.frame.inset).toEqual({ x: 1, y: 1 });
  });

  it("keeps the margin when a crop cuts into it", () => {
    const { plate, history } = setup();
    plate.frame.inset = { x: 2, y: 1 };
    // One column cut on the left, three added on the right.
    const next = cropPlate(history, plate, { x: 1, y: 0, width: 8, height: 4 });

    expect(next.frame.inset).toEqual({ x: 2, y: 1 });
  });

  it("opens the stencil over ground the crop brought in", () => {
    const { plate, history } = setup();
    const layer = activeLayer(plate);
    // Every cell stencilled off, which is the state that made the fault
    // invisible: the new ground used to come in hidden too.
    layer.mask = new Uint8Array(layer.grid.chars.length);
    const next = cropPlate(history, plate, { x: -1, y: 0, width: 7, height: 4 });

    const mask = next.layers[0]!.mask!;
    expect(mask[0]).toBe(1);
    expect(mask[1]).toBe(0);
  });
});

describe("addLayer", () => {
  it("inserts above the active layer and selects it", () => {
    const { plate, history } = setup();
    const next = addLayer(history, plate);
    expect(next.layers).toHaveLength(2);
    expect(next.activeLayerId).toBe(next.layers[1]!.id);
  });

  it("matches the canvas size", () => {
    const { plate, history } = setup(9, 7);
    const next = addLayer(history, plate);
    expect(next.layers[1]!.grid.width).toBe(9);
    expect(next.layers[1]!.grid.height).toBe(7);
  });

  it("is undoable", () => {
    const { plate, history } = setup();
    const next = addLayer(history, plate);
    expect(undo(history, next)!.layers).toHaveLength(1);
    expect(redo(history, plate)!.layers).toHaveLength(2);
  });
});

describe("duplicateLayer", () => {
  it("copies the layer above the original with a fresh id", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    const next = duplicateLayer(history, plate, plate.activeLayerId);
    expect(next.layers).toHaveLength(2);
    expect(next.layers[1]!.id).not.toBe(next.layers[0]!.id);
    expect(next.layers[1]!.name).toBe("Layer 1 copy");
    expect(getCell(next.layers[1]!.grid, 0, 0).char).toBe("a");
  });

  it("copies independently of the original", () => {
    const { plate, history } = setup();
    const next = duplicateLayer(history, plate, plate.activeLayerId);
    setCell(next.layers[1]!.grid, 0, 0, { char: "z", fg: 1, bg: 2 });
    expect(getCell(next.layers[0]!.grid, 0, 0).char).toBe(EMPTY);
  });

  it("ignores an unknown layer", () => {
    const { plate, history } = setup();
    expect(duplicateLayer(history, plate, "nope")).toBe(plate);
  });
});

describe("removeLayer", () => {
  it("removes the layer and reselects a neighbour", () => {
    const { plate, history } = setup();
    const two = addLayer(history, plate);
    const next = removeLayer(history, two, two.activeLayerId);
    expect(next.layers).toHaveLength(1);
    expect(next.activeLayerId).toBe(next.layers[0]!.id);
  });

  it("refuses to remove the last layer", () => {
    const { plate, history } = setup();
    expect(removeLayer(history, plate, plate.activeLayerId)).toBe(plate);
  });
});

describe("clearPlate", () => {
  it("leaves one empty layer and keeps the sheet", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 1, 1, { char: "#", fg: 3, bg: COLOR_INHERIT });
    const two = addLayer(history, plate);
    two.splines = [createSpline([splinePoint(0, 0), splinePoint(3, 2)])];
    two.title = { text: "harbor" };
    two.caption = { text: "dusk" };
    const swatches = two.swatches;
    const next = clearPlate(history, two);
    expect(names(next)).toEqual(["Layer 1"]);
    expect(next.activeLayerId).toBe(next.layers[0]!.id);
    expect(getCell(activeLayer(next).grid, 1, 1).char).toBe(EMPTY);
    expect(next.splines).toEqual([]);
    expect([next.title.text, next.caption.text]).toEqual(["", ""]);
    expect([next.width, next.height, next.font, next.palette]).toEqual([
      two.width,
      two.height,
      two.font,
      two.palette,
    ]);
    expect(next.swatches).toBe(swatches);
  });

  it("is one step that undo takes back", () => {
    const { plate, history } = setup();
    const two = addLayer(history, plate);
    two.title = { text: "harbor" };
    const next = clearPlate(history, two);
    const back = undo(history, next);
    expect(back!.layers).toHaveLength(2);
    expect(back!.title.text).toBe("harbor");
  });

  it("records nothing when there is nothing to clear", () => {
    const { plate, history } = setup();
    expect(clearPlate(history, plate)).toBe(plate);
    expect(history.entries).toHaveLength(0);
  });
});

describe("convertDefaultColors", () => {
  const TO = { fg: 1, bg: 4 };

  it("paints the default colors in the colors given", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 1, 1, { char: "#", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    const { plate: next, cells } = convertDefaultColors(history, plate, TO);
    expect(cells).toBe(1);
    expect(getCell(activeLayer(next).grid, 1, 1)).toEqual({ char: "#", fg: 1, bg: 4 });
  });

  it("converts a glyph with no foreground of its own, which shows the default ink", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 1, 1, { char: "#", fg: COLOR_INHERIT, bg: COLOR_INHERIT });
    const { plate: next } = convertDefaultColors(history, plate, TO);
    expect(getCell(activeLayer(next).grid, 1, 1)).toMatchObject({ fg: 1, bg: COLOR_INHERIT });
  });

  it("leaves palette colors and transparent backgrounds alone", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 1, 1, { char: "#", fg: 3, bg: COLOR_INHERIT });
    const result = convertDefaultColors(history, plate, TO);
    expect(result).toEqual({ plate, cells: 0 });
    expect(history.entries).toHaveLength(0);
  });

  it("reaches every layer, hidden and locked ones too, as one step", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    let two = addLayer(history, plate);
    setCell(activeLayer(two).grid, 1, 0, { char: "b", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    two = setLayerLocked(two, two.activeLayerId, true);
    two = setLayerVisible(two, two.layers[0]!.id, false);
    const steps = history.entries.length;
    const { plate: next, cells } = convertDefaultColors(history, two, TO);
    expect(cells).toBe(2);
    expect(getCell(next.layers[0]!.grid, 0, 0).fg).toBe(1);
    expect(getCell(next.layers[1]!.grid, 1, 0).fg).toBe(1);
    expect(history.entries).toHaveLength(steps + 1);
    const back = undo(history, next)!;
    expect(getCell(back.layers[0]!.grid, 0, 0).fg).toBe(COLOR_DEFAULT);
    expect(getCell(back.layers[1]!.grid, 1, 0).fg).toBe(COLOR_DEFAULT);
  });
});

describe("countDefaultColors", () => {
  it("counts the cells in the default ink and on the default paper apart", () => {
    const { plate } = setup();
    const { grid } = activeLayer(plate);
    setCell(grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    setCell(grid, 1, 0, { char: "b", fg: COLOR_INHERIT, bg: 2 });
    setCell(grid, 2, 0, { char: "c", fg: 3, bg: COLOR_DEFAULT });
    expect(countDefaultColors(plate)).toEqual({ fg: 2, bg: 2 });
  });
});

describe("defaultTargets", () => {
  it("starts on the slot holding the default exactly, and otherwise on the default itself", () => {
    // Ink's defaults are black on white, which are slots 0 and 15.
    const { plate } = setup();
    expect(defaultTargets(plate)).toEqual({ fg: 0, bg: 15 });
    const off = directFromHex("#282a36")!;
    plate.defaultColors = { fg: plate.defaultColors.fg, bg: off };
    expect(defaultTargets(plate)).toEqual({ fg: 0, bg: off });
  });
});

describe("removeColors", () => {
  it("puts foregrounds back to Default and backgrounds to Transparent", () => {
    const { plate, history } = setup();
    const grid = activeLayer(plate).grid;
    setCell(grid, 0, 0, { char: "a", fg: 3, bg: 4, attrs: ATTR_BOLD });
    setCell(grid, 1, 0, { char: "b", fg: directFromHex("#ff8800")!, bg: 200 });
    const { plate: next, cells } = removeColors(history, plate);
    expect(cells).toBe(2);
    const out = activeLayer(next).grid;
    expect(getCell(out, 0, 0)).toEqual({
      char: "a",
      fg: COLOR_DEFAULT,
      bg: COLOR_INHERIT,
      attrs: ATTR_BOLD,
    });
    expect(getCell(out, 1, 0)).toEqual({ char: "b", fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
  });

  it("leaves a Default background, and changes nothing on a plate in the default colors", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
    expect(removeColors(history, plate)).toEqual({ plate, cells: 0 });
    expect(history.entries).toHaveLength(0);
  });
});

describe("removeAttributes", () => {
  it("takes every attribute off and keeps the colors", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 3, bg: 4, attrs: ATTR_BOLD });
    const { plate: next, cells } = removeAttributes(history, plate);
    expect(cells).toBe(1);
    expect(getCell(activeLayer(next).grid, 0, 0)).toEqual({ char: "a", fg: 3, bg: 4 });
    expect(undo(history, next)!.layers[0]!.grid.attrs[0]).toBe(ATTR_BOLD);
  });

  it("records nothing when no cell has attributes", () => {
    const { plate, history } = setup();
    setCell(activeLayer(plate).grid, 0, 0, { char: "a", fg: 3, bg: 4 });
    expect(removeAttributes(history, plate)).toEqual({ plate, cells: 0 });
  });
});

describe("moveLayer", () => {
  it("reorders within the stack", () => {
    const { plate, history } = setup();
    const two = addLayer(history, plate);
    const next = moveLayer(history, two, two.layers[1]!.id, 0);
    expect(names(next)).toEqual(["Layer 2", "Layer 1"]);
  });

  it("clamps an out-of-range target index", () => {
    const { plate, history } = setup();
    const two = addLayer(history, plate);
    const next = moveLayer(history, two, two.layers[0]!.id, 99);
    expect(names(next)).toEqual(["Layer 2", "Layer 1"]);
  });

  it("is a no-op when nothing moves", () => {
    const { plate, history } = setup();
    expect(moveLayer(history, plate, plate.activeLayerId, 0)).toBe(plate);
  });
});

describe("mergeLayerDown", () => {
  it("lets the upper layer's graphemes win", () => {
    const { plate, history } = setup(4, 1);
    const two = addLayer(history, plate);
    setCell(two.layers[0]!.grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(two.layers[0]!.grid, 1, 0, { char: "b", fg: 1, bg: 2 });
    setCell(two.layers[1]!.grid, 1, 0, { char: "B", fg: 3, bg: 4 });

    const next = mergeLayerDown(history, two, two.layers[1]!.id);
    expect(next.layers).toHaveLength(1);
    expect(getCell(next.layers[0]!.grid, 0, 0).char).toBe("a");
    expect(getCell(next.layers[0]!.grid, 1, 0)).toEqual({ char: "B", fg: 3, bg: 4 });
  });

  it("carries the upper grapheme's style down with it", () => {
    const { plate, history } = setup(2, 1);
    const two = addLayer(history, plate);
    setCell(two.layers[0]!.grid, 0, 0, { char: "a", fg: 1, bg: 2, attrs: ATTR_BOLD });
    setCell(two.layers[0]!.grid, 1, 0, { char: "b", fg: 1, bg: 2, attrs: ATTR_BOLD });
    setCell(two.layers[1]!.grid, 1, 0, { char: "B", fg: 3, bg: 4 });

    const next = mergeLayerDown(history, two, two.layers[1]!.id);
    expect(getCell(next.layers[0]!.grid, 0, 0).attrs).toBe(ATTR_BOLD);
    expect(getCell(next.layers[0]!.grid, 1, 0).attrs).toBeUndefined();
  });

  it("keeps the lower background under a transparent upper cell", () => {
    const { plate, history } = setup(2, 1);
    const two = addLayer(history, plate);
    setCell(two.layers[0]!.grid, 0, 0, { char: EMPTY, fg: COLOR_INHERIT, bg: 5 });
    setCell(two.layers[1]!.grid, 0, 0, { char: "x", fg: 9, bg: COLOR_INHERIT });

    const next = mergeLayerDown(history, two, two.layers[1]!.id);
    expect(getCell(next.layers[0]!.grid, 0, 0)).toEqual({ char: "x", fg: 9, bg: 5 });
  });

  it("keeps the lower grapheme under a plain space", () => {
    const { plate, history } = setup(2, 1);
    const two = addLayer(history, plate);
    setCell(two.layers[0]!.grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(two.layers[1]!.grid, 0, 0, { char: " ", fg: 9, bg: COLOR_INHERIT });

    const next = mergeLayerDown(history, two, two.layers[1]!.id);
    expect(getCell(next.layers[0]!.grid, 0, 0)).toEqual({ char: "a", fg: 1, bg: 2 });
  });

  it("skips cells the upper layer's mask blocks", () => {
    const { plate, history } = setup(2, 1);
    const two = addLayer(history, plate);
    setCell(two.layers[0]!.grid, 0, 0, { char: "a", fg: 1, bg: 2 });
    setCell(two.layers[1]!.grid, 0, 0, { char: "B", fg: 3, bg: 4 });
    two.layers[1]!.mask = new Uint8Array(2);

    const next = mergeLayerDown(history, two, two.layers[1]!.id);
    expect(getCell(next.layers[0]!.grid, 0, 0).char).toBe("a");
  });

  it("refuses to merge the bottom layer", () => {
    const { plate, history } = setup();
    expect(mergeLayerDown(history, plate, plate.activeLayerId)).toBe(plate);
  });
});

describe("layer flags", () => {
  it("toggles visibility and lock without touching history", () => {
    const { plate, history } = setup();
    const hidden = setLayerVisible(plate, plate.activeLayerId, false);
    expect(hidden.layers[0]!.visible).toBe(false);
    const locked = setLayerLocked(hidden, plate.activeLayerId, true);
    expect(locked.layers[0]!.locked).toBe(true);
    expect(history.entries).toHaveLength(0);
  });

  it("renames without disturbing the other layers", () => {
    const { plate, history } = setup();
    const two = addLayer(history, plate);
    const next = renameLayer(two, two.layers[0]!.id, "Background");
    expect(names(next)).toEqual(["Background", "Layer 2"]);
  });

  it("ignores an unknown layer", () => {
    const { plate } = setup();
    expect(renameLayer(plate, "nope", "x")).toBe(plate);
  });
});

describe("layer masks", () => {
  it("sets a mask and records it in history", () => {
    const { plate, history } = setup(4, 1);
    const mask = new Uint8Array([1, 1, 0, 0]);
    const next = setLayerMask(history, plate, plate.activeLayerId, mask);
    expect(next.layers[0]!.mask).toEqual(mask);
    expect(undo(history, next)!.layers[0]!.mask).toBeNull();
  });

  it("copies the mask rather than aliasing the caller's array", () => {
    const { plate, history } = setup(4, 1);
    const mask = new Uint8Array([1, 1, 0, 0]);
    const next = setLayerMask(history, plate, plate.activeLayerId, mask);
    mask[0] = 0;
    expect(next.layers[0]!.mask![0]).toBe(1);
  });

  it("clears a mask", () => {
    const { plate, history } = setup(4, 1);
    const masked = setLayerMask(history, plate, plate.activeLayerId, new Uint8Array([1, 0, 0, 0]));
    expect(setLayerMask(history, masked, masked.activeLayerId, null).layers[0]!.mask).toBeNull();
  });

  it("inverts a mask", () => {
    const { plate, history } = setup(4, 1);
    const masked = setLayerMask(history, plate, plate.activeLayerId, new Uint8Array([1, 1, 0, 0]));
    const inverted = invertLayerMask(history, masked, masked.activeLayerId);
    expect(Array.from(inverted.layers[0]!.mask!)).toEqual([0, 0, 1, 1]);
  });

  it("ignores an invert on an unmasked layer", () => {
    const { plate, history } = setup(4, 1);
    expect(invertLayerMask(history, plate, plate.activeLayerId)).toBe(plate);
  });

  it("toggles the mask on and off without discarding it", () => {
    const { plate, history } = setup(4, 1);
    const masked = setLayerMask(history, plate, plate.activeLayerId, new Uint8Array([1, 0, 0, 0]));
    const off = setLayerMaskEnabled(masked, masked.activeLayerId, false);
    expect(off.layers[0]!.maskEnabled).toBe(false);
    expect(off.layers[0]!.mask).not.toBeNull();
  });

  it("ignores an unknown layer", () => {
    const { plate, history } = setup(4, 1);
    expect(setLayerMask(history, plate, "nope", new Uint8Array(4))).toBe(plate);
  });
});

describe("ambiguous width", () => {
  /** One row, written at the narrow width. */
  function rowOf(text: string, width = text.length): Grid {
    const grid = createGrid(width, 1);
    [...text].forEach((char, x) => {
      if (char !== ".") setCell(grid, x, 0, { char, fg: 1, bg: 2 });
    });
    return grid;
  }

  function chars(grid: Grid): string {
    return grid.chars.map((c) => (c === EMPTY ? "." : c === WIDE_CONT ? ">" : c)).join("");
  }

  it("widens an ambiguous character into the empty column after it", () => {
    const { grid, lost } = relayAmbiguous(rowOf("─.x."), 2);
    expect(chars(grid)).toBe("─>x.");
    expect(lost).toBe(0);
  });

  it("counts what a widened character covers", () => {
    const { grid, lost } = relayAmbiguous(rowOf("─x─y"), 2);
    expect(chars(grid)).toBe("─>─>");
    expect(lost).toBe(2);
  });

  it("counts one that no longer fits in the last column", () => {
    const { grid, lost } = relayAmbiguous(rowOf("ab─"), 2);
    expect(chars(grid)).toBe("ab.");
    expect(lost).toBe(1);
  });

  it("leaves a narrowed character's old right half empty, in its colours", () => {
    const wide = withAmbiguousWidth(2, () => rowOf("─.", 2));
    expect(chars(wide)).toBe("─>");

    const { grid, lost } = relayAmbiguous(wide, 1);
    expect(chars(grid)).toBe("─.");
    expect(getCell(grid, 1, 0).bg).toBe(2);
    expect(lost).toBe(0);
  });

  it("changes the setting and every layer in one undo step", () => {
    const { plate, history } = setup(4, 1);
    setCell(activeLayer(plate).grid, 0, 0, { char: "─", fg: 1, bg: 2 });
    setCell(activeLayer(plate).grid, 1, 0, { char: "x", fg: 1, bg: 2 });

    const wide = setAmbiguousWidth(history, plate, 2);
    expect(wide.font.ambiguousWidth).toBe(2);
    expect(chars(activeLayer(wide).grid)).toBe("─>..");

    const back = undo(history, wide)!;
    expect(back.font.ambiguousWidth).toBe(1);
    expect(chars(activeLayer(back).grid)).toBe("─x..");
  });

  it("does nothing when the width is already the one asked for", () => {
    const { plate, history } = setup();
    expect(setAmbiguousWidth(history, plate, 1)).toBe(plate);
  });
});

describe("the layer steps on the history", () => {
  /** Every cell of every layer, to see that a step wrote into none of them. */
  const cellsOf = (plate: Plate) =>
    plate.layers.map((layer) => [
      [...layer.grid.chars],
      [...layer.grid.fg],
      [...layer.grid.bg],
      [...layer.grid.attrs],
    ]);

  /** A plate of three layers with art on each, and a stencil on the top one. */
  const busy = () => {
    const { plate, history } = setup();
    let next = addLayer(history, plate);
    next = addLayer(history, next);
    next.layers.forEach((layer, i) => {
      setCell(layer.grid, i, i, { char: "abc"[i]!, fg: i + 1, bg: COLOR_INHERIT });
    });
    next = setLayerMask(history, next, next.layers[2]!.id, new Uint8Array(24).fill(1));
    return { plate: next, history };
  };

  const steps: Array<[string, (history: History, plate: Plate) => Plate]> = [
    ["resize", (h, p) => resizePlate(h, p, 9, 2)],
    ["crop", (h, p) => cropPlate(h, p, { x: 1, y: 1, width: 3, height: 2 })],
    ["add", (h, p) => addLayer(h, p)],
    ["duplicate", (h, p) => duplicateLayer(h, p, p.layers[1]!.id)],
    ["remove", (h, p) => removeLayer(h, p, p.layers[1]!.id)],
    ["move", (h, p) => moveLayer(h, p, p.layers[0]!.id, 2)],
    ["merge", (h, p) => mergeLayerDown(h, p, p.layers[2]!.id)],
    ["mask", (h, p) => invertLayerMask(h, p, p.layers[2]!.id)],
    ["ambiguous width", (h, p) => setAmbiguousWidth(h, p, 2)],
  ];

  it.each(steps)("%s writes into no layer it was given", (_, step) => {
    const { plate, history } = busy();
    const before = cellsOf(plate);
    const masks = plate.layers.map((layer) => layer.mask?.slice() ?? null);
    step(history, plate);
    expect(cellsOf(plate)).toEqual(before);
    expect(plate.layers.map((layer) => layer.mask)).toEqual(masks);
  });

  it.each(steps)("%s comes back exactly on undo and goes again on redo", (_, step) => {
    const { plate, history } = busy();
    const before = cellsOf(plate);
    const next = step(history, plate);
    const after = cellsOf(next);
    const undone = undo(history, next)!;
    expect(cellsOf(undone)).toEqual(before);
    expect(cellsOf(redo(history, undone)!)).toEqual(after);
  });

  it("keeps no copy of the layers an added one sits among", () => {
    const { plate, history } = busy();
    const next = addLayer(history, plate);
    const entry = history.entries.at(-1)!;
    if (entry.kind !== "snapshot") throw new Error("expected a snapshot");
    for (const layer of plate.layers) {
      expect(entry.before.layers).toContain(layer);
      expect(entry.after.layers).toContain(layer);
      expect(next.layers).toContain(layer);
    }
  });

  it("unwinds strokes made either side of a layer step in order", () => {
    const { plate, history } = setup();
    const id = plate.activeLayerId;
    const stroke = (on: Plate, char: string, x: number) => {
      const tx = new Transaction(on);
      tx.setCell(id, x, 0, { char, fg: 1, bg: COLOR_INHERIT });
      commit(history, tx, "Pencil");
    };

    stroke(plate, "a", 0);
    const added = addLayer(history, plate);
    // The first layer is shared by both plates; this lands in it.
    stroke(added, "b", 1);

    let at = undo(history, added)!;
    at = undo(history, at)!;
    expect(at.layers).toHaveLength(1);
    expect(at.layers[0]!.grid.chars.slice(0, 2)).toEqual(["a", EMPTY]);

    at = redo(history, at)!;
    at = redo(history, at)!;
    expect(at.layers).toHaveLength(2);
    expect(at.layers[0]!.grid.chars.slice(0, 2)).toEqual(["a", "b"]);
  });
});
