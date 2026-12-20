/**
 * Toolbar icons.
 *
 * Drawn rather than borrowed from a font: the glyphs that came closest were
 * all meant for something else, and half of them rendered differently from
 * one machine to the next.
 *
 * The tools are pixel art on a 16x16 grid, in the manner of the era the
 * rest of the chrome is from -- a hard black keyline, flat fills, two tones
 * per hue, light from the upper left. The set they replaced was a single
 * hairline weight in one colour, which meant every tool was told apart only
 * by its interior detail: the slowest cue the eye has, and the first one to
 * go at sixteen pixels. It is kept in `icons.legacy.tsx` as a spare.
 *
 * `docs/style/icons.md` has the rules, the palette, and what to hold
 * to when adding one. The short version: silhouette first, colour second,
 * and interior detail never carrying the weight on its own.
 */

import type { NibShape } from "@/core/nib";
import type { PasteMode } from "@/core/paint";
import type { AttrId, Channel, ToolId } from "@/state/types";
import type { DropKind } from "@/ui/files";

/* --- pixel icons ------------------------------------------------------- */

/**
 * The palette every pixel icon indexes into.
 *
 * Near the VGA sixteen, but softened -- pure #00ff00 and #ff00ff are
 * period-correct and genuinely unpleasant. Each hue carries a light tone
 * and a shadow tone, which is enough to model a form without a gradient.
 */
const PALETTE: Record<string, string> = {
  K: "#000000", // keyline
  D: "#4a4a4a", // dark grey
  G: "#8a8a8a", // mid grey
  L: "#d8d8d8", // light grey
  W: "#ffffff", // highlight
  R: "#b82828", // red, shadow
  r: "#e4584e", // red, light
  P: "#cc5f7e", // pink, worn
  p: "#f4a9bd", // pink, fresh
  N: "#9c6b32", // wood, shadow
  n: "#dfb878", // wood, light
  Y: "#f2cc1e", // yellow
  B: "#1d3a9e", // blue, shadow
  b: "#5b8ce8", // blue, light
  C: "#0e7f93", // teal, shadow
  c: "#58cfe0", // teal, light
  E: "#1a7a33", // green, shadow
  e: "#5ec264", // green, light
  V: "#5b2d91", // violet, shadow
  v: "#9a6fd4", // violet, light
};

/** The size a tool icon renders at, which is the grid it is drawn on. */
const TOOL_SIZE = 16;

/**
 * One pixel icon, as rows of palette keys: sixteen of sixteen for most,
 * thirty-two of thirty-two for the drop label's, which is drawn at that
 * size rather than scaled up to it.
 *
 * A "." is transparent. Keeping the source as characters rather than path
 * data means the artwork is readable and diffable in the file it ships in,
 * which for a program about pictures made of characters is the only
 * reasonable way round.
 */
type Pixels = readonly string[];

/**
 * Render a grid as one path per colour.
 *
 * Each run of a colour along a row becomes a rectangle in that colour's
 * path data, which puts an icon at three to six nodes rather than forty,
 * and gives every node a key that means something rather than a position.
 * `crispEdges` is what keeps it exact: the browser must not resample a
 * grid drawn to land on whole pixels.
 */
function pixelIcon(pixels: Pixels, size: number = TOOL_SIZE): React.ReactElement {
  const grid = pixels.length;
  const runs = new Map<string, string>();
  pixels.forEach((row, y) => {
    let x = 0;
    while (x < grid) {
      const key = row.charAt(x);
      let width = 1;
      while (x + width < grid && row.charAt(x + width) === key) width++;
      const fill = PALETTE[key];
      if (fill) runs.set(fill, `${runs.get(fill) ?? ""}M${x} ${y}h${width}v1h-${width}z`);
      x += width;
    }
  });
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid} ${grid}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {[...runs].map(([fill, d]) => (
        <path key={fill} d={d} fill={fill} />
      ))}
    </svg>
  );
}

/**
 * The thirteen tools.
 *
 * Each comment says what the icon is and, where it matters, what keeps it
 * apart from its nearest neighbour. If that second sentence cannot be
 * written, the icon is not finished.
 */
