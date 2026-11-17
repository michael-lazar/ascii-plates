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

import type { PasteMode } from "@/core/paint";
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
 * The three paste modes as stacked sheets, the block in front large.
 *
 * The white sheet is what is already on the canvas and the teal one is
 * the block (teal being the stamp's hue). Over is mostly teal, Under
 * mostly white, and Transparent hatches the block so the canvas shows
 * through. The best of eight stacked-sheet drawings; the bar went with
 * the words, which need no learning, and had the room for them.
 */
export const BIG_FRONT_SHEET_PASTE_PIXELS: Record<PasteMode, Pixels> = {
  transparent: [
    "................",
    ".KKKKKKKK.......",
    ".KWWWWWLK.......",
    ".KWWWWWLK.......",
    ".KWWKKKKKKKKKKK.",
    ".KWWKWWCK.C..CK.",
    ".KWWKWCLKC..C.K.",
    ".KLLKCLLC..C..K.",
    ".KKKKKKCK.C..CK.",
    "....K.C..C..C.K.",
    "....KC..C..C..K.",
    "....K..C..C..CK.",
    "....K.C..C..C.K.",
    "....KC..C..C..K.",
    "....KKKKKKKKKKK.",
    "................",
  ],
  over: [
    "................",
    ".KKKKKKKK.......",
    ".KWWWWWLK.......",
    ".KWWWWWLK.......",
    ".KWWKKKKKKKKKKK.",
    ".KWWKccccccccCK.",
    ".KWWKccccccccCK.",
    ".KLLKccccccccCK.",
    ".KKKKccccccccCK.",
    "....KccccccccCK.",
    "....KccccccccCK.",
    "....KccccccccCK.",
    "....KccccccccCK.",
    "....KCCCCCCCCCK.",
    "....KKKKKKKKKKK.",
    "................",
  ],
  under: [
    "................",
    ".KKKKKKKK.......",
    ".KcccccCK.......",
    ".KcccccCK.......",
    ".KccKKKKKKKKKKK.",
    ".KccKWWWWWWWWLK.",
    ".KccKWWWWWWWWLK.",
    ".KCCKWWWWWWWWLK.",
    ".KKKKWWWWWWWWLK.",
    "....KWWWWWWWWLK.",
    "....KWWWWWWWWLK.",
    "....KWWWWWWWWLK.",
    "....KWWWWWWWWLK.",
    "....KLLLLLLLLLK.",
    "....KKKKKKKKKKK.",
    "................",
  ],
};

/**
 * The spline curve presets as a corner with nodes.
 *
 * One corner at three radii, with a node at each end; on the curved two
 * the corner is drawn off the curve, as a pen tool's control point is.
 * The most readable of the icon tries, but a spline passes through its
 * points rather than rounding them off, so the picture is not quite what
 * the setting does. The bar went with the words.
 */
export const CORNER_TENSION_PIXELS: Record<"straight" | "gentle" | "smooth", Pixels> = {
  straight: [
    "................",
    "................",
    "..KKKBBBBBBBBKKK",
    "..KWKBBBBBBBBKWK",
    "..KKK........KKK",
    "..BB............",
    "..BB............",
    "..BB............",
    "..BB............",
    "..BB............",
    "..BB............",
    "..BB............",
    "..BB............",
    "..KKK...........",
    "..KWK...........",
    "..KKK...........",
  ],
  gentle: [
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
  ],
  smooth: [
    "................",
    "...K............",
    "..KWK.......BKKK",
    ".KWWWK...BBBBKWK",
    "..KWK..BBBB..KKK",
    "...K..BBB.......",
    ".....BB.........",
    "....BB..........",
    "....BB..........",
    "...BB...........",
    "...BB...........",
    "...B............",
    "..BB............",
    "..KKK...........",
    "..KWK...........",
    "..KKK...........",
  ],
};
