import { describe, expect, it } from "vitest";
import {
  cellToPixel,
  centerViewport,
  clampFont,
  clampZoom,
  cssFamily,
  DEFAULT_FONT,
  fitZoom,
  fontString,
  gridPixelSize,
  isMonospaced,
  MAX_ZOOM,
  MIN_ZOOM,
  measureCell,
  pixelToCell,
  type TextMeasurer,
  type Viewport,
  zoomAt,
} from "@/render/metrics";

/** A measurer with a fixed advance, so geometry is exact in tests. */
function measurer(advance: number): TextMeasurer {
  return { font: "", measureText: () => ({ width: advance }) };
}

const VIEWPORT: Viewport = { zoom: 1, offsetX: 0, offsetY: 0 };

describe("fontString", () => {
  it("builds a canvas font string", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 14, family: "Courier" })).toBe('14px "Courier"');
  });

  it("leaves a stack and a generic keyword alone", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 12, family: "Menlo, Consolas, monospace" })).toBe(
      "12px Menlo, Consolas, monospace",
    );
    expect(fontString({ ...DEFAULT_FONT, size: 12, family: "monospace" })).toBe("12px monospace");
  });
});

describe("cssFamily", () => {
  it("quotes a name a bare identifier could not spell", () => {
    // `16px IBM 3270` is invalid CSS: an identifier cannot start with a
    // digit, so the whole declaration is dropped and the font never changes.
    expect(cssFamily("IBM 3270")).toBe('"IBM 3270"');
  });

  it("escapes a quote inside a name", () => {
    expect(cssFamily('Odd "Face"')).toBe('"Odd \\"Face\\""');
  });

  it("falls back to monospace when there is no name at all", () => {
    expect(cssFamily("  ")).toBe("monospace");
  });
});

describe("isMonospaced", () => {
  /** A measurer that gives one family a fixed advance and the rest a varying one. */
  function pitchMeasurer(fixed: string): TextMeasurer {
    return {
      font: "",
      measureText(text: string) {
        if (this.font.includes(fixed)) return { width: 9 };
        return { width: text === "i" ? 4 : 12 };
      },
    };
  }

  it("is true for a family that draws every glyph on one advance", () => {
    expect(isMonospaced("Fixed Face", pitchMeasurer("Fixed Face"))).toBe(true);
  });

  it("is false for a proportional one", () => {
    expect(isMonospaced("Wide Face", pitchMeasurer("Fixed Face"))).toBe(false);
  });

  it("is false when nothing can be measured", () => {
    expect(isMonospaced("Missing", { font: "", measureText: () => ({ width: 0 }) })).toBe(false);
  });
});

describe("measureCell", () => {
  it("uses the measured advance for the cell width", () => {
    const metrics = measureCell({ ...DEFAULT_FONT, size: 16 }, measurer(10));
    expect(metrics.cellWidth).toBe(10);
  });

  it("adds letter spacing to the cell width", () => {
    const metrics = measureCell({ ...DEFAULT_FONT, letterSpacing: 3 }, measurer(10));
    expect(metrics.cellWidth).toBe(13);
  });

  it("allows negative letter spacing to tighten the grid", () => {
    expect(measureCell({ ...DEFAULT_FONT, letterSpacing: -4 }, measurer(10)).cellWidth).toBe(6);
  });

  it("never produces a cell narrower than one pixel", () => {
    expect(measureCell({ ...DEFAULT_FONT, letterSpacing: -4 }, measurer(1)).cellWidth).toBe(1);
  });

  it("derives cell height from the line height multiplier", () => {
    const metrics = measureCell({ ...DEFAULT_FONT, size: 20, lineHeight: 1.5 }, measurer(10));
    expect(metrics.cellHeight).toBe(30);
  });

  it("falls back to a ratio of the font size with no measurer", () => {
    expect(measureCell({ ...DEFAULT_FONT, size: 20 }, null).cellWidth).toBe(12);
  });

  it("ignores a measurer that returns nothing usable", () => {
    const broken: TextMeasurer = { font: "", measureText: () => ({ width: 0 }) };
    expect(measureCell({ ...DEFAULT_FONT, size: 20 }, broken).cellWidth).toBe(12);
  });
});

describe("clampFont", () => {
  it("clamps each dimension into range", () => {
    const font = clampFont({ family: "x", size: 500, letterSpacing: -99, lineHeight: 99 });
    expect(font.size).toBe(96);
    expect(font.letterSpacing).toBe(-4);
    expect(font.lineHeight).toBe(3);
  });

  it("replaces a non-finite value with the minimum", () => {
    expect(clampFont({ ...DEFAULT_FONT, size: Number.NaN }).size).toBe(6);
  });

  it("leaves the family alone", () => {
    expect(clampFont({ ...DEFAULT_FONT, family: "Iosevka" }).family).toBe("Iosevka");
  });
});

