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
export const WORD_PROCESSOR_CHANNEL_PIXELS: Record<Exclude<Channel, "attr">, Pixels> = {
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
 * Exact where the corner that was picked is not -- a spline does pass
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
 * The spline curves as a corner with nodes, the drawings that shipped
 * beside Straight and Smooth until splines became straight only and the
 * Curve choice went with them.
 *
 * One corner, drawn square for Straight and rounded for Smooth, with a
 * node at each end; on the curved one the corner is drawn off the curve,
 * as a pen tool's control point is.
 */
export const CORNER_TENSION_PIXELS: Record<"straight" | "smooth", Pixels> = {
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

/**
 * The corner at a middle radius, for Gentle, the curve preset that was
 * dropped first. The other two of the same set are above.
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

/**
 * The Spline tool's icon from when guides could curve: an arch through
 * three hollow points. Replaced by the same points joined straight.
 */
export const CURVED_SPLINE_PIXELS: Pixels = [
  "................",
  "................",
  "................",
  ".......KKKK.....",
  "......PKWWKP....",
  ".....PPKWWKP....",
  "....PPPKKKKPP...",
  "....PP.....PPP..",
  "...PPP......PP..",
  "...PP.......PP..",
  "...PP.......KKKK",
  ".KKKK.......KWWK",
  ".KWWK.......KWWK",
  ".KWWK.......KKKK",
  ".KKKK...........",
  "................",
];

/**
 * Fill's reaches with the paint shaded as the tool icons are lit: each
 * wall throws a pixel of shadow down and to the right. The closest of the
 * shadings; the flat paint read more plainly at sixteen pixels.
 */
export const CAST_SHADOW_REACH_PIXELS: Record<"touching" | "layer", Pixels> = {
  touching: [
    "KKKKKKKKKKKKKKKK",
    "KLLLLLLLLLLLLLLK",
    "KLWWWWWWWWWWWWWK",
    "KLWKKKKKKKKKKLWK",
    "KLWKVKVVVVVVKLWK",
    "KLWKVKKvvvvvKLWK",
    "KLWKVKWKvvvvKLWK",
    "KLWKVKWWKvvvKLWK",
    "KLWKVKWWWKvvKLWK",
    "KLWKVKWWWWKvKLWK",
    "KLWKVKWWWWWKKLWK",
    "KLWKVKWWKKKKKLWK",
    "KLWKKKWKKKKKKLWK",
    "KLWLLKKLLLLLLLWK",
    "KLWWWWWWWWWWWWWK",
    "KKKKKKKKKKKKKKKK",
  ],
  layer: [
    "KKKKKKKKKKKKKKKK",
    "KVVVVVVVVVVVVVVK",
    "KVvvvvvvvvvvvvvK",
    "KVvKKKKKKKKKKVvK",
    "KVvKVKVVVVVVKVvK",
    "KVvKVKKvvvvvKVvK",
    "KVvKVKWKvvvvKVvK",
    "KVvKVKWWKvvvKVvK",
    "KVvKVKWWWKvvKVvK",
    "KVvKVKWWWWKvKVvK",
    "KVvKVKWWWWWKKVvK",
    "KVvKVKWWKKKKKVvK",
    "KVvKKKWKKKKKKVvK",
    "KVvVVKKVVVVVVVvK",
    "KVvvvvvvvvvvvvvK",
    "KKKKKKKKKKKKKKKK",
  ],
};

/**
 * Fill's reaches as a sheet split by a wall, the pointer in the left
 * half: Touching paints that half, Layer both. Simpler than the box, but
 * it draws no fill anyone makes.
 */
export const SPLIT_SHEET_REACH_PIXELS: Record<"touching" | "layer", Pixels> = {
  touching: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KvvvvvVKWWWWWK.",
    ".KvvvvvVKWWWWWK.",
    ".KvKvvvVKWWWWWK.",
    ".KvKKvvVKWWWWWK.",
    ".KvKWKvVKWWWWWK.",
    ".KvKWWKVKWWWWWK.",
    ".KvKWWWKKWWWWWK.",
    ".KvKWKKKKWWWWWK.",
    ".KvKKvvVKWWWWWK.",
    ".KvvvvvVKWWWWWK.",
    ".KvvvvvVKWWWWWK.",
    ".KVVVVVVKWWWWWK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  layer: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KvvvvvVKvvvvVK.",
    ".KvvvvvVKvvvvVK.",
    ".KvKvvvVKvvvvVK.",
    ".KvKKvvVKvvvvVK.",
    ".KvKWKvVKvvvvVK.",
    ".KvKWWKVKvvvvVK.",
    ".KvKWWWKKvvvvVK.",
    ".KvKWKKKKvvvvVK.",
    ".KvKKvvVKvvvvVK.",
    ".KvvvvvVKvvvvVK.",
    ".KvvvvvVKvvvvVK.",
    ".KVVVVVVKVVVVVK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
};

/**
 * Fill's reaches as a box on the sheet with a pointer clicked inside:
 * Touching paints the inside, Layer the sheet around it too. Shipped
 * beside the words for a while, then dropped: edge to edge, flat and
 * heavy in black, it never sat with the rest of the bar, and the words
 * said it plainer. The studies after it are in an artifact
 * (_Fill Reach Icons, Round Five_).
 */
export const BOX_REACH_PIXELS: Record<"touching" | "layer", Pixels> = {
  touching: [
    "KKKKKKKKKKKKKKKK",
    "KWWWWWWWWWWWWWWK",
    "KWWWWWWWWWWWWWWK",
    "KWWKKKKKKKKKKWWK",
    "KWWKvKvvvvvvKWWK",
    "KWWKvKKvvvvvKWWK",
    "KWWKvKWKvvvvKWWK",
    "KWWKvKWWKvvvKWWK",
    "KWWKvKWWWKvvKWWK",
    "KWWKvKWWWWKvKWWK",
    "KWWKvKWWWWWKKWWK",
    "KWWKvKWWKKKKKWWK",
    "KWWKKKWKKKKKKWWK",
    "KWWWWKKWWWWWWWWK",
    "KWWWWWWWWWWWWWWK",
    "KKKKKKKKKKKKKKKK",
  ],
  layer: [
    "KKKKKKKKKKKKKKKK",
    "KvvvvvvvvvvvvvvK",
    "KvvvvvvvvvvvvvvK",
    "KvvKKKKKKKKKKvvK",
    "KvvKvKvvvvvvKvvK",
    "KvvKvKKvvvvvKvvK",
    "KvvKvKWKvvvvKvvK",
    "KvvKvKWWKvvvKvvK",
    "KvvKvKWWWKvvKvvK",
    "KvvKvKWWWWKvKvvK",
    "KvvKvKWWWWWKKvvK",
    "KvvKvKWWKKKKKvvK",
    "KvvKKKWKKKKKKvvK",
    "KvvvvKKvvvvvvvvK",
    "KvvvvvvvvvvvvvvK",
    "KKKKKKKKKKKKKKKK",
  ],
};

/**
 * The two shape styles, as the shape itself: an empty box for Outline
 * and a full one for Fill. They sat beside the words on the options bar
 * until the bar needed the room; the words alone say it.
 */
export const SHAPE_STYLE_PIXELS: Record<"outline" | "fill", Pixels> = {
  outline: [
    "................",
    "................",
    "................",
    "..KKKKKKKKKKKK..",
    "..KWWWWWWWWWWK..",
    "..KW........WK..",
    "..KW........WK..",
    "..KW........WK..",
    "..KW........WK..",
    "..KW........WK..",
    "..KW........WK..",
    "..KWWWWWWWWWWK..",
    "..KKKKKKKKKKKK..",
    "................",
    "................",
    "................",
  ],
  fill: [
    "................",
    "................",
    "................",
    "..KKKKKKKKKKKK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KKKKKKKKKKKK..",
    "................",
    "................",
    "................",
  ],
};

/**
 * The attributes as Fg's cell split down the middle, the hash white on
 * the ink half and ink on the white half: Bg's cell beside Fg's, in black
 * and white. Shipped first, and dropped for the plain split, since the
 * hash changing colour at the split was too busy at 16px.
 */
export const HASHED_SPLIT_ATTR_PIXELS: Pixels = [
  "................",
  "..KKKKKKKKKKKK..",
  "..KKKKKKWWWWWK..",
  "..KKKKKKWWWWWK..",
  "..KKKKWKWKWWWK..",
  "..KKKKWKWKWWWK..",
  "..KKWWWWKKKKWK..",
  "..KKKKWKWKWWWK..",
  "..KKKKWKWKWWWK..",
  "..KKWWWWKKKKWK..",
  "..KKKKWKWKWWWK..",
  "..KKKKWKWKWWWK..",
  "..KKKKKKWWWWWK..",
  "..KKKKKKWWWWWK..",
  "..KKKKKKKKKKKK..",
  "................",
];

/**
 * Box and Ellipse as a ring of character cells, each a 2x3 block with a
 * hard black shadow: the shape as it lands on the plate, the ellipse with
 * its four corner cells left out. Shipped, and dropped for the solid
 * figures: a ring broken into pieces sat too close to the marching ants
 * on Select and Lasso.
 */
export const CELL_RING_SHAPE_PIXELS: Record<"box" | "ellipse", Pixels> = {
  box: [
    "bb.bb.bb.bb.bb..",
    "bBKbBKbBKbBKbBK.",
    "BBKBBKBBKBBKBBK.",
    ".KK.KK.KK.KK.KK.",
    "bb..........bb..",
    "bBK.........bBK.",
    "BBK.........BBK.",
    ".KK..........KK.",
    "bb..........bb..",
    "bBK.........bBK.",
    "BBK.........BBK.",
    ".KK..........KK.",
    "bb.bb.bb.bb.bb..",
    "bBKbBKbBKbBKbBK.",
    "BBKBBKBBKBBKBBK.",
    ".KK.KK.KK.KK.KK.",
  ],
  ellipse: [
    "...ee.ee.ee.....",
    "...eEKeEKeEK....",
    "...EEKEEKEEK....",
    "....KK.KK.KK....",
    "ee..........ee..",
    "eEK.........eEK.",
    "EEK.........EEK.",
    ".KK..........KK.",
    "ee..........ee..",
    "eEK.........eEK.",
    "EEK.........EEK.",
    ".KK..........KK.",
    "...ee.ee.ee.....",
    "...eEKeEKeEK....",
    "...EEKEEKEEK....",
    "....KK.KK.KK....",
  ],
};

/**
 * The reading glass the Character Lookup button wore, in the tools' pixel
 * art: a ring with a short handle, grey rimmed inside its keyline.
 *
 * Replaced by the hairline squiggle in `icons.tsx`. It was large for the
 * picker's search row, the only shaded drawing in the sidebar, and beside
 * a search field a glass says "run the search".
 */
export const LOOKUP_GLASS_PIXELS: Pixels = [
  "....KKKK........",
  "..KKGGGGKK......",
  ".KGGWWLLGGK.....",
  ".KGWWLLLLGK.....",
  "KGWWLLLLLLGK....",
  "KGWLLLLLLLGK....",
  "KGLLLLLLLLGK....",
  "KGLLLLLLLLGK....",
  ".KGLLLLLLGK.....",
  ".KGGLLLLGGK.....",
  "..KKGGGGKKDDK...",
  "....KKKK.KDKKK..",
  "..........KDKKK.",
  "...........KKKK.",
  "............KK..",
  "................",
];

/**
 * The runner-up to the lookup's squiggle: four corner marks round a
 * filled cell, a viewfinder on the character being identified.
 *
 * Not a grid. These are path data for the hairline `Icon` in `icons.tsx`,
 * on its 20x20 grid at the row size: the corners stroked, the cell filled
 * and unstroked.
 */
export const LOOKUP_VIEWFINDER_PATHS = {
  corners: "M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4",
  cell: "M7.6 7.6h4.8v4.8H7.6z",
} as const;

/**
 * The pixel cell parts that shipped before the line ones: a bare `#`, a
 * white cell with a blue `#`, a blue cell with the `#` knocked out, and a
 * cell split ink and paper. Their black keylines and the bare hash
 * vanished on the dark appearance's bar, and they were pixel art beside
 * the Fluent tool column.
 */
export const PIXEL_CHANNEL_PIXELS: Record<Channel, Pixels> = {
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
    "................",
    "..KKKKKKKKKKKK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWBWWBWWWK..",
    "..KWWWBWWBWWWK..",
    "..KWBBBBBBBBWK..",
    "..KWWWBWWBWWWK..",
    "..KWWWBWWBWWWK..",
    "..KWBBBBBBBBWK..",
    "..KWWWBWWBWWWK..",
    "..KWWWBWWBWWWK..",
    "..KWWWWWWWWWWK..",
    "..KWWWWWWWWWWK..",
    "..KKKKKKKKKKKK..",
    "................",
  ],
  bg: [
    "................",
    "..KKKKKKKKKKKK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbWbbWbbbK..",
    "..KbbbWbbWbbbK..",
    "..KbWWWWWWWWbK..",
    "..KbbbWbbWbbbK..",
    "..KbbbWbbWbbbK..",
    "..KbWWWWWWWWbK..",
    "..KbbbWbbWbbbK..",
    "..KbbbWbbWbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KKKKKKKKKKKK..",
    "................",
  ],
  attr: [
    "................",
    "..KKKKKKKKKKKK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKWWWWWK..",
    "..KKKKKKKKKKKK..",
    "................",
  ],
};

/**
 * The pixel paste modes that shipped before the line ones: stacked
 * sheets, white for the canvas and teal for the block, outlined in black.
 * Replaced for the same reasons as the cell parts above. The paste mode
 * segments now carry their words alone (see `LINE_PASTE_MODE_SHEETS`).
 */
export const PIXEL_PASTE_MODE_PIXELS: Record<PasteMode, Pixels> = {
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
 * The line paste modes, the last drawings the paste mode segments carried
 * before they went to words alone, as the shape styles had: a drawing
 * added little beside _Transparent_, _Over_ and _Under_.
 *
 * Two sheets in the Fluent line of `lineIcon` in `icons.tsx` (16x16, 1px
 * strokes on half pixels, rounded joins): the canvas behind and the block
 * in front. Over fills the block teal, hiding the canvas's corner; Under
 * fills the canvas sheet teal and the block with the field, so the block
 * shows only round it; Transparent dashes the block's outline in teal.
 * Not JSX, since this file is not a component file: each sheet is the
 * attributes of one `<rect>`, in order, with `ink` for `currentColor`,
 * `teal` for the hue they spent (#0e8fa3 in light, #3fc1d4 in dark, once
 * `--icon-teal`) and `field` for `var(--field)`.
 */
const BACK_SHEET = { x: 1.5, y: 1.5, width: 8, height: 8, rx: 1.5 } as const;
const FRONT_SHEET = { x: 5.5, y: 5.5, width: 9, height: 9, rx: 1.5 } as const;

export const LINE_PASTE_MODE_SHEETS: Record<
  PasteMode,
  ReadonlyArray<{
    rect: typeof BACK_SHEET | typeof FRONT_SHEET;
    fill?: "teal" | "field";
    stroke: "ink" | "teal";
    dash?: string;
  }>
> = {
  transparent: [
    { rect: BACK_SHEET, stroke: "ink" },
    { rect: FRONT_SHEET, stroke: "teal", dash: "2 1.6" },
  ],
  over: [
    { rect: BACK_SHEET, stroke: "ink" },
    { rect: FRONT_SHEET, fill: "teal", stroke: "ink" },
  ],
  under: [
    { rect: BACK_SHEET, fill: "teal", stroke: "ink" },
    { rect: FRONT_SHEET, fill: "field", stroke: "ink" },
  ],
};