const TOOL_PIXELS: Record<ToolId, Pixels> = {
  /**
   * A bold capital on a baseline, symmetrical on the centre line. It had
   * a caret beside it once, which pulled the whole icon to one side; the
   * letter alone is enough. Nothing else in the row is a letter, so it
   * never has to be compared with anything.
   */
  type: [
    "................",
    "......KKKK......",
    "......KKKK......",
    ".....KKKKKK.....",
    ".....KK..KK.....",
    "....KKK..KKK....",
    "....KK....KK....",
    "...KKK....KKK...",
    "...KKKKKKKKKK...",
    "..KKKKKKKKKKKK..",
    "..KK........KK..",
    ".KKK........KKK.",
    ".KK..........KK.",
    "................",
    ".GGGGGGGGGGGGGG.",
    "................",
  ],
  /**
   * Wood, ferrule, and red on the tip. Points down-left. Kept apart from
   * the line by thickness and by temperature.
   */
  brush: [
    "...........KKK..",
    "..........KnNKK.",
    ".........KnNNK..",
    "........KnNNK...",
    ".......KnNNK....",
    "......KnNNK.....",
    ".....KnNNK......",
    "....KLLLK.......",
    "...KLWLLK.......",
    "...KWLLLK.......",
    "..KKLLLK........",
    "..KRRKK.........",
    ".KRRRK..........",
    ".KRRK...........",
    "KRRK............",
    "KKK.............",
  ],
  /**
   * Two handles and the run between them, at exactly one column per row.
   * Any other slope stutters: two rows land on the same column and the
   * join shows as a kink in the middle of a line meant to be straight.
   */
  line: [
    "............KKK.",
    "............KYK.",
    "............KKK.",
    "...........KK...",
    "..........KK....",
    ".........KK.....",
    "........KK......",
    ".......KK.......",
    "......KK........",
    ".....KK.........",
    "....KK..........",
    "...KK...........",
    ".KKK............",
    ".KYK............",
    ".KKK............",
    "................",
  ],
  /**
   * A solid rectangle: a keyline round one flat blue, with no second
   * tone, since at this size one pixel of it barely showed. It was a ring
   * of cells, which was the shape as it lands on the plate and also a
   * broken outline, as the marquee is.
   * Kept apart from the marquee on mass: a block of colour against dashes
   * on nothing. Against the Bg cell part, which is also a keylined blue
   * square: that one has a hash in it, and lives on the options bar.
   */
  box: [
    "................",
    "................",
    "..KKKKKKKKKKKK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KbbbbbbbbbbK..",
    "..KKKKKKKKKKKK..",
    "................",
    "................",
  ],
  /**
   * The same figure with its corners rounded off, in green. Box and
   * ellipse are a deliberate pair, told apart by the corners and the hue.
   * Kept apart from the lasso as the box is from the marquee, and by
   * having no tail.
   */
  ellipse: [
    "................",
    "................",
    ".....KKKKKK.....",
    "....KeeeeeeK....",
    "...KeeeeeeeeK...",
    "..KeeeeeeeeeeK..",
    "..KeeeeeeeeeeK..",
    "..KeeeeeeeeeeK..",
    "..KeeeeeeeeeeK..",
    "..KeeeeeeeeeeK..",
    "..KeeeeeeeeeeK..",
    "...KeeeeeeeeK...",
    "....KeeeeeeK....",
    ".....KKKKKK.....",
    "................",
    "................",
  ],
  /**
   * A paint can in profile, tipped, pouring off the bottom of the frame.
   * It was a bucket with a handle for a while; the handle hangs on the
   * same side the paint comes out, and at this size they cannot both be
   * had. Losing it freed the pixels the pour needed.
   */
  fill: [
    "................",
    ".......K........",
    "......KWK.......",
    ".....KLWWK......",
    "....KLLLWWK.....",
    "...KLLLLLWWK....",
    "..KGGLLLLLWWK...",
    "..KKGGLLLLLLvKK.",
    "....KGGGLLLKvK..",
    ".....KGGGLKVK...",
    "......KGGKVK....",
    ".......KKvvK....",
    "........KvvK....",
    ".........KvK....",
    ".........KvK....",
    ".........KKK....",
  ],
  /**
   * A block eraser in three-quarter view: three hard-edged faces, two pink
   * tones, crumbs, and the surface it is clearing. The only pink here.
   */
  erase: [
    "................",
    "................",
    ".........K......",
    ".......KKpKK....",
    "....KKKpppppKK..",
    "..KKppppppKKPK..",
    "..KKKpppKKPPPK..",
    "..KPPKKKPPPPPK..",
    "..KPPPKPPPPPPK..",
    "..KPPPKPPPPPKK..",
    "..KKPPKPPKKK....",
    "....KKKKK.......",
    "......K.........",
    "...GG......GG...",
    "........G.......",
    "KKKKKKKKKKKKKKKK",
  ],
  /**
   * Teal, upright, bilaterally symmetrical, with a narrow neck and a flat
   * base plate. Kept apart from the dropper by where the weight sits:
   * this is bottom-heavy and seated, that is top-heavy and pointed. Teal
   * is the paste modes' hue too, on purpose: the stamp is the tool that
   * lands blocks by them.
   */
  stamp: [
    "......KKKK......",
    "......KDDK......",
    "......KDDK......",
    "......KDDK......",
    "....KKKKKKKK....",
    "....KDDDDDDK....",
    "...KccccccccK...",
    "...KCCCCCCCCK...",
    "..KCCCCCCCCCCK..",
    "..KCCCCCCCCCCK..",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLLLLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
    "KKKKKKKKKKKKKKKK",
    "................",
  ],
  /**
   * Marching ants and nothing else. Maximum emptiness, hard right angles,
   * no colour at all.
   */
  select: [
    "................",
    "................",
    ".KKK..KKK..KKKK.",
    ".K............K.",
    ".K............K.",
    "................",
    ".K............K.",
    ".K............K.",
    ".K............K.",
    "................",
    ".K............K.",
    ".K............K.",
    "................",
    ".KKK..KKK..KKKK.",
    "................",
    "................",
  ],
  /**
   * The same ants, run freehand, with a solid rope tail. Shares a family
   * with the marquee on purpose -- they produce the same kind of thing --
   * and is separated from it by curvature and by the tail.
   */
  lasso: [
    "................",
    "....KKK..KKK....",
    "..KK........KK..",
    "..K..........K..",
    ".K............K.",
    "..............K.",
    ".K............K.",
    ".K............K.",
    "..K.........K...",
    "..K.........K...",
    "...KK.....KK....",
    ".....KKKKK......",
    ".....KnnK.......",
    "....KnnK........",
    "....KnK.........",
    "...KnK..........",
  ],
  /**
   * A pipette drawn on the centre line: bulb, collar, glass tapering to a
   * point, red in the barrel.
   */
  dropper: [
    "................",
    ".....KKKKKK.....",
    "....KGGGGGGK....",
    "...KGWGGGGGGK...",
    "...KGWGGGGGGK...",
    "...KGGGGGGGGK...",
    "....KGGGGGGK....",
    "...KKKKKKKKKK...",
    "...KKLWLLLLKK...",
    "...KKKKKKKKKK...",
    ".....KrrrrK.....",
    ".....KrrrrK.....",
    "......KRRK......",
    "......KRRK......",
    "......KRRK......",
    ".......KK.......",
  ],
  /**
   * A straight path with its control points on it.
   *
   * The points are the whole of what distinguishes a spline from a
   * zigzag: they say the line can be taken hold of. Drawn hollow, the
   * way they are drawn on the canvas, and the legs straight because a
   * guide is straight between its points.
   */
  spline: [
    "................",
    "................",
    "................",
    ".......KKKK.....",
    ".......KWWK.....",
    ".......KWWK.....",
    ".......KKKK.....",
    "......PP..PP....",
    ".....PP....PP...",
    "....PP......PP..",
    "...PP.......KKKK",
    ".KKKK.......KWWK",
    ".KWWK.......KWWK",
    ".KWWK.......KKKK",
    ".KKKK...........",
    "................",
  ],
  /**
   * A picture on a sheet: blue sky, yellow sun, a green hill on a darker
   * field. The same drawing as the switch at the foot of the column, in
   * colour, so the tool and the switch for what it moves read as one
   * thing. Kept apart from Crop, the other framed sheet, on what is on it:
   * Crop's sheet is empty and white, this one is a full picture.
   */
  reference: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KbbbbbbbbbbbbK.",
    ".KbbbbbbbbYYbbK.",
    ".KbbbbbbbbYYbbK.",
    ".KbbbbbbbbbbbbK.",
    ".KbbbbebbbbbbbK.",
    ".KbbbeeebbbbbbK.",
    ".KbbeeeeebbebbK.",
    ".KbeeeeeeeeeebK.",
    ".KEEEEEEEEEEEEK.",
    ".KEEEEEEEEEEEEK.",
    ".KEEEEEEEEEEEEK.",
    ".KEEEEEEEEEEEEK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * A sheet with a printer's trim marks standing off its four corners --
   * the marks a plate is cut down to. The sheet carries the mass and the
   * marks say where the knife goes. Kept apart from the marquee on mass:
   * a solid white sheet against dashes on nothing.
   */
  crop: [
    "...K........K...",
    "...K........K...",
    "................",
    "KK.KKKKKKKKKK.KK",
    "...KWWWWWWWWK...",
    "...KWWWWWWWLK...",
    "...KWWWWWWWLK...",
    "...KWWWWWWWLK...",
    "...KWWWWWWWLK...",
    "...KWWWWWWWLK...",
    "...KWWWWWWWLK...",
    "...KWLLLLLLLK...",
    "KK.KKKKKKKKKK.KK",
    "................",
    "...K........K...",
    "...K........K...",
  ],
  /**
   * The four-way move cross, at two-pixel shafts and full-width heads, lit
   * from the upper left. It says the view goes any way you drag it, which
   * the glove it replaced only said if you already knew the convention;
   * nothing else in the row is radially symmetrical.
   */
  pan: [
    ".......KK.......",
    "......KWWK......",
    ".....KWWWLK.....",
    "....KKKWLKKK....",
    "...K..KWLK..K...",
    "..KK..KWLK..KK..",
    ".KWKKKKWLKKKKWK.",
    "KWWWWWWWWWWWWWWK",
    "KWLLLLLWLLLLLLLK",
    ".KLKKKKWLKKKKLK.",
    "..KK..KWLK..KK..",
    "...K..KWLK..K...",
    "....KKKWLKKK....",
    ".....KWWLLK.....",
    "......KWLK......",
    ".......KK.......",
  ],
};

