import { describe, expect, it } from "vitest";
import {
  cellToPixel,
  centerViewport,
  clampFont,
  clampViewport,
  clampZoom,
  cssFamily,
  DEFAULT_FONT,
  familyLabel,
  fitZoom,
  fontString,
  type GlyphBox,
  gridPixelSize,
  isMonospaced,
  isWebKit,
  MAX_ZOOM,
  MIN_ZOOM,
  measureCell,
  pixelToCell,
  revealViewport,
  seatGlyph,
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
  it("builds a canvas font string, with the default behind the family", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 14, family: "Courier" })).toBe(
      '14px "Courier", monospace',
    );
  });

  it("leaves the generic default alone outside WebKit", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 12, family: "monospace" })).toBe("12px monospace");
  });

  it("leaves any other generic family alone", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 12, family: "serif" })).toBe("12px serif");
  });

  it("treats a comma as part of a name rather than a stack", () => {
    expect(fontString({ ...DEFAULT_FONT, size: 12, family: "Menlo, Consolas" })).toBe(
      '12px "Menlo, Consolas", monospace',
    );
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

describe("isWebKit", () => {
  it("knows Safari and the browsers on iOS, which are all WebKit", () => {
    expect(
      isWebKit(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
      ),
    ).toBe(true);
    expect(
      isWebKit(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(true);
  });

  it("leaves out Chromium, the desktop app, Firefox and jsdom", () => {
    for (const ua of [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ascii-plates/0.1.0 Chrome/150.0.0.0 Electron/40.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0",
      "Mozilla/5.0 (darwin) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/26.1.0",
    ]) {
      expect(isWebKit(ua)).toBe(false);
    }
  });
});

describe("familyLabel", () => {
  it("names a generic keyword the way Settings does", () => {
    expect(familyLabel("monospace")).toBe("Monospace");
    expect(familyLabel(" ui-monospace ")).toBe("Ui-monospace");
  });

  it("leaves a real name as it is", () => {
    expect(familyLabel("Berkeley Mono")).toBe("Berkeley Mono");
    expect(familyLabel("menlo")).toBe("menlo");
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
    const font = clampFont({
      family: "x",
      size: 500,
      letterSpacing: -99,
      lineHeight: 99,
      ambiguousWidth: 1,
      blocks: "font",
    });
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

describe("clampViewport", () => {
  // Cells 10 across and 20 down, in a view 200 by 100.
  const metrics = { ...measureCell(DEFAULT_FONT, measurer(10)), cellHeight: 20 };
  const at = (offsetX: number, offsetY: number, zoom = 1) => ({ zoom, offsetX, offsetY });

  it("leaves a viewport in bounds alone", () => {
    const viewport = at(-50, 20);
    expect(clampViewport(viewport, 40, 10, metrics, 200, 100)).toBe(viewport);
  });

  it("lets a large grid go until its edge reaches the middle of the view", () => {
    // 400 by 200 in a 200 by 100 view: half the view, 100 and 50, stays covered.
    expect(clampViewport(at(5000, 5000), 40, 10, metrics, 200, 100)).toEqual(at(100, 50));
    expect(clampViewport(at(-5000, -5000), 40, 10, metrics, 200, 100)).toEqual(at(-300, -150));
  });

  it("keeps a grid smaller than half the view whole on screen", () => {
    // 50 by 40: it may sit anywhere from flush left to flush right.
    expect(clampViewport(at(-30, 900), 5, 2, metrics, 200, 100)).toEqual(at(0, 60));
  });

  it("measures at the zoom", () => {
    // At 2x the grid is 800 wide, so it can go as far left as -700.
    expect(clampViewport(at(-5000, 0, 2), 40, 10, metrics, 200, 100).offsetX).toBe(-700);
  });
});

describe("revealViewport", () => {
  // Cells 10 across and 20 down, in a view 200 by 100.
  const metrics = { ...measureCell(DEFAULT_FONT, measurer(10)), cellHeight: 20 };
  const reveal = (viewport: Viewport, x: number, y: number, width = 1, height = 1) =>
    revealViewport(viewport, metrics, { x, y, width, height }, 200, 100);

  it("leaves the view alone when the cells are in it", () => {
    expect(reveal(VIEWPORT, 5, 1)).toBe(VIEWPORT);
  });

  it("moves only as far as it takes, a margin clear of the edge", () => {
    // Column 30 starts at 300; with a 20px margin its right edge goes to 180.
    expect(reveal(VIEWPORT, 30, 1)).toEqual({ zoom: 1, offsetX: -130, offsetY: 0 });
    // Back to the left, and up, it lands the margin from the near edge.
    const away = { zoom: 1, offsetX: -500, offsetY: -400 };
    expect(reveal(away, 2, 1)).toEqual({ zoom: 1, offsetX: 0, offsetY: 0 });
  });

  it("measures at the zoom", () => {
    const zoomed = { zoom: 2, offsetX: 0, offsetY: 0 };
    // Column 12 runs from 240 to 260, with a 40px margin.
    expect(reveal(zoomed, 12, 0).offsetX).toBe(-100);
  });

  it("leaves a block too large to fit where it is if any of it shows", () => {
    expect(reveal(VIEWPORT, 10, 1, 40, 1)).toBe(VIEWPORT);
  });

  it("centres a block too large to fit when none of it shows", () => {
    // 400px wide from 1000: its middle, 1200, goes to the view's, 100.
    expect(reveal(VIEWPORT, 100, 0, 40, 1).offsetX).toBe(-1100);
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
    const metrics = measureCell(
      { ...DEFAULT_FONT, size: 10, lineHeight: 1, ambiguousWidth: 1, blocks: "font" },
      measurer(10),
    );
    const viewport = centerViewport(10, 10, metrics, 1, 300, 200);
    expect(viewport.offsetX).toBe(100);
    expect(viewport.offsetY).toBe(50);
  });

  it("allows a negative offset when the grid is larger than the view", () => {
    const metrics = measureCell(
      { ...DEFAULT_FONT, size: 10, lineHeight: 1, ambiguousWidth: 1, blocks: "font" },
      measurer(10),
    );
    expect(centerViewport(100, 1, metrics, 1, 200, 200).offsetX).toBe(-400);
  });
});

describe("fitZoom", () => {
  const metrics = measureCell(
    { ...DEFAULT_FONT, size: 10, lineHeight: 1, ambiguousWidth: 1, blocks: "font" },
    measurer(10),
  );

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

describe("seatGlyph", () => {
  /**
   * Menlo at 12px, which is what the status bar is set in. The face runs
   * from 11.17 above the baseline to 3.5 below it.
   */
  const FACE = { faceAscent: 11.17, faceDescent: 3.5 };
  const LINE = 12;
  const HEIGHT = 15;
  const MARGIN = 2;

  function seat(glyph: Partial<GlyphBox>) {
    return seatGlyph({ ...FACE, ascent: 0, descent: 0, width: 0, ...glyph }, LINE, HEIGHT, MARGIN);
  }

  /** Where the ink lands in the cell once the seat is applied. */
  function gaps(glyph: Partial<GlyphBox>) {
    const box = { ...FACE, ascent: 0, descent: 0, width: 0, ...glyph };
    const { scale, shift } = seatGlyph(box, LINE, HEIGHT, MARGIN);
    const ink = (box.ascent + box.descent) * scale;
    const baseline = (LINE - (box.faceAscent + box.faceDescent)) / 2 + box.faceAscent;
    const inkCentre = baseline - box.ascent + (box.ascent + box.descent) / 2;
    const centre = HEIGHT / 2 + (inkCentre - LINE / 2) * scale + shift;
    return { top: centre - ink / 2, bottom: HEIGHT - (centre + ink / 2) };
  }

  it("leaves an ordinary letter exactly as it is", () => {
    // A cap-height "A": well inside the box at both ends already.
    expect(seat({ ascent: 8.75, descent: 0 })).toEqual({ scale: 1, shift: 0 });
  });

  it("shrinks ink taller than the box will hold", () => {
    // A light vertical, drawn to tile, is taller than the line it sits on.
    const { scale } = seat({ ascent: 11.67, descent: 3.62 });
    expect(scale).toBeCloseTo((HEIGHT - MARGIN * 2) / 15.29, 5);
  });

  it("shrinks it no further than it has to", () => {
    const { scale } = seat({ ascent: 11.67, descent: 3.62 });
    const ink = 15.29 * scale;
    expect(ink).toBeCloseTo(HEIGHT - MARGIN * 2, 5);
  });

  it("clears the margin at both ends, whatever the glyph", () => {
    const glyphs: Array<Partial<GlyphBox>> = [
      { ascent: 11.67, descent: 3.62 }, // a light vertical
      { ascent: 9.23, descent: 3 }, // a full block
      { ascent: 8.75, descent: 0 }, // "A"
      { ascent: 6.72, descent: 2.58 }, // "g", which hangs below the line
      { ascent: -2.5, descent: 4.03 }, // the lower eighth block, on the floor
      { ascent: 11.17, descent: -9.64 }, // the upper eighth block, at the top
      { ascent: 13, descent: 4 }, // an emoji, taller than everything
    ];
    for (const glyph of glyphs) {
      const { top, bottom } = gaps(glyph);
      expect(top).toBeGreaterThanOrEqual(MARGIN - 0.001);
      expect(bottom).toBeGreaterThanOrEqual(MARGIN - 0.001);
    }
  });

  it("keeps a high mark above a low one rather than centring both", () => {
    // The eighth blocks are the same shape at different heights, and the
    // height is what tells them apart.
    const high = gaps({ ascent: 11.17, descent: -9.64 });
    const low = gaps({ ascent: -2.5, descent: 4.03 });
    expect(high.top).toBeLessThan(low.top);
  });

  it("nudges only as far as the margin needs", () => {
    // "g" clears the top easily and comes up just short at the bottom.
    const { scale, shift } = seat({ ascent: 6.72, descent: 2.58 });
    expect(scale).toBe(1);
    expect(shift).toBeLessThan(0);
    expect(shift).toBeGreaterThan(-1.5);
  });

  it("shrinks ink wider than a given width, without a margin", () => {
    // An emoji at 15px is drawn 21px square, wider than the 18px of the
    // two columns it takes.
    const emoji = { ...FACE, ascent: 16, descent: 5, width: 21 };
    expect(seatGlyph(emoji, 15, 40, MARGIN, 18).scale).toBeCloseTo(18 / 21, 5);
    // Within the width, the height alone decides.
    expect(seatGlyph(emoji, 15, 17, 1, 18).scale).toBeCloseTo(15 / 21, 5);
    expect(seatGlyph({ ...emoji, width: 9 }, 15, 40, MARGIN, 18).scale).toBe(1);
  });

  it("shrinks ink far wider than the width only by half", () => {
    // ﷽ at 12px is drawn 77px wide in a field of one 7px column.
    const bismillah = { ...FACE, ascent: 10, descent: 3.7, width: 77 };
    expect(seatGlyph(bismillah, LINE, HEIGHT, MARGIN, 7).scale).toBe(0.5);
    // Still shrunk further where the height asks for more.
    expect(seatGlyph({ ...bismillah, ascent: 30 }, LINE, HEIGHT, MARGIN, 7).scale).toBeCloseTo(
      11 / 33.7,
      5,
    );
  });
});
