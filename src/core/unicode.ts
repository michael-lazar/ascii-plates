/**
 * Grapheme segmentation and terminal cell width.
 *
 * A plate cell holds exactly one grapheme cluster, which occupies either one
 * or two columns. Width follows the usual terminal convention: East Asian
 * Wide/Fullwidth and emoji-presentation characters take two columns,
 * everything else takes one -- except the East Asian Ambiguous characters,
 * which take whichever the open plate's font says (see `setAmbiguousWidth`).
 */

import { AMBIGUOUS_RANGES } from "@/core/ambiguous";

/** Ranges with East Asian Width W or F, plus default-emoji-presentation. */
// biome-ignore format: tabular data reads better unwrapped
const WIDE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec],
  [0x23f0, 0x23f0], [0x23f3, 0x23f3], [0x25fd, 0x25fe], [0x2614, 0x2615],
  [0x2648, 0x2653], [0x267f, 0x267f], [0x2693, 0x2693], [0x26a1, 0x26a1],
  [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5], [0x26ce, 0x26ce],
  [0x26d4, 0x26d4], [0x26ea, 0x26ea], [0x26f2, 0x26f3], [0x26f5, 0x26f5],
  [0x26fa, 0x26fa], [0x26fd, 0x26fd], [0x2705, 0x2705], [0x270a, 0x270b],
  [0x2728, 0x2728], [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755],
  [0x2757, 0x2757], [0x2795, 0x2797], [0x27b0, 0x27b0], [0x27bf, 0x27bf],
  [0x2b1b, 0x2b1c], [0x2b50, 0x2b50], [0x2b55, 0x2b55], [0x2e80, 0x2e99],
  [0x2e9b, 0x2ef3], [0x2f00, 0x2fd5], [0x2ff0, 0x2ffb], [0x3000, 0x303e],
  [0x3041, 0x3096], [0x3099, 0x30ff], [0x3105, 0x312f], [0x3131, 0x318e],
  [0x3190, 0x31e3], [0x31f0, 0x321e], [0x3220, 0x3247], [0x3250, 0x4dbf],
  [0x4e00, 0xa48c], [0xa490, 0xa4c6], [0xa960, 0xa97c], [0xac00, 0xd7a3],
  [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe52], [0xfe54, 0xfe66],
  [0xfe68, 0xfe6b], [0xff01, 0xff60], [0xffe0, 0xffe6],
  [0x16fe0, 0x16fe4], [0x16ff0, 0x16ff1], [0x17000, 0x187f7],
  [0x18800, 0x18cd5], [0x18d00, 0x18d08], [0x1aff0, 0x1aff3],
  [0x1aff5, 0x1affb], [0x1affd, 0x1affe], [0x1b000, 0x1b122],
  [0x1b132, 0x1b132], [0x1b150, 0x1b152], [0x1b155, 0x1b155],
  [0x1b164, 0x1b167], [0x1b170, 0x1b2fb], [0x1f004, 0x1f004],
  [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a],
  [0x1f200, 0x1f320], [0x1f32d, 0x1f335], [0x1f337, 0x1f37c],
  [0x1f37e, 0x1f393], [0x1f3a0, 0x1f3ca], [0x1f3cf, 0x1f3d3],
  [0x1f3e0, 0x1f3f0], [0x1f3f4, 0x1f3f4], [0x1f3f8, 0x1f43e],
  [0x1f440, 0x1f440], [0x1f442, 0x1f4fc], [0x1f4ff, 0x1f53d],
  [0x1f54b, 0x1f54e], [0x1f550, 0x1f567], [0x1f57a, 0x1f57a],
  [0x1f595, 0x1f596], [0x1f5a4, 0x1f5a4], [0x1f5fb, 0x1f64f],
  [0x1f680, 0x1f6c5], [0x1f6cc, 0x1f6cc], [0x1f6d0, 0x1f6d2],
  [0x1f6d5, 0x1f6d7], [0x1f6dc, 0x1f6df], [0x1f6eb, 0x1f6ec],
  [0x1f6f4, 0x1f6fc], [0x1f7e0, 0x1f7eb], [0x1f7f0, 0x1f7f0],
  [0x1f90c, 0x1f93a], [0x1f93c, 0x1f945], [0x1f947, 0x1f9ff],
  [0x1fa70, 0x1fa7c], [0x1fa80, 0x1fa89], [0x1fa8f, 0x1fac6],
  [0x1face, 0x1fadc], [0x1fadf, 0x1fae9], [0x1faf0, 0x1faf8],
  [0x20000, 0x2fffd], [0x30000, 0x3fffd],
];