export const TOOL_ICON: Record<ToolId, React.ReactElement> = Object.fromEntries(
  Object.entries(TOOL_PIXELS).map(([id, pixels]) => [id, pixelIcon(pixels)]),
) as Record<ToolId, React.ReactElement>;

/**
 * The six attribute switches: bold, italic, underline, strikethrough, blink
 * and reverse.
 *
 * The first four are letterforms, because B, I, U and S are what every
 * editor has taught these buttons to look like, and a picture of "bold"
 * that is not a bold letter has to be learned. That puts four letters in a
 * column whose only letterform was Type's A, so they are kept apart by
 * grouping as much as by drawing: they sit in their own block between two
 * grooves, none of them is an A, and each casts the grey shadow down and
 * to the right that no tool does.
 *
 * Blink and reverse have no letter any editor has taught, so they are
 * drawn as what they do to a cell, in the same shadow: blink as two cells,
 * reverse as a block of ink the size of the letters beside it.
 *
 * Among themselves, resolved on silhouette: weight (B) against slant (I),
 * a bar under the letter (U) against a bar through it (S), and two cells
 * (blink) against one block with a letter cut from it (reverse).
 */
const ATTR_PIXELS: Record<AttrId, Pixels> = {
  /** A heavy B: 3px stem and bars, the lower bowl wider than the upper. */
  bold: [
    "................",
    "................",
    "...KKKKKKKK.....",
    "...KKKKKKKKK....",
    "...KKKGGGKKKG...",
    "...KKKG..KKKG...",
    "...KKKKKKKKGG...",
    "...KKKKKKKKKK...",
    "...KKKGGGGKKKG..",
    "...KKKG...KKKG..",
    "...KKKG...KKKG..",
    "...KKKKKKKKKKG..",
    "...KKKKKKKKKGG..",
    "....GGGGGGGGG...",
    "................",
    "................",
  ],
  /** A serifed I leaning one column every two rows. */
  italic: [
    "................",
    "................",
    ".......KKKKKK...",
    "........GKKGGG..",
    ".........KKG....",
    "........KKGG....",
    "........KKG.....",
    ".......KKGG.....",
    ".......KKG......",
    "......KKGG......",
    "......KKG.......",
    ".....KKGG.......",
    "...KKKKKK.......",
    "....GGGGGG......",
    "................",
    "................",
  ],
  /** A U standing on a rule that runs past it on both sides. */
  underline: [
    "................",
    "................",
    "....KK....KK....",
    "....KKG...KKG...",
    "....KKG...KKG...",
    "....KKG...KKG...",
    "....KKG...KKG...",
    "....KKG...KKG...",
    "....KKG...KKG...",
    "....KKK..KKKG...",
    ".....KKKKKKGG...",
    "......KKKKGG....",
    ".......GGGG.....",
    "..KKKKKKKKKKKK..",
    "...GGGGGGGGGGGG.",
    "................",
  ],
  /** An S with a bar through its spine, longer than the letter is wide. */
  strike: [
    "................",
    "................",
    ".....KKKKKK.....",
    "....KKKKKKKK....",
    "....KKGGGGKKG...",
    "....KKG....GG...",
    "....KKKKKKK.....",
    ".KKKKKKKKKKKKKK.",
    "..GGGGGGGGKKGGGG",
    "....KK....KKG...",
    "....KKKKKKKKG...",
    ".....KKKKKKGG...",
    "......GGGGGG....",
    "................",
    "................",
    "................",
  ],
  /**
   * A lit cell beside the same cell in dots: the two frames a blinking
   * plate exports as, side by side. The only switch of two masses.
   */
  blink: [
    "................",
    "................",
    "KKKKKK..K.K.K.K.",
    "KKKKKKG.........",
    "KKKKKKG.K.....K.",
    "KKKKKKG.........",
    "KKKKKKG.K.....K.",
    "KKKKKKG.........",
    "KKKKKKG.K.....K.",
    "KKKKKKG.........",
    "KKKKKKG.K.....K.",
    "KKKKKKG.........",
    "KKKKKKG.K.K.K.K.",
    ".GGGGGG.........",
    "................",
    "................",
  ],
  /**
   * A block of ink with an R cut out of it: what reverse does to a glyph.
   * The letters' own footprint, so it sits level with B, I, U and S.
   * Against blink's lit cell, resolved on the letter in it and on its
   * width: one square block against two narrow cells.
   */
  reverse: [
    "................",
    "................",
    "...KKKKKKKKKK...",
    "...KKKKKKKKKKG..",
    "...KKWWWWWKKKG..",
    "...KKWWKKWWKKG..",
    "...KKWWKKWWKKG..",
    "...KKWWWWWKKKG..",
    "...KKWWKWWKKKG..",
    "...KKWWKKWWKKG..",
    "...KKWWKKWWKKG..",
    "...KKKKKKKKKKG..",
    "...KKKKKKKKKKG..",
    "....GGGGGGGGGG..",
    "................",
    "................",
  ],
};

