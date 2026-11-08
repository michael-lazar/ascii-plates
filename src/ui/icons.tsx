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
 * `ICONS.md` at the repo root has the rules, the palette, and what to hold
 * to when adding one. The short version: silhouette first, colour second,
 * and interior detail never carrying the weight on its own.
 */

import { clampToolSize, type NibShape, nibOffsets, nibRect } from "@/core/nib";
import type { ShapeStyle } from "@/core/shapes";
import type { ToolId } from "@/state/types";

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

/** The grid every tool icon is drawn on, and the size it renders at. */
const GRID = 16;
const TOOL_SIZE = 16;

/**
 * One pixel icon, as sixteen rows of sixteen palette keys.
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
  const runs = new Map<string, string>();
  pixels.forEach((row, y) => {
    let x = 0;
    while (x < GRID) {
      const key = row.charAt(x);
      let width = 1;
      while (x + width < GRID && row.charAt(x + width) === key) width++;
      const fill = PALETTE[key];
      if (fill) runs.set(fill, `${runs.get(fill) ?? ""}M${x} ${y}h${width}v1h-${width}z`);
      x += width;
    }
  });
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${GRID} ${GRID}`}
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
   * A bold letterform on a baseline, with a caret. Nothing else in the row
   * is a letter, so it never has to be compared with anything.
   */
  type: [
    "................",
    ".....KKKK.......",
    ".....KKKK...bbbb",
    "....KK..KK...bb.",
    "....KK..KK...bb.",
    "...KK....KK..bb.",
    "...KKKKKKKK..bb.",
    "...KKKKKKKK..bb.",
    "..KK......KK.bb.",
    "..KK......KK.bb.",
    ".KK........KKbb.",
    ".KK........KKbb.",
    "............bbbb",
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
   * A heavy blue frame, bevelled light to dark. The densest rectangle in
   * the row, where the marquee is the lightest.
   */
  box: [
    "................",
    "................",
    ".KKKKKKKKKKKKKK.",
    ".KbbbbbbbbbbbbK.",
    ".KbbbbbbbbbbbBK.",
    ".KbbKKKKKKKKbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbbK......KbBK.",
    ".KbBKKKKKKKKBBK.",
    ".KBBBBBBBBBBBBK.",
    ".KBBBBBBBBBBBBK.",
    ".KKKKKKKKKKKKKK.",
    "................",
  ],
  /**
   * The same weight as the box, in green, rounded. Box and ellipse are a
   * deliberate pair: same mass, different hue and curvature.
   */
  ellipse: [
    "................",
    ".....KKKKKK.....",
    "...KKeeeeeeKK...",
    "..KeeeeeeeeeeK..",
    ".KeeeeKKKKeeeeK.",
    ".KeeeKK..KKeeeK.",
    "KeeeK......KeeeK",
    "KeeK........KeeK",
    "KeeK........KEEK",
    "KeeK........KEEK",
    "KeeeK......KEEEK",
    ".KeeeKK..KKEEEK.",
    ".KEEEEKKKKEEEEK.",
    "..KEEEEEEEEEEK..",
    "...KKEEEEEEKK...",
    ".....KKKKKK.....",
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
   * this is bottom-heavy and seated, that is top-heavy and pointed.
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
   * Two printer-s corner marks, offset and overshooting. The only
   * asymmetric form in the row, and unmistakable under blur.
   */
  crop: [
    "................",
    "...KK...........",
    "...KK...........",
    "KKKKKKKKKKKK....",
    "KKKKKKKKKKKK....",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "...KK......KK...",
    "....KKKKKKKKKKKK",
    "....KKKKKKKKKKKK",
    "...........KK...",
    "...........KK...",
    "................",
  ],
  /**
   * A white glove. A hand is unlike every other shape here, and survives
   * being reduced to a single blob.
   */
  pan: [
    ".....KK.........",
    "....KWWK.KK.....",
    "....KWWKKWWK....",
    "..KKKWWKWWWKKK..",
    ".KWWKWWKWWWKWWK.",
    ".KWWKWWKWWWKWWK.",
    ".KWWKWWKWWWKWWK.",
    "KKWWWWWWWWWWWWK.",
    "KWWWWWWWWWWWWWK.",
    "KWWWWWWWWWWWWK..",
    ".KWWWWWWWWWWWK..",
    ".KWWWWWWWWWWK...",
    "..KWWWWWWWWK....",
    "..KWWWWWWWWK....",
    "...KLLLLLLK.....",
    "...KKKKKKKK.....",
  ],
};

export const TOOL_ICON: Record<ToolId, React.ReactElement> = Object.fromEntries(
  Object.entries(TOOL_PIXELS).map(([id, pixels]) => [id, pixelIcon(pixels)]),
) as Record<ToolId, React.ReactElement>;

/**
 * The two shape styles, as the shape itself.
 *
 * The only difference the tool makes is whether the inside is written, so
 * the only difference between the icons is whether the inside is there.
 * Drawn on the same grid as the tools because they sit beside one.
 */
export const SHAPE_STYLE_ICON: Record<ShapeStyle, React.ReactElement> = {
  outline: pixelIcon([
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
  ]),
  fill: pixelIcon([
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
  ]),
};

/**
 * The three nib shapes, as the mark the nib leaves.
 *
 * Twice as tall as they are wide, like the size marks beside them and for
 * the same reason: a nib is square in cells and a cell is about half as
 * wide as it is tall, so a nib's footprint on screen is an upright one.
 * Drawing them square would make the round one a circle, which is a
 * prettier icon and a lie about what the tool does.
 *
 * Eight across by fourteen down, not sixteen: a mark that filled the grid
 * would have no air around it and would read as a panel rather than as a
 * thing sitting on one.
 */
export const NIB_SHAPE_ICON: Record<NibShape, React.ReactElement> = {
  square: pixelIcon([
    "................",
    "....KKKKKKKK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KKKKKKKK....",
    "................",
  ]),
  round: pixelIcon([
    "................",
    ".......KK.......",
    "......KWWK......",
    ".....KWWWWK.....",
    ".....KWWWWK.....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    ".....KWWWWK.....",
    ".....KWWWWK.....",
    "......KWWK......",
    ".......KK.......",
    "................",
  ]),
  cross: pixelIcon([
    "................",
    "......KKKK......",
    "......KWWK......",
    "......KWWK......",
    "......KWWK......",
    "......KWWK......",
    "....KKWWWWKK....",
    "....KWWWWWWK....",
    "....KWWWWWWK....",
    "....KKWWWWKK....",
    "......KWWK......",
    "......KWWK......",
    "......KWWK......",
    "......KWWK......",
    "......KKKK......",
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

/** An open eye, lid and pupil. */
export const EYE_OPEN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M1.6 10q8.4-6.6 16.8 0-8.4 6.6-16.8 0Z" />
    <circle cx="10" cy="10" r="2.6" />
  </Icon>
);

/**
 * The same eye, struck through. A shut lid was the first drawing, but at
 * twelve pixels a curve with lashes on it is a smudge; a slash is not.
 */
export const EYE_SHUT_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M1.6 10q8.4-6.6 16.8 0-8.4 6.6-16.8 0Z" />
    <path d="M3.4 16.6 16.6 3.4" />
  </Icon>
);

/** A padlock, shackle down. */
export const LOCK_SHUT_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.6 9h12.8v8.4H3.6z" />
    <path d="M6.6 9V6.2a3.4 3.4 0 0 1 6.8 0V9" />
  </Icon>
);

/**
 * The same padlock, sprung. The shackle is lifted clear of the body as
 * well as opened, because at this size a missing leg alone is not a
 * difference the eye catches.
 */
export const LOCK_OPEN_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.6 9h12.8v8.4H3.6z" />
    <path d="M8.8 9V5a3.4 3.4 0 0 1 6.8 0v1.4" />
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

export const PLUS_ICON = (
  <Icon size={PANEL_SIZE}>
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

/* --- the nib's own mark -------------------------------------------------
 *
 * Not an icon of a nib but the nib itself, cell for cell, which is why it
 * is drawn from `nibOffsets` rather than written out as pixel art: the
 * mark cannot fall out of step with what the tool lays down, because it is
 * the same answer asked for twice.
 */

/**
 * How large each rung of the ladder is drawn, in pixels.
 *
 * The marks step rather than scale -- 1 and 8 drawn to one scale would be
 * a speck and a block taller than the strip -- so they are read in order,
 * with the count itself in the tooltip. Every box is twice as tall as it
 * is wide, because that is the shape a nib leaves: it is square in cells,
 * and a cell is about half as wide as it is tall.
 *
 * Eight by sixteen at the top of the ladder is a whole pixel per cell
 * across and two down, so the largest mark -- the one with the most to
 * say about its shape -- lands exactly on the pixel grid. The rungs below
 * it fall between pixels and are left to the renderer to soften, which at
 * four pixels across is the lesser of the two wrongs: snapping them would
 * drop whole columns of a five-cell nib rather than blur them.
 */
const NIB_MARK_BOX: Record<number, { width: number; height: number }> = {
  1: { width: 2, height: 4 },
  2: { width: 3, height: 6 },
  3: { width: 4, height: 8 },
  5: { width: 6, height: 12 },
  8: { width: 8, height: 16 },
};

/** A fallback for a rung with no box drawn for it, so one can be added. */
function nibMarkBox(size: number): { width: number; height: number } {
  return NIB_MARK_BOX[size] ?? { width: 4, height: 8 };
}

/**
 * One nib, drawn at its rung of the ladder.
 *
 * The view box is the nib in cells and the element is the rung in pixels,
 * with `preserveAspectRatio` off so the square block stretches into the
 * upright box. Runs of covered cells along a row become one rectangle
 * each, so a solid nib is one node rather than sixty-four.
 */
export function nibMark(size: number, shape: NibShape): React.ReactElement {
  const across = clampToolSize(size);
  const box = nibMarkBox(across);
  const rect = nibRect(across);
  const covered = new Set(nibOffsets(across, shape).map((point) => `${point.x},${point.y}`));
  const at = (column: number, row: number) => covered.has(`${rect.x + column},${rect.y + row}`);

  let d = "";
  for (let row = 0; row < across; row++) {
    let column = 0;
    while (column < across) {
      if (!at(column, row)) {
        column++;
        continue;
      }
      let run = 1;
      while (column + run < across && at(column + run, row)) run++;
      d += `M${column} ${row}h${run}v1h-${run}z`;
      column += run;
    }
  }

  return (
    <svg
      width={box.width}
      height={box.height}
      viewBox={`0 0 ${across} ${across}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}