/** Ranges that render with no advance of their own (combining marks, format). */
// biome-ignore format: tabular data reads better unwrapped
const ZERO_WIDTH_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0300, 0x036f], [0x0483, 0x0489], [0x0591, 0x05bd], [0x05bf, 0x05bf],
  [0x05c1, 0x05c2], [0x05c4, 0x05c5], [0x05c7, 0x05c7], [0x0610, 0x061a],
  [0x064b, 0x065f], [0x0670, 0x0670], [0x06d6, 0x06dc], [0x06df, 0x06e4],
  [0x06e7, 0x06e8], [0x06ea, 0x06ed], [0x0711, 0x0711], [0x0730, 0x074a],
  [0x07a6, 0x07b0], [0x07eb, 0x07f3], [0x0816, 0x0819], [0x081b, 0x0823],
  [0x0825, 0x0827], [0x0829, 0x082d], [0x0859, 0x085b], [0x08e3, 0x0903],
  [0x093a, 0x093c], [0x093e, 0x094f], [0x0951, 0x0957], [0x0962, 0x0963],
  [0x0981, 0x0983], [0x09bc, 0x09bc], [0x09be, 0x09c4], [0x09cd, 0x09cd],
  [0x0a01, 0x0a03], [0x0a3c, 0x0a51], [0x0b01, 0x0b03], [0x0b3c, 0x0b57],
  [0x0bbe, 0x0bcd], [0x0c00, 0x0c04], [0x0c3e, 0x0c56], [0x0cbc, 0x0ccd],
  [0x0d00, 0x0d03], [0x0d3b, 0x0d4d], [0x0e31, 0x0e31], [0x0e34, 0x0e3a],
  [0x0e47, 0x0e4e], [0x0eb1, 0x0eb1], [0x0eb4, 0x0ebc], [0x0f18, 0x0f19],
  [0x0f35, 0x0f35], [0x0f37, 0x0f37], [0x0f39, 0x0f39], [0x0f71, 0x0f87],
  [0x135d, 0x135f], [0x1712, 0x1714], [0x17b4, 0x17d3], [0x180b, 0x180e],
  [0x1ab0, 0x1aff], [0x1dc0, 0x1dff], [0x200b, 0x200f], [0x202a, 0x202e],
  [0x2060, 0x2064], [0x206a, 0x206f], [0x20d0, 0x20f0], [0x2cef, 0x2cf1],
  [0x302a, 0x302f], [0x3099, 0x309a], [0xfe00, 0xfe0f], [0xfe20, 0xfe2f],
  [0xfeff, 0xfeff], [0xfff9, 0xfffb], [0x1d167, 0x1d169], [0x1d17b, 0x1d182],
  [0x1d185, 0x1d18b], [0x1d1aa, 0x1d1ad], [0x1d242, 0x1d244],
  [0xe0001, 0xe0001], [0xe0020, 0xe007f], [0xe0100, 0xe01ef],
];

function inRanges(cp: number, ranges: ReadonlyArray<readonly [number, number]>): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const range = ranges[mid]!;
    if (cp < range[0]) hi = mid - 1;
    else if (cp > range[1]) lo = mid + 1;
    else return true;
  }
  return false;
}

export const VARIATION_SELECTOR_16 = "\ufe0f";
export const VARIATION_SELECTOR_15 = "\ufe0e";
export const ZERO_WIDTH_JOINER = "\u200d";

/** True for a lone code point that advances the cursor by two columns. */
export function isWideCodePoint(cp: number): boolean {
  return inRanges(cp, WIDE_RANGES);
}

/** True for a code point whose width Unicode leaves to the context: one column or two. */
export function isAmbiguousCodePoint(cp: number): boolean {
  return inRanges(cp, AMBIGUOUS_RANGES);
}

/**
 * How many columns an ambiguous character takes.
 *
 * One setting for the whole app rather than an argument through every
 * function that lays a character down, because the app has one plate
 * open and the plate's font decides it. The store sets it from the plate
 * every time the plate changes, before anything draws; a caller laying out
 * some other plate wraps the work in `withAmbiguousWidth`.
 */
let ambiguousWidth: 1 | 2 = 1;

export function setAmbiguousWidth(width: 1 | 2): void {
  ambiguousWidth = width;
}

export function getAmbiguousWidth(): 1 | 2 {
  return ambiguousWidth;
}

/** Run `fn` with ambiguous characters taking `width` columns, then put the setting back. */
export function withAmbiguousWidth<T>(width: 1 | 2, fn: () => T): T {
  const before = ambiguousWidth;
  ambiguousWidth = width;
  try {
    return fn();
  } finally {
    ambiguousWidth = before;
  }
}

/** True for a lone code point that does not advance the cursor at all. */
export function isZeroWidthCodePoint(cp: number): boolean {
  return inRanges(cp, ZERO_WIDTH_RANGES);
}

/**
 * Column count for a single grapheme cluster: 1 or 2.
 *
 * Presentation selectors win over the base character's own width, so U+2764
 * is one column bare, two columns when followed by VS16.
 */
export function graphemeWidth(grapheme: string): 1 | 2 {
  if (grapheme === "") return 1;

  // Flags are regional-indicator pairs and always render double-width.
  const first = grapheme.codePointAt(0)!;
  if (first >= 0x1f1e6 && first <= 0x1f1ff) return 2;

  if (grapheme.includes(ZERO_WIDTH_JOINER)) return 2;
  if (grapheme.includes(VARIATION_SELECTOR_16)) return 2;
  if (grapheme.includes(VARIATION_SELECTOR_15)) return 1;

  if (isWideCodePoint(first)) return 2;
  return isAmbiguousCodePoint(first) ? ambiguousWidth : 1;
}

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/** Split a string into grapheme clusters. */
export function toGraphemes(text: string): string[] {
  if (!segmenter) return Array.from(text);
  const out: string[] = [];
  for (const { segment } of segmenter.segment(text)) out.push(segment);
  return out;
}

/** Total column count of a string. */
export function stringWidth(text: string): number {
  let total = 0;
  for (const g of toGraphemes(text)) total += graphemeWidth(g);
  return total;
}

/** First grapheme cluster of a string, or "" when empty. */
export function firstGrapheme(text: string): string {
  if (text === "") return "";
  if (!segmenter) return String.fromCodePoint(text.codePointAt(0)!);
  for (const { segment } of segmenter.segment(text)) return segment;
  return "";
}