export const ATTR_ICON: Record<AttrId, React.ReactElement> = Object.fromEntries(
  Object.entries(ATTR_PIXELS).map(([id, pixels]) => [id, pixelIcon(pixels)]),
) as Record<AttrId, React.ReactElement>;

/**
 * The two things that can be drawn over the plate without being part of
 * it and have a switch beside the tools: the cell grid and the border
 * guide. Each is the sheet with that one thing on it -- the same framed
 * sheet twice, so they read as a family apart from the tools, told apart
 * by what is on the sheet.
 *
 * Grid versus Guides, resolved on mass: the grid is lines right across
 * the sheet, the guide is one dashed rectangle inside it. The reference
 * switch is the third of the family, and the one with a picture on it;
 * the preview switch is the fourth.
 *
 * The last three have no button for now (see WITH_BUTTONS in ToolBar.tsx)
 * and are drawn so one can be given without drawing anything.
 */
export type ViewToggle =
  | "grid"
  | "guides"
  | "reference"
  | "preview"
  | "rulerMarks"
  | "splines"
  | "mask";

const VIEW_PIXELS: Record<ViewToggle, Pixels> = {
  /** A sheet ruled into cells: two verticals and two horizontals. */
  grid: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KDDDDDDDDDDDDK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KDDDDDDDDDDDDK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KLLLDLLLLDLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /** A sheet with the border's place marked on it in dashes. */
  guides: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLKKLKKLKKLLK.",
    ".KLLKLLLLLLKLLK.",
    ".KLLKLLLLLLKLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLKLLLLLLKLLK.",
    ".KLLKLLLLLLKLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLKKLKKLKKLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * A sheet with a picture on it, in greys: sun, hill and field. The
   * Reference tool is the same drawing in colour.
   */
  reference: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLLLLLLLDDLLK.",
    ".KLLLLLLLLDDLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLLLDLLLLLLLK.",
    ".KLLLDDDLLLLLLK.",
    ".KLLDDDDDLLDLLK.",
    ".KLDDDDDDDDDDLK.",
    ".KDDDDDDDDDDDDK.",
    ".KDDDDDDDDDDDDK.",
    ".KDDDDDDDDDDDDK.",
    ".KDDDDDDDDDDDDK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * The sheet with an arrow down to a small copy of itself, for the
   * preview window: the plate, shrunk.
   *
   * Preview versus Reference, resolved on orientation: the only diagonal
   * in the family, where Reference is a mass across its foot. A window
   * in the corner of the sheet was the other candidate, and under a
   * squint it was a sheet with something dark low down, as Reference is.
   */
  preview: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLLLLLLLLLK.",
    ".KLDLLLLLLLLLLK.",
    ".KLLDLLDLLLLLLK.",
    ".KLLLDLDLLLLLLK.",
    ".KLLLLDDLLLLLLK.",
    ".KLLDDDDLLLLLLK.",
    ".KLLLLLLLLLLLLK.",
    ".KLLLLLLLKKKKLK.",
    ".KLLLLLLLKDDKLK.",
    ".KLLLLLLLKDDKLK.",
    ".KLLLLLLLKKKKLK.",
    ".KLLLLLLLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * The sheet crossed once each way, off centre, with the ruler's handle
   * on the end of each line where it leaves the ruler: a mark on each.
   * Off centre so it is not read as a target.
   */
  rulerMarks: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KLLLLKKKLLLLLK.",
    ".KLLLLLKLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KKLLLLDLLLLLLK.",
    ".KKDDDDDDDDDDDK.",
    ".KKLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KLLLLLDLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * The Spline tool's own drawing with its legs in grey, as the Reference
   * switch is its tool in greys: the same shape, so the two read as the
   * tool and its switch. Not on a sheet, unlike the rest of the family,
   * since a sheet changed its shape and that was what was recognised.
   */
  splines: [
    "................",
    "................",
    "................",
    ".......KKKK.....",
    ".......KWWK.....",
    ".......KWWK.....",
    ".......KKKK.....",
    "......DD..DD....",
    ".....DD....DD...",
    "....DD......DD..",
    "...DD.......KKKK",
    ".KKKK.......KWWK",
    ".KWWK.......KWWK",
    ".KWWK.......KKKK",
    ".KKKK...........",
    "................",
  ],
  /**
   * The sheet half blocked out down its left: the layer row's stencil,
   * drawn on the sheet. Told from Reference, the other sheet with a mass
   * on it, by direction: down one side rather than across the foot.
   */
  mask: [
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KDDDDDDLLLLLLK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
};

export const VIEW_ICON: Record<ViewToggle, React.ReactElement> = Object.fromEntries(
  Object.entries(VIEW_PIXELS).map(([id, pixels]) => [id, pixelIcon(pixels)]),
) as Record<ViewToggle, React.ReactElement>;

/**
 * An icon greyed, as the era greyed a toolbar bitmap: its dark pixels in
 * the disabled grey, the light ones dropped. The white pixel down and
 * right of each is the button's to add (`.tool-button:disabled svg`).
 *
 * The dark pixels rather than the whole outline: the view switches are
 * all a framed sheet, and the sheet's face greyed with its frame is one
 * grey square, whichever switch it was.
 */
function greyedPixels(pixels: Pixels): Pixels {
  return pixels.map((row) => row.replace(/[^KDG]/g, ".").replace(/[KD]/g, "G"));
}

/** The view switches greyed, for one with nothing to show. */
export const VIEW_ICON_GREYED: Record<ViewToggle, React.ReactElement> = Object.fromEntries(
  Object.entries(VIEW_PIXELS).map(([id, pixels]) => [id, pixelIcon(greyedPixels(pixels))]),
) as Record<ViewToggle, React.ReactElement>;

/**
 * The sheet with a ruler along its top and left, ticked as the real ones
 * are: short, with a longer one every other.
 *
 * Drawn as a third view toggle, in the same family as the two above, and
 * kept when the button went: the rulers are switched from the View menu
 * and Cmd+R now. Nothing draws it at the moment.
 */
export const RULERS_ICON: React.ReactElement = pixelIcon([
  "................",
  ".KKKKKKKKKKKKKK.",
  ".KWWWWWWKWWWKWK.",
  ".KWWWWKWKWKWKWK.",
  ".KWWKKKKKKKKKKK.",
  ".KWWKLLLLLLLLLK.",
  ".KWKKLLLLLLLLLK.",
  ".KWWKLLLLLLLLLK.",
  ".KKKKLLLLLLLLLK.",
  ".KWWKLLLLLLLLLK.",
  ".KWKKLLLLLLLLLK.",
  ".KWWKLLLLLLLLLK.",
  ".KKKKLLLLLLLLLK.",
  ".KWWKLLLLLLLLLK.",
  ".KKKKKKKKKKKKKK.",
  "................",
]);

/**
 * The four parts of a cell, for the options bar's Affects and Picks.
 *
 * One cell drawn three ways: the glyph alone for the character, the glyph
 * in colour on a white cell for the foreground, and a cell filled with
 * colour, the glyph knocked out of it, for the background. Three different
 * masses -- a bare glyph, an outlined box, a solid box -- so they are told
 * apart in greyscale and at a glance, not only by the blue. They are
 * drawn flat, with no shadow tone inside the box: each is one object, and
 * flat reads faster at 16px.
 *
 * The glyph is a `#` rather than a letter: Type and the attribute switches
 * have spent the letterform, and a hash is as much the stuff of ASCII art
 * as anything. Character against Type, resolved on the letter: a `#` is
 * not an `A`, and these sit on the options bar, never in the tool column.
 *
 * Picked from eight sets; the runners-up are in `icons.alternates.ts`.
 *
 * The attributes are the same cell in black and white, split down the
 * middle: its left half ink, its right half paper, the way reverse video
 * swaps the two. Against Fg and Bg, resolved on mass: a box half dark and
 * half light, which nothing else on the bar is. It carries no hash. A
 * hash flipping from white to black across the split was too busy at
 * 16px, even Fg's thin one (_Affects Attributes_, round two); the drawing
 * that went is kept in `icons.alternates.ts`.
 */
const CHANNEL_PIXELS: Record<Channel, Pixels> = {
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

export const CHANNEL_ICON: Record<Channel, React.ReactElement> = {
  char: pixelIcon(CHANNEL_PIXELS.char),
  fg: pixelIcon(CHANNEL_PIXELS.fg),
  bg: pixelIcon(CHANNEL_PIXELS.bg),
  attr: pixelIcon(CHANNEL_PIXELS.attr),
};

/**
 * The three paste modes as stacked sheets, the block in front large.
 *
 * The white sheet is what is already on the canvas and the teal one is
 * the block. Over is mostly teal, Under
 * mostly white, and Transparent hatches the block so the canvas shows
 * through. Unlike the Affects icons these keep the shadow tone along each
 * sheet's right and bottom edges, since it is what puts one sheet in
 * front of the other. The best of eight stacked-sheet drawings. A
 * blending mode is hard to draw, so these sit beside the mode's name
 * rather than in place of it: the drawing gives the button a face, the
 * word says what it does.
 */
export const PASTE_MODE_ICON: Record<PasteMode, React.ReactElement> = {
  transparent: pixelIcon([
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
  ]),
  over: pixelIcon([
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
  ]),
  under: pixelIcon([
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
  ]),
};

/* --- panel and row glyphs ----------------------------------------------
 *
 * These are still the hairline language: a single stroke on a 20x20 grid,
 * in `currentColor`, at twelve and fourteen pixels. They are binary pairs
 * for the most part -- an eye open or shut, a padlock sprung or not, a
 * chevron one way or the other -- where what matters is which of the two
 * is showing rather than telling one glyph from twelve others, which is
 * the problem the tools had. Drawing them on their own 12x12 pixel grid is
 * the obvious next step and has not been taken yet; downscaling the tools'
 * 16 grid to 12 is not it, because the alignment that makes pixel art
 * crisp does not survive a fractional scale.
 */

/** The weight the hairline glyphs are drawn at, at the toolbar's own size. */
const STROKE = 1.35;
const HAIRLINE_SIZE = 19;
const PANEL_SIZE = 14;
const ROW_SIZE = 12;

/**
 * One hairline glyph.
 *
 * Drawn on a 20x20 grid whatever size it renders at, with the stroke scaled
 * against that so the line comes out the same weight in a 12px panel button
 * as in a 19px one. A set drawn at one weight and shrunk would go spidery
 * in the small sizes.
 */
function Icon({
  children,
  size = ROW_SIZE,
}: {
  children: React.ReactNode;
  size?: number;
}): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={(STROKE * HAIRLINE_SIZE) / size}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** An open eye: a fuller almond than the first drawing, with the pupil. */
export const EYE_OPEN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M1.6 10c2.4-3.8 5.2-5.6 8.4-5.6s6 1.8 8.4 5.6c-2.4 3.8-5.2 5.6-8.4 5.6S4 13.8 1.6 10z" />
    <circle cx="10" cy="10" r="2.7" />
  </Icon>
);

/**
 * The eye shut: the lower lid, with three lashes hanging from it. The
 * same silhouette as the open eye with its top half gone, which is what
 * a closed eye looks like, and tellable from the open one at a glance
 * without a slash across it.
 */
export const EYE_SHUT_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M1.6 10c2.4 3.8 5.2 5.6 8.4 5.6s6-1.8 8.4-5.6" />
    <path d="M4.4 13.2 3 15.8M10 15.6V18.4M15.6 13.2 17 15.8" />
  </Icon>
);

