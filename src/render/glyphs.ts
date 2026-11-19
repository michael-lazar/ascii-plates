/**
 * Which characters the machine can actually draw.
 *
 * A code point with no glyph in any installed font comes out as the "tofu"
 * box, and a catalogue full of identical empty rectangles is a catalogue
 * you cannot pick from. Coverage is found by drawing the character and
 * comparing the pixels against the box itself.
 *
 * The expensive part is shaping a character the font stack has never
 * seen -- finding which font has it and laying it out -- which happens
 * the first time anything draws or measures it, and once. Measured in
 * the app, `measureText` shapes a fresh character in about a third of
 * the time `fillText` takes to shape and rasterise it, and reading the
 * pixels back afterwards is cheap. So the metrics are asked first: a
 * glyph's advance and the four edges of its ink, and a glyph whose box
 * is not the tofu's box is not the tofu. Only the ones that measure the
 * same -- a full block, a few box-drawing pieces -- are drawn and read,
 * and by then they are shaped. Measuring the advance alone would have
 * been wrong, because plenty of real glyphs are exactly as wide as the
 * box is; measuring all four edges with it is what makes the shortcut
 * safe, and the pixel read is still there for the handful it cannot tell
 * apart.
 *
 * Eleven thousand characters still take over a second the first time,
 * whatever asks. That happens once, in the background; see drawableGlyphs.
 */

import { cssFamily } from "@/render/metrics";

/**
 * Code points Unicode has left unassigned, and which no font should
 * therefore have a glyph for. Three of them, because they are only useful
 * if they agree: a platform that draws one missing character differently
 * from another -- macOS's Last Resort font does this per Unicode block --
 * has no single box to compare against.
 */
const MISSING_PROBES = ["\u0E7F", "\u05FF", "\u{EFFFF}"];

/** A character certain to have a glyph, for checking the test itself works. */
const PRESENT_PROBE = "M";

/** Size the probes are drawn at. Coverage does not depend on it. */
const PROBE_SIZE = 16;

/** The canvas side: two cells each way, so a wide glyph still fits. */
const PROBE_BOX = PROBE_SIZE * 2;

export interface GlyphProbe {
  /** False when the font stack has no glyph and the cell would show a box. */
  draws(char: string): boolean;
  /**
   * Whether `draws` has already answered for this character, and so would
   * answer again for free. The first answer shapes the glyph, which is the
   * expensive part; a caller with thousands to ask can tell from this
   * whether to ask them all at once or a slice at a time.
   */
  known(char: string): boolean;
}

/** A square canvas to probe on, `side` pixels each way, read back often. */
export type ProbeContext = (
  side: number,
) => CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

/** A canvas on the page. */
function pageContext(side: number): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  return canvas.getContext("2d", { willReadFrequently: true });
}

/**
 * A probe for one font family, or null where coverage cannot be told.
 *
 * Null is the honest answer whenever the measurement is not trustworthy --
 * no canvas, missing glyphs that do not look alike, or a box
 * indistinguishable from a letter -- and callers show everything rather
 * than hiding characters on a guess.
 */
export function createGlyphProbe(
  family: string,
  context: ProbeContext = pageContext,
): GlyphProbe | null {
  const ctx = context(PROBE_BOX);
  if (!ctx) return null;

  ctx.font = `${PROBE_SIZE}px ${cssFamily(family)}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000000";

  /** A hash of what one character puts on the canvas, by coverage alone. */
  const signature = (char: string): number => {
    ctx.clearRect(0, 0, PROBE_BOX, PROBE_BOX);
    ctx.fillText(char, PROBE_BOX / 2, PROBE_BOX / 2);
    const { data } = ctx.getImageData(0, 0, PROBE_BOX, PROBE_BOX);
    // FNV-1a over the alpha channel: the colour is fixed, so alpha is the
    // whole of the mark.
    let hash = 0x811c9dc5;
    for (let i = 3; i < data.length; i += 4) {
      hash ^= data[i]!;
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  };

  const tofu = signature(MISSING_PROBES[0]!);
  const agree = MISSING_PROBES.every((probe) => signature(probe) === tofu);
  if (!agree || signature(PRESENT_PROBE) === tofu) return null;

  /**
   * The shape of a glyph by its metrics alone: the advance and the four
   * edges of the ink. A string, so two shapes compare with one `!==`.
   */
  const outline = (char: string): string => {
    const m = ctx.measureText(char);
    return [
      m.width,
      m.actualBoundingBoxLeft,
      m.actualBoundingBoxRight,
      m.actualBoundingBoxAscent,
      m.actualBoundingBoxDescent,
    ].join("|");
  };

  /*
   * The shortcut is trusted only where it has shown it can tell: every
   * missing probe measures the same, and the letter measures differently.
   * A canvas that reports no bounding box -- the test suite's, for one --
   * fails that and every character takes the slow road, which is the
   * road that was always there.
   */
  const tofuOutline = outline(MISSING_PROBES[0]!);
  const metricsTell =
    MISSING_PROBES.every((probe) => outline(probe) === tofuOutline) &&
    outline(PRESENT_PROBE) !== tofuOutline;

  const seen = new Map<string, boolean>();
  return {
    known(char: string): boolean {
      return seen.has(char);
    },
    draws(char: string): boolean {
      const known = seen.get(char);
      if (known !== undefined) return known;
      const drawn = metricsTell && outline(char) !== tofuOutline ? true : signature(char) !== tofu;
      seen.set(char, drawn);
      return drawn;
    },
  };
}
