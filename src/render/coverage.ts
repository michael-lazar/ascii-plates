/**
 * Which characters a font file has glyphs for.
 *
 * Read from the font's own character map -- its `cmap` table -- rather
 * than measured, so the answer is exact, takes milliseconds, and says
 * what *this* font draws. Drawing a character and looking at the pixels
 * cannot tell the font's glyph from one the system borrowed from another
 * font, and borrowing is exactly what the picker needs to see past.
 *
 * Formats 4 (the Basic Multilingual Plane) and 12 (everything) between
 * them cover every font anyone draws a grid in. A collection (`.ttc`)
 * holds several faces, and the one asked for is found by its PostScript
 * name.
 */

export interface Coverage {
  /** Whether the font maps this code point to a glyph. */
  has(cp: number): boolean;
  /** How many code points it maps. */
  readonly size: number;
  /** Every code point it maps, lowest first. */
  codePoints(): Iterable<number>;
}

/**
 * Joiners and the text-style selector, which say how to draw a sequence
 * rather than what is in it. The emoji-style selector (U+FE0F) is not
 * one of them: it asks for a colour emoji, which a text font that has the
 * plain character still does not draw.
 */
const SEQUENCE_CONTROLS = /\u200d|\ufe0e/gu;

/**
 * Whether the font itself has every character in a grapheme.
 *
 * The joiners in a sequence are instructions, not characters a font is
 * expected to carry, so they are not asked about.
 * No coverage to ask means no way to tell, and everything counts as the
 * font's own rather than being left out on a guess.
 */
export function covers(coverage: Coverage | null, char: string): boolean {
  if (!coverage) return true;
  for (const c of char.replace(SEQUENCE_CONTROLS, "")) {
    if (!coverage.has(c.codePointAt(0)!)) return false;
  }
  return true;
}

/** Inclusive [start, end] runs of code points, sorted and not overlapping. */
type Ranges = Array<[number, number]>;

const TAG_TTCF = 0x74746366; // "ttcf"
const TAG_CMAP = 0x636d6170; // "cmap"
const TAG_NAME = 0x6e616d65; // "name"

/** Name ID of the PostScript name, which is what tells faces apart. */
const POSTSCRIPT_NAME_ID = 6;

/** A font whose tables cannot be read. */
export class FontParseError extends Error {}

function tableOffset(view: DataView, faceOffset: number, tag: number): number | null {
  const count = view.getUint16(faceOffset + 4);
  for (let i = 0; i < count; i++) {
    const record = faceOffset + 12 + i * 16;
    if (view.getUint32(record) === tag) return view.getUint32(record + 8);
  }
  return null;
}

/** The offsets of each face's table directory: one for a font, several for a collection. */
function faceOffsets(view: DataView): number[] {
  if (view.getUint32(0) !== TAG_TTCF) return [0];
  const count = view.getUint32(8);
  return Array.from({ length: count }, (_, i) => view.getUint32(12 + i * 4));
}

/** A face's PostScript name, or "" when the font does not carry one it can read. */
function postscriptName(view: DataView, faceOffset: number): string {
  const name = tableOffset(view, faceOffset, TAG_NAME);
  if (name === null) return "";
  const count = view.getUint16(name + 2);
  const strings = name + view.getUint16(name + 4);
  for (let i = 0; i < count; i++) {
    const record = name + 6 + i * 12;
    if (view.getUint16(record + 6) !== POSTSCRIPT_NAME_ID) continue;
    const platform = view.getUint16(record);
    const length = view.getUint16(record + 8);
    const start = strings + view.getUint16(record + 10);
    let out = "";
    if (platform === 1) {
      for (let j = 0; j < length; j++) out += String.fromCharCode(view.getUint8(start + j));
    } else {
      for (let j = 0; j + 1 < length; j += 2) out += String.fromCharCode(view.getUint16(start + j));
    }
    return out;
  }
  return "";
}