/**
 * A padlock, shackle down: a loop centred over a box.
 *
 * Both locks share one body, set a little left of centre so that the
 * open one's shackle has room to swing out to the right of it.
 */
export const LOCK_SHUT_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M2.6 9.4h10.8v8H2.6z" />
    <path d="M5.2 9.4V6.4a2.8 2.8 0 0 1 5.6 0v3" />
  </Icon>
);

/**
 * The same padlock, undone: the shackle swung clear of the body, hinged
 * on its right edge and hanging free beyond it, the way a real one hangs.
 *
 * The first drawing lifted the shackle a little, which at twelve pixels
 * was a shut lock with a hairline gap. This one is a hook off a box
 * rather than a box with a gap: the two differ in silhouette, which is
 * the one thing that survives at this size.
 */
export const LOCK_OPEN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M2.6 9.4h10.8v8H2.6z" />
    <path d="M10.8 9.4V6.4a2.8 2.8 0 0 1 5.6 0v2" />
  </Icon>
);

/**
 * A drawing pin: the mark on the Background row, in the slot the padlock
 * takes on every other row. Not a button. It says the row is fixed --
 * always at the foot of the stack, never painted on -- which is a fact
 * about the row rather than a switch on it.
 */
export const PIN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M7 2.6h6l-1.2 5.6 3 3H5.2l3-3z" />
    <path d="M10 11.2v6.2" />
  </Icon>
);

