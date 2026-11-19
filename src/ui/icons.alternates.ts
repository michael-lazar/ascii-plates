/**
 * Options-bar icons that were drawn, compared and not chosen.
 *
 * Kept as the hairline set is kept in `icons.legacy.tsx`: so the drawings
 * are recoverable without going through the history, and so a decision
 * can be revisited with the candidates in front of it. Each was the
 * runner-up in a round of eight or so; `docs/style/icons.md` says what
 * was picked instead and why.
 *
 * Nothing imports this. The grids are in the same format and palette as
 * the ones in `icons.tsx`, and `pixelIcon` there renders any of them.
 */

import type { Channel } from "@/state/types";

type Pixels = readonly string[];

/**
 * Character, foreground and background, the word processor's way.
 *
 * Font colour as a bar under the glyph, highlight as a block behind it:
 * the convention every editor has taught. Close second to the cell parts
 * that shipped, which pass greyscale on mass where these lean on red and
 * yellow -- two hues the tool column has other uses for.
 */
export const WORD_PROCESSOR_CHANNEL_PIXELS: Record<Channel, Pixels> = {
  char: [
    "................",
    "................",
    "................",
    ".....KK..KK.....",
    ".....KK..KK.....",
    "...KKKKKKKKKK...",
    "...KKKKKKKKKK...",
    ".....KK..KK.....",
    ".....KK..KK.....",
    "...KKKKKKKKKK...",
    "...KKKKKKKKKK...",
    ".....KK..KK.....",
    ".....KK..KK.....",
    "................",
    "................",
    "................",
  ],
  fg: [
    ".....KK..KK.....",
    ".....KK..KK.....",
    "...KKKKKKKKKK...",
    "...KKKKKKKKKK...",
    ".....KK..KK.....",
    ".....KK..KK.....",
    "...KKKKKKKKKK...",
    "...KKKKKKKKKK...",
    ".....KK..KK.....",
    ".....KK..KK.....",
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KrrrrrrrrrrrRK.",
    ".KrrrrrrrrrrrRK.",
    ".KRRRRRRRRRRRRK.",
    ".KKKKKKKKKKKKKK.",
  ],
  bg: [
    "................",
    "KKKKKKKKKKKKKKKK",
    "KYYYYYYYYYYYYYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYKKKKKKKKKKYYK",
    "KYYKKKKKKKKKKYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYKKKKKKKKKKYYK",
    "KYYKKKKKKKKKKYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYYYKKYYKKYYYYK",
    "KYYYYYYYYYYYYYYK",
    "KKKKKKKKKKKKKKKK",
    "................",
  ],
};

/**
 * The spline curves as three nodes, joined straight or by one curve
 * through them, in the Spline tool's pink.
 *
 * A pointed caret for Straight and a round arch for Smooth, one pixel
 * wide, since at two the point and the round top blur into the same hump.
 * Exact where the corner that shipped is not -- a spline does pass
 * through its points -- but nodes on a pink line are the Spline tool's
 * own icon, and beside it in the bar these read as the tool again.
 */
export const THROUGH_POINTS_TENSION_PIXELS: Record<"straight" | "smooth", Pixels> = {
  straight: [
    "................",
    ".......KKK......",
    ".......KWK......",
    ".......KKK......",
    ".......P.P......",
    "......PP.PP.....",
    "......P...P.....",
    ".....PP...PP....",
    "....PP.....PP...",
    "....P.......P...",
    "...PP.......PP..",
    "...P.........P..",
    ".KKK.........KKK",
    ".KWK.........KWK",
    ".KKK.........KKK",
    "................",
  ],
  smooth: [
    "................",
    ".......KKK......",
    "......PKWKP.....",
    ".....PPKKKPP....",
    "....PP.....PP...",
    "....P.......P...",
    "...PP.......PP..",
    "...P.........P..",
    "...P.........P..",
    "..PP.........PP.",
    "..P...........P.",
    "..P...........P.",
    ".KKK.........KKK",
    ".KWK.........KWK",
    ".KKK.........KKK",
    "................",
  ],
};

/**
 * The corner at a middle radius, for Gentle, the curve preset that was
 * dropped. The shipped corners are the other two of the same set.
 */
export const GENTLE_CORNER_PIXELS: Pixels = [
  "................",
  "...K............",
  "..KWK...BBBBBKKK",
  ".KWWWKBBBBBBBKWK",
  "..KWKBBB.....KKK",
  "...KBB..........",
  "...BB...........",
  "...BB...........",
  "..BB............",
  "..BB............",
  "..BB............",
  "..BB............",
  "..BB............",
  "..KKK...........",
  "..KWK...........",
  "..KKK...........",
];
