import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_INHERIT } from "@/core/colors";
import { ATTR_BOLD, ATTR_UNDERLINE, cellIndex, EMPTY, setCell } from "@/core/grid";
import {
  cloneLayer,
  compositeCell,
  createLayer,
  type Layer,
  maskAllows,
  resetLayerIds,
  resizeLayer,
} from "@/core/layer";

const DEFAULTS = { fg: 7, bg: 0 };

function layerWith(cells: Array<[number, number, string, number, number]>): Layer {
  const layer = createLayer(4, 2, "test");
  for (const [x, y, char, fg, bg] of cells) {
    setCell(layer.grid, x, y, { char, fg, bg });
  }
  return layer;
}

beforeEach(() => {
  resetLayerIds();
});

describe("createLayer", () => {
  it("issues sequential ids", () => {
    expect(createLayer(1, 1, "a").id).toBe("layer-1");
    expect(createLayer(1, 1, "b").id).toBe("layer-2");
  });

  it("starts visible, unlocked and unmasked", () => {
    const layer = createLayer(1, 1, "a");
    expect(layer.visible).toBe(true);
    expect(layer.locked).toBe(false);
    expect(layer.mask).toBeNull();
  });
});

describe("compositeCell", () => {
  it("falls back to canvas defaults on an empty stack", () => {
    expect(compositeCell([], 0, 0, DEFAULTS)).toEqual({ char: EMPTY, fg: 7, bg: 0 });
  });

  it("lets the topmost grapheme win", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = layerWith([[0, 0, "b", 3, 4]]);
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({ char: "b", fg: 3, bg: 4 });
  });

  it("takes the style from whichever layer's grapheme shows", () => {
    const bottom = createLayer(4, 2, "bottom");
    setCell(bottom.grid, 0, 0, { char: "a", fg: 1, bg: 2, attrs: ATTR_BOLD });
    const top = createLayer(4, 2, "top");
    // A background wash above, with no grapheme, leaves the bold alone.
    setCell(top.grid, 0, 0, { char: EMPTY, fg: 1, bg: 5 });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({
      char: "a",
      fg: 1,
      bg: 5,
      attrs: ATTR_BOLD,
    });

    setCell(top.grid, 0, 0, { char: "b", fg: 1, bg: 5, attrs: ATTR_UNDERLINE });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).attrs).toBe(ATTR_UNDERLINE);

    setCell(top.grid, 0, 0, { char: "b", fg: 1, bg: 5 });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).attrs).toBeUndefined();
  });

  it("shows a lower grapheme through a transparent cell above", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = createLayer(4, 2, "top");
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({ char: "a", fg: 1, bg: 2 });
  });

  it("shows a lower grapheme through a plain space above", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = layerWith([[0, 0, " ", 3, COLOR_INHERIT]]);
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({ char: "a", fg: 1, bg: 2 });
  });

  it("covers a lower grapheme with a space that draws something", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = createLayer(4, 2, "top");
    setCell(top.grid, 0, 0, { char: " ", fg: 3, bg: COLOR_INHERIT, attrs: ATTR_UNDERLINE });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({
      char: " ",
      fg: 3,
      bg: 2,
      attrs: ATTR_UNDERLINE,
    });

    // A bold space draws nothing, so it is still a gap.
    setCell(top.grid, 0, 0, { char: " ", fg: 3, bg: COLOR_INHERIT, attrs: ATTR_BOLD });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).char).toBe("a");

    // A space with a background of its own is a label's ground.
    setCell(top.grid, 0, 0, { char: " ", fg: 3, bg: 4 });
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS)).toEqual({ char: " ", fg: 3, bg: 4 });
  });

  it("resolves grapheme and background independently", () => {
    // A wash on the bottom, an emoji with a transparent background on top.
    const wash = layerWith([[0, 0, " ", 0, 5]]);
    const art = layerWith([[0, 0, "x", 9, COLOR_INHERIT]]);
    expect(compositeCell([wash, art], 0, 0, DEFAULTS)).toEqual({ char: "x", fg: 9, bg: 5 });
  });

  it("carries the foreground with whichever grapheme won", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = layerWith([[0, 0, EMPTY, 9, 8]]);
    // The top layer has no grapheme, so its foreground is not used.
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).fg).toBe(1);
  });

  it("skips hidden layers", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = layerWith([[0, 0, "b", 3, 4]]);
    top.visible = false;
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).char).toBe("a");
  });

  it("falls back to defaults when nothing is painted", () => {
    expect(compositeCell([createLayer(4, 2, "a")], 0, 0, DEFAULTS)).toEqual({
      char: EMPTY,
      fg: 7,
      bg: 0,
    });
  });
});

describe("masks", () => {
  it("allows every cell when unmasked", () => {
    expect(maskAllows(createLayer(2, 1, "a"), 0, 0)).toBe(true);
  });

  it("blocks cells the stencil zeroes out", () => {
    const layer = createLayer(2, 1, "a");
    layer.mask = new Uint8Array([1, 0]);
    expect(maskAllows(layer, 0, 0)).toBe(true);
    expect(maskAllows(layer, 1, 0)).toBe(false);
  });

  it("is bypassed when the mask is disabled", () => {
    const layer = createLayer(2, 1, "a");
    layer.mask = new Uint8Array([0, 0]);
    layer.maskEnabled = false;
    expect(maskAllows(layer, 0, 0)).toBe(true);
  });

  it("hides masked cells from the composite without erasing them", () => {
    const bottom = layerWith([[0, 0, "a", 1, 2]]);
    const top = layerWith([[0, 0, "b", 3, 4]]);
    top.mask = new Uint8Array(top.grid.chars.length);
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).char).toBe("a");
    top.maskEnabled = false;
    expect(compositeCell([bottom, top], 0, 0, DEFAULTS).char).toBe("b");
  });
});

describe("resizeLayer", () => {
  it("resizes the grid and the mask together", () => {
    const layer = layerWith([[0, 0, "a", 1, 2]]);
    layer.mask = new Uint8Array(layer.grid.chars.length).fill(1);
    const out = resizeLayer(layer, 6, 3);
    expect(out.grid.width).toBe(6);
    expect(out.mask).not.toBeNull();
    expect(out.mask!.length).toBe(18);
    expect(out.mask![cellIndex(out.grid, 0, 0)]).toBe(1);
    // Newly exposed area is masked out until painted.
    expect(out.mask![cellIndex(out.grid, 5, 2)]).toBe(0);
  });

  it("leaves an unmasked layer unmasked", () => {
    expect(resizeLayer(createLayer(2, 2, "a"), 4, 4).mask).toBeNull();
  });
});

describe("cloneLayer", () => {
  it("deep copies grid and mask", () => {
    const layer = layerWith([[0, 0, "a", 1, 2]]);
    layer.mask = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1]);
    const copy = cloneLayer(layer);
    setCell(copy.grid, 1, 0, { char: "z", fg: 0, bg: 0 });
    copy.mask![0] = 0;
    expect(layer.grid.chars[1]).toBe(EMPTY);
    expect(layer.mask![0]).toBe(1);
  });

  it("keeps a null mask null", () => {
    expect(cloneLayer(createLayer(2, 2, "a")).mask).toBeNull();
  });
});