/** A stencil with half of it blocked out. */
export const MASK_ON_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.4 4.4h13.2v11.2H3.4z" />
    <path d="M3.4 4.4h6.6v11.2H3.4z" fill="currentColor" />
  </Icon>
);

/** The same stencil, letting everything through. */
export const MASK_OFF_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.4 4.4h13.2v11.2H3.4z" strokeDasharray="2.6 2.2" />
  </Icon>
);

/**
 * An arrow come most of the way round a circle, with its head.
 *
 * Open rather than closed, because a closed ring reads as a zero at
 * twelve pixels; the gap is what says this is a turn and not a shape.
 */
export const REFRESH_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M16.4 10a6.4 6.4 0 1 1-1.9-4.5" />
    <path d="M16.6 2.6v3.8h-3.8" />
  </Icon>
);

/** Two arrows passing each other: exchange the two colours. */
export const SWAP_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.4 6.6h13M12.8 3 16.4 6.6 12.8 10.2" />
    <path d="M16.6 13.4h-13M7.2 9.8 3.6 13.4 7.2 17" />
  </Icon>
);

export const PLUS_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M10 3.4v13.2M3.4 10h13.2" />
  </Icon>
);

/** The same plus, small enough to sit in a swatch well. */
export const SWATCH_PLUS_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M10 3.4v13.2M3.4 10h13.2" />
  </Icon>
);

export const MINUS_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M3.4 10h13.2" />
  </Icon>
);

/** Two sheets, one behind the other. */
export const DUPLICATE_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M6.8 2.8h10.4v10.4H6.8z" />
    <path d="M13.2 17.2H2.8V6.8" />
  </Icon>
);

export const UP_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M10 17V3.6M4.6 9 10 3.6 15.4 9" />
  </Icon>
);

export const DOWN_ICON = (
  <Icon size={PANEL_SIZE}>
    <path d="M10 3v13.4M4.6 11l5.4 5.4L15.4 11" />
  </Icon>
);

/** A disclosure chevron: down when the panel is open, right when it is shut. */
export const OPEN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M4 7.4 10 13.4l6-6" />
  </Icon>
);

export const CLOSED_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M7.4 4 13.4 10l-6 6" />
  </Icon>
);

/**
 * The sidebar's switch: the fold chevron turned to the seam's axis,
 * pointing the way the seam will go. Right while the sidebar is
 * expanded, since collapsing it takes the seam to the window's edge, and
 * left while it is collapsed. A pixel drawing of the sidebar stood for
 * the switch while it was a latch on the options bar; the chevron says
 * which way the seam goes.
 */