describe("clampZoom", () => {
  it("clamps to the supported range", () => {
    expect(clampZoom(0.01)).toBe(MIN_ZOOM);
    expect(clampZoom(999)).toBe(MAX_ZOOM);
    expect(clampZoom(2)).toBe(2);
  });
});

describe("cellToPixel / pixelToCell", () => {
  const metrics = measureCell(DEFAULT_FONT, measurer(10));

  it("maps a cell to its top-left pixel", () => {
    expect(cellToPixel(2, 1, metrics, VIEWPORT)).toEqual({ x: 20, y: metrics.cellHeight });
  });

  it("accounts for the viewport offset and zoom", () => {
    const viewport = { zoom: 2, offsetX: 5, offsetY: 7 };
    expect(cellToPixel(1, 0, metrics, viewport).x).toBe(25);
  });

  it("round trips a pixel inside a cell back to that cell", () => {
    const viewport = { zoom: 2, offsetX: 13, offsetY: -4 };
    for (const [x, y] of [
      [0, 0],
      [3, 2],
      [7, 5],
    ] as const) {
      const px = cellToPixel(x, y, metrics, viewport);
      expect(pixelToCell(px.x + 1, px.y + 1, metrics, viewport)).toEqual({ x, y });
    }
  });

  it("returns negative coordinates for pixels left of the grid", () => {
    expect(pixelToCell(-1, -1, metrics, VIEWPORT)).toEqual({ x: -1, y: -1 });
  });
});

describe("gridPixelSize", () => {
  it("scales with zoom", () => {
    const metrics = measureCell(DEFAULT_FONT, measurer(10));
    expect(gridPixelSize(4, 2, metrics, { zoom: 2, offsetX: 0, offsetY: 0 })).toEqual({
      width: 80,
      height: metrics.cellHeight * 4,
    });
  });
});

describe("zoomAt", () => {
  const metrics = measureCell(DEFAULT_FONT, measurer(10));

  it("keeps the cell under the anchor pixel in place", () => {
    const before = { zoom: 1, offsetX: 0, offsetY: 0 };
    const anchor = { x: 55, y: 40 };
    const cellBefore = pixelToCell(anchor.x, anchor.y, metrics, before);
    const after = zoomAt(before, 3, anchor.x, anchor.y);
    expect(pixelToCell(anchor.x, anchor.y, metrics, after)).toEqual(cellBefore);
  });

  it("clamps the resulting zoom", () => {
    expect(zoomAt(VIEWPORT, 9999, 0, 0).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(VIEWPORT, 0, 0, 0).zoom).toBe(MIN_ZOOM);
  });

  it("leaves the offset alone when zooming about the origin", () => {
    expect(zoomAt({ zoom: 1, offsetX: 0, offsetY: 0 }, 2, 0, 0)).toEqual({
      zoom: 2,
      offsetX: 0,
      offsetY: 0,
    });
  });
});

describe("centerViewport", () => {
  it("centres the grid in the view", () => {
    const metrics = measureCell({ ...DEFAULT_FONT, size: 10, lineHeight: 1 }, measurer(10));
    const viewport = centerViewport(10, 10, metrics, 1, 300, 200);
    expect(viewport.offsetX).toBe(100);
    expect(viewport.offsetY).toBe(50);
  });

  it("allows a negative offset when the grid is larger than the view", () => {
    const metrics = measureCell({ ...DEFAULT_FONT, size: 10, lineHeight: 1 }, measurer(10));
    expect(centerViewport(100, 1, metrics, 1, 200, 200).offsetX).toBe(-400);
  });
});

describe("fitZoom", () => {
  const metrics = measureCell({ ...DEFAULT_FONT, size: 10, lineHeight: 1 }, measurer(10));

  it("picks the zoom that makes the grid fit with margin", () => {
    // 10 cells * 10px = 100px of content; 100px of usable width after margins.
    expect(fitZoom(10, 10, metrics, 164, 164, 32)).toBe(1);
  });

  it("is limited by the tighter of the two axes", () => {
    // Width would allow 10x, height only 1x, so height wins.
    expect(fitZoom(10, 10, metrics, 1064, 164, 32)).toBe(1);
  });

  it("stays within the zoom range", () => {
    expect(fitZoom(1000, 1000, metrics, 100, 100)).toBe(MIN_ZOOM);
  });
});