function format4(view: DataView, at: number): Ranges {
  const segments = view.getUint16(at + 6) / 2;
  const ends = at + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  const out: Ranges = [];
  for (let s = 0; s < segments; s++) {
    const end = view.getUint16(ends + s * 2);
    const start = view.getUint16(starts + s * 2);
    if (start === 0xffff) continue; // the terminating segment
    const delta = view.getInt16(deltas + s * 2);
    const rangeAt = rangeOffsets + s * 2;
    const rangeOffset = view.getUint16(rangeAt);
    // A segment can still map some of its code points to glyph 0, the
    // missing glyph, so each one is looked up rather than the run assumed.
    for (let cp = start; cp <= end; cp++) {
      let glyph: number;
      if (rangeOffset === 0) {
        glyph = (cp + delta) & 0xffff;
      } else {
        const glyphAt = rangeAt + rangeOffset + (cp - start) * 2;
        glyph = view.getUint16(glyphAt);
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph !== 0) push(out, cp, cp);
    }
  }
  return out;
}

function format12(view: DataView, at: number): Ranges {
  const groups = view.getUint32(at + 12);
  const out: Ranges = [];
  for (let g = 0; g < groups; g++) {
    const record = at + 16 + g * 12;
    const start = view.getUint32(record);
    const end = view.getUint32(record + 4);
    const glyph = view.getUint32(record + 8);
    // A group starting at glyph 0 maps its first code point to the missing glyph.
    push(out, glyph === 0 ? start + 1 : start, end);
  }
  return out;
}

/** Append a run, merging it into the last one where they touch. */
function push(out: Ranges, start: number, end: number): void {
  if (start > end) return;
  const last = out[out.length - 1];
  if (last && start <= last[1] + 1) {
    last[1] = Math.max(last[1], end);
    return;
  }
  out.push([start, end]);
}

/**
 * The best subtable a face has: a full-repertoire format 12 where there
 * is one, else the Unicode BMP format 4. Symbol-encoded and legacy Mac
 * subtables describe something other than Unicode and are passed over.
 */
function readCmap(view: DataView, faceOffset: number): Ranges {
  const cmap = tableOffset(view, faceOffset, TAG_CMAP);
  if (cmap === null) throw new FontParseError("The font has no character map");
  const count = view.getUint16(cmap + 2);
  let bmp: number | null = null;
  let full: number | null = null;
  for (let i = 0; i < count; i++) {
    const record = cmap + 4 + i * 8;
    const platform = view.getUint16(record);
    const encoding = view.getUint16(record + 2);
    const at = cmap + view.getUint32(record + 4);
    const format = view.getUint16(at);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode) continue;
    if (format === 12) full ??= at;
    else if (format === 4) bmp ??= at;
  }
  if (full !== null) return format12(view, full);
  if (bmp !== null) return format4(view, bmp);
  throw new FontParseError("The font has no Unicode character map");
}

function coverageOf(ranges: Ranges): Coverage {
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Ranges = [];
  for (const [start, end] of ranges) push(merged, start, end);
  const size = merged.reduce((total, [start, end]) => total + end - start + 1, 0);
  return {
    size,
    has(cp: number): boolean {
      let lo = 0;
      let hi = merged.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const [start, end] = merged[mid]!;
        if (cp < start) hi = mid - 1;
        else if (cp > end) lo = mid + 1;
        else return true;
      }
      return false;
    },
    *codePoints(): Iterable<number> {
      for (const [start, end] of merged) {
        for (let cp = start; cp <= end; cp++) yield cp;
      }
    },
  };
}

/**
 * The coverage of one face in a font file.
 *
 * `postscript` picks the face out of a collection; for a single font, or
 * a collection with no face of that name, the first face is read.
 */
export function parseCoverage(bytes: ArrayBuffer, postscript = ""): Coverage {
  const view = new DataView(bytes);
  try {
    const faces = faceOffsets(view);
    const face =
      (postscript && faces.find((offset) => postscriptName(view, offset) === postscript)) ||
      faces[0]!;
    return coverageOf(readCmap(view, face));
  } catch (error) {
    if (error instanceof FontParseError) throw error;
    // A RangeError from reading past the end: the file is not what it says.
    throw new FontParseError("The font file could not be read");
  }
}