export const SIDEBAR_COLLAPSE_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M7.4 4 13.4 10l-6 6" />
  </Icon>
);

export const SIDEBAR_EXPAND_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M12.6 4 6.6 10l6 6" />
  </Icon>
);

/** A menu hangs from here: the scrollbar's own triangle, pointing down. */
export const MENU_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M5 7.6h10L10 12.6z" fill="currentColor" />
  </Icon>
);

/**
 * The arrow from a colour to the one it becomes, in the Replace legend and
 * Replace Default Colors: seven pixels, in the caption's color.
 */
export const LEGEND_ARROW_ICON = (
  <svg
    width={7}
    height={7}
    viewBox="0 0 7 7"
    shapeRendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M0 3h4v1h-4zM4 0h1v7h-1zM5 1h1v5h-1zM6 2h1v3h-1z" fill="currentColor" />
  </svg>
);

export const CLOSE_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M4.4 4.4 15.6 15.6M15.6 4.4 4.4 15.6" />
  </Icon>
);

/**
 * Lift a panel out of the sidebar: a frame with its corner open and an
 * arrow leaving through it. Two offset sheets were the first drawing and
 * read as Duplicate, which is already in this set and means something
 * else entirely.
 */
export const FLOAT_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M16.6 11.2v5.4H3.4V3.4h5.4" />
    <path d="M10.4 9.6 16.6 3.4M11.4 3.4h5.2v5.2" />
  </Icon>
);

/** Put it back: the column at the right, and an arrow going into it. */
export const DOCK_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M13.4 3.4h3.2v13.2h-3.2z" />
    <path d="M3.4 10h7M7.2 6.6 10.6 10l-3.4 3.4" />
  </Icon>
);

/**
 * A mark drawn freehand, for the button that opens Character Lookup at the
 * end of the picker's search row: finding a character by drawing it.
 *
 * It was a reading glass in the tools' pixel art, which was large for the
 * row and the only shaded drawing in the sidebar; and a glass beside a
 * search field says "run the search", which this button does not do. This
 * is the mark the lookup's pad takes, in the hairline of the glyphs round
 * it, and the only freehand line among them. Picked from twenty drawings
 * over two rounds (_Lookup Icon Variations_); the runner-up, four corner
 * marks round a cell, is in `icons.alternates.ts` with the glass.
 */
export const LOOKUP_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M2.8 13.6c2-7 4.4-9 5.6-6.4s-.8 6.4 1.6 6.8 3.6-6.8 7.2-7.6" />
  </Icon>
);

/* --- the nib's mark ------------------------------------------------------
 *
 * Drawn, not measured. The marks used to be the nib's own cells, stretched
 * to a cell's proportion and stepped in size, which was faithful and hard
 * to read: the small ones fell between pixels and went soft, and the disc
 * and the wide block came out near enough the same size that which was
 * bigger was a guess. A mark only has to say how big the nib is next to
 * its neighbours and what shape it makes, so each is drawn for that: whole
 * pixels, square, and each one larger than the last. The cell counts are
 * in the tooltip.
 */

/** Every cell of a `width` by `height` grid that `covers` keeps, as rows. */
function markRows(
  width: number,
  height: number,
  covers: (x: number, y: number) => boolean,
): string[] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (covers(x, y) ? "#" : ".")).join(""),
  );
}

/** A block, `size` pixels a side. */
function markBlock(size: number): string[] {
  return markRows(size, size, () => true);
}

/** A plus, `size` pixels a side, with arms `arm` pixels thick. */
function markCross(size: number, arm: number): string[] {
  const lo = (size - arm) / 2;
  const inArm = (n: number) => n >= lo && n < lo + arm;
  return markRows(size, size, (x, y) => inArm(x) || inArm(y));
}

/** A disc, `size` pixels across, sampled at pixel centres. */
function markDisc(size: number): string[] {
  const r = size / 2;
  return markRows(size, size, (x, y) => (x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 <= r * r + 0.5);
}

/**
 * The marks, one per shape, in whole pixels. The block is drawn smaller
 * than the cross and the disc, which have less ink for their size, so the
 * three read as one weight.
 */
const NIB_MARKS: Record<NibShape, readonly string[]> = {
  square: markBlock(9),
  cross: markCross(11, 3),
  circle: markDisc(11),
};

/** The mark for a nib shape. */
export function nibMark(shape: NibShape): React.ReactElement {
  return inkMark(NIB_MARKS[shape]);
}

/**
 * A mark drawn as rows, "#" for ink and "." for none, in whole pixels.
 *
 * Runs of pixels along a row become one rectangle each, in the button's
 * text colour, so a disabled button greys its mark with its label.
 */
function inkMark(rows: readonly string[]): React.ReactElement {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;

  let d = "";
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/#+/g))
      d += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
  });

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}

/* --- Fit to Window ---------------------------------------------------------
 *
 * Eleven pixels square, in whole pixels, with a two-pixel line: the weight
 * of the bevel's black edge, as the step buttons' marks are. Eleven
 * centres on a whole pixel in the nineteen-pixel button, where a twelve
 * starts half a pixel off the grid. Picked from eight drawings
 * (_Fit to Window Icon_, https://claude.ai/artifact/2DSrPGMgcLDu6xFKtAVvSd).
 * The rest of the title bar's marks were redrawn to match and put back:
 * the float arrow came out too heavy, and the cross, stepping a pixel a
 * row, did not meet in the middle.
 */

/** Four corners, the frame the picture is fitted into. */
export const FIT_ICON = inkMark([
  "####...####",
  "####...####",
  "##.......##",
  "##.......##",
  "...........",
  "...........",
  "...........",
  "##.......##",
  "##.......##",
  "####...####",
  "####...####",
]);

/**
 * Minus and plus for a number field's step buttons: eight pixels, a
 * two-pixel stroke, in the button's text colour so they grey with it.
 * The weight of the bevel's black edge; a one-pixel stroke was the weight
 * of its inner lines, and went into the button. Solid arrows were tried
 * too, and read as move rather than less and more. The box is a pixel
 * taller than the mark, blank at the foot, so the mark centres on a whole
 * pixel in the button's odd-height face.
 */
