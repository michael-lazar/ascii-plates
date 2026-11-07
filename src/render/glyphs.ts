/**
 * Which characters the machine can actually draw.
 *
 * A code point with no glyph in any installed font comes out as the "tofu"
 * box, and a catalogue full of identical empty rectangles is a catalogue
 * you cannot pick from. Coverage is found by drawing the character and
 * comparing the pixels against the box itself: measuring the advance
 * instead would be cheaper and wrong, because plenty of real glyphs are
 * exactly as wide as the box is.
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
}

/**
 * A probe for one font family, or null where coverage cannot be told.
 *
 * Null is the honest answer whenever the measurement is not trustworthy --
 * no canvas, missing glyphs that do not look alike, or a box
 * indistinguishable from a letter -- and callers show everything rather
 * than hiding characters on a guess.
 */
export function createGlyphProbe(family: string): GlyphProbe | null {
  const canvas = document.createElement("canvas");
  canvas.width = PROBE_BOX;
  canvas.height = PROBE_BOX;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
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

  const seen = new Map<string, boolean>();
  return {
    draws(char: string): boolean {
      const known = seen.get(char);
      if (known !== undefined) return known;
      const drawn = signature(char) !== tofu;
      seen.set(char, drawn);
      return drawn;
    },
  };
}