function stepMark(d: string): React.ReactElement {
  return (
    <svg
      width={8}
      height={9}
      viewBox="0 0 8 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}

export const STEP_DOWN_ICON = stepMark("M0 3h8v2h-8z");
export const STEP_UP_ICON = stepMark("M0 3h8v2h-8zM3 0h2v3h-2zM3 5h2v3h-2z");

/**
 * The label over a file held above the window, on a 32 grid of their own:
 * the label is twice a tool button's size, and the icon guide draws each
 * size by hand rather than scaling one up. The same palette, keyline and
 * light from the upper left as the tools.
 *
 * All three are the same dog-eared page, so they read as one family: what
 * the file is, said by what is on it. Lines of text for a document; a
 * picture for an image, the Reference tool's sky, sun and hill; and for a
 * kind the app does not open, the page of text with a red stop on its
 * corner, the way the era marked a file it could not use. Kept apart on
 * what fills the page, and the refusal on the only red.
 */
export const DROP_ICON: Record<DropKind, React.ReactElement> = {
  document: pixelIcon(
    [
      "................................",
      "................................",
      ".....KKKKKKKKKKKKKKK............",
      ".....KWWWWWWWWWWWWWKK...........",
      ".....KWWWWWWWWWWWWWKLK..........",
      ".....KWWWWWWWWWWWWWKLLK.........",
      ".....KWWWWWWWWWWWWWKLLLK........",
      ".....KWWWWWWWWWWWWWKLLLLK.......",
      ".....KWWWWWWWWWWWWWKLLLLLK......",
      ".....KWWWWWWWWWWWWWKKKKKKKK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGGGGWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGGGGGWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGGGWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KLLLLLLLLLLLLLLLLLLLLK.....",
      ".....KKKKKKKKKKKKKKKKKKKKKK.....",
      "................................",
      "................................",
    ],
    32,
  ),
  image: pixelIcon(
    [
      "................................",
      "................................",
      ".....KKKKKKKKKKKKKKK............",
      ".....KWWWWWWWWWWWWWKK...........",
      ".....KWWWWWWWWWWWWWKLK..........",
      ".....KWWWWWWWWWWWWWKLLK.........",
      ".....KWWWWWWWWWWWWWKLLLK........",
      ".....KWWWWWWWWWWWWWKLLLLK.......",
      ".....KWWWWWWWWWWWWWKLLLLLK......",
      ".....KWWWWWWWWWWWWWKKKKKKKK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWKKKKKKKKKKKKKKKKWLK.....",
      ".....KWWKbbbbbbbbbbbbbbKWLK.....",
      ".....KWWKbbbbbbbbbYbbbbKWLK.....",
      ".....KWWKbbbbbbbbYYYYbbKWLK.....",
      ".....KWWKbbbbbbbYYYYYbbKWLK.....",
      ".....KWWKbbbbbbbbYYYYbbKWLK.....",
      ".....KWWKbbbbbbbbYYYbbbKWLK.....",
      ".....KWWKbbbeebbbbbbbbbKWLK.....",
      ".....KWWKbbeeeebbbebbbbKWLK.....",
      ".....KWWKbeeeeebbeeebbbKWLK.....",
      ".....KWWKeeeeeeebeeeeebKWLK.....",
      ".....KWWKEEEEEEEEEEEEEEKWLK.....",
      ".....KWWKEEEEEEEEEEEEEEKWLK.....",
      ".....KWWKEEEEEEEEEEEEEEKWLK.....",
      ".....KWWKEEEEEEEEEEEEEEKWLK.....",
      ".....KWWKKKKKKKKKKKKKKKKWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KLLLLLLLLLLLLLLLLLLLLK.....",
      ".....KKKKKKKKKKKKKKKKKKKKKK.....",
      "................................",
      "................................",
    ],
    32,
  ),
  refuse: pixelIcon(
    [
      "................................",
      "................................",
      ".....KKKKKKKKKKKKKKK............",
      ".....KWWWWWWWWWWWWWKK...........",
      ".....KWWWWWWWWWWWWWKLK..........",
      ".....KWWWWWWWWWWWWWKLLK.........",
      ".....KWWWWWWWWWWWWWKLLLK........",
      ".....KWWWWWWWWWWWWWKLLLLK.......",
      ".....KWWWWWWWWWWWWWKLLLLLK......",
      ".....KWWWWWWWWWWWWWKKKKKKKK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGGGGWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWWWWWWWWWWWWWWWWWWLK.....",
      ".....KWWGGGGGGGGGGGGWWWWWLK.....",
      ".....KWWWWWWWWWWWWWKKKKKKKK.....",
      ".....KWWWWWWWWWWWWKKrrrrrRKK....",
      ".....KWWGGGGGGGGGKKrrrrrrrRKK...",
      ".....KWWWWWWWWWWKKrWWrrrrWWRKK..",
      ".....KWWWWWWWWWWKrrWWWrrWWWRRK..",
      ".....KWWGGGGGGGGKrrrWWWWWWrrRK..",
      ".....KWWWWWWWWWWKrrrrWWWWrrrRK..",
      ".....KWWWWWWWWWWKrrrrWWWWrrrRK..",
      ".....KWWGGGGGGGGKrrrWWWWWWrRRK..",
      ".....KWWWWWWWWWWKRrWWWrrWWWRRK..",
      ".....KWWWWWWWWWWKKRWWrrrrWWRKK..",
      ".....KWWWWWWWWWWWKKRRrrrRRRKK...",
      ".....KLLLLLLLLLLLLKKRRRRRRKK....",
      ".....KKKKKKKKKKKKKKKKKKKKKK.....",
      "................................",
      "................................",
    ],
    32,
  ),
};
