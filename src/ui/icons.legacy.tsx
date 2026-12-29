/**
 * The hairline icon set, kept as a spare.
 *
 * This is what the toolbar wore before the pixel set in `icons.tsx`: one
 * stroke weight on a 20x20 grid, open shapes, square caps, no fills, every
 * icon in `currentColor` so a pressed tool inherited its colour from the
 * button. It reads as a set and sits quietly, which was the point.
 *
 * What it does not do is tell thirteen tools apart at a glance. The only
 * cue separating them is interior detail, which needs a fixation to
 * resolve and is the first thing to go at small sizes -- so the row went
 * uniform exactly when it was being used. `docs/style/icons.md` has the argument in
 * full.
 *
 * Nothing imports this. It is here so the old drawings are recoverable
 * without going through the history, and so the two can be compared. The
 * pixel set that followed it is at the end of the file.
 */

import type { ShapeStyle } from "@/core/shapes";
import type { AttrId, ToolId } from "@/state/types";
import type { ViewToggle } from "@/ui/icons";

/** The weight the whole set is drawn at, at the toolbar's own size. */
const STROKE = 1.35;
const TOOL_SIZE = 19;

/**
 * One icon.
 *
 * Every icon is drawn on the same 20x20 grid whatever size it renders at,
 * and the stroke is scaled against that so the line comes out the same
 * weight in a 12px panel button as in a 19px tool button. A set drawn at
 * one weight and shrunk would go spidery in the small sizes.
 */
function Icon({
  children,
  size = TOOL_SIZE,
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
      strokeWidth={(STROKE * TOOL_SIZE) / size}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** An I-beam, the shape a text cursor has had since terminals. */
const TypeIcon = (
  <Icon>
    <path d="M6 3.5H14M10 3.5V16.5M6 16.5H14" />
  </Icon>
);

/** A pencil, collar and all, pointing at where the stroke lands. */
const BrushIcon = (
  <Icon>
    <path d="M14.2 2.8 17.2 5.8 6.4 16.6 2.6 17.4 3.4 13.6Z" />
    <path d="M12.2 4.8 15.2 7.8" />
  </Icon>
);

/** Two endpoints and the run between them. */
const LineIcon = (
  <Icon>
    <path d="M5.6 14.4 14.4 5.6" />
    <circle cx="4.3" cy="15.7" r="2" />
    <circle cx="15.7" cy="4.3" r="2" />
  </Icon>
);

/** A plain rectangle: the box tool's own outline, at rest. */
const BoxIcon = (
  <Icon>
    <path d="M3.2 5.2h13.6v9.6H3.2z" />
  </Icon>
);

/** The same drag, rounded off. Wider than tall, so it is not the lasso. */
const EllipseIcon = (
  <Icon>
    <ellipse cx="10" cy="10" rx="7.1" ry="5" />
  </Icon>
);

/** A rubber stamp, resting on the line it prints onto. */
const StampIcon = (
  <Icon>
    <path d="M5.4 14.6h9.2v-1.3c0-1.3-2.1-1.6-2.1-2.9l.4-4a2.9 2.9 0 0 0-5.8 0l.4 4c0 1.3-2.1 1.6-2.1 2.9Z" />
    <path d="M3.6 17.2h12.8" />
  </Icon>
);

/** A region filling to a level, which is what a flood fill looks like. */
const FillIcon = (
  <Icon>
    <path d="M3.3 3.3h13.4v13.4H3.3z" />
    <path d="M3.3 11.1q3.35-2.4 6.7 0t6.7 0" />
  </Icon>
);

/** A block eraser resting on the surface it clears. */
const EraseIcon = (
  <Icon>
    <path d="M4.4 9.4 9.4 4.4l6.2 6.2-5 5H6.6L4.4 13.4Z" />
    <path d="M2 18.2h16" />
  </Icon>
);

/** A marquee. Dashed, like the selection it produces. */
const SelectIcon = (
  <Icon>
    <path d="M3.6 4.6h12.8v10.8H3.6z" strokeDasharray="3 2.4" />
  </Icon>
);

/** The freehand counterpart to the marquee: a closed loop with its tail. */
const LassoIcon = (
  <Icon>
    <path d="M10 3.2c4 0 6.6 2.7 6.6 5.8 0 3.3-3 5.8-6.6 5.8S3.4 12.3 3.4 9c0-3.1 2.6-5.8 6.6-5.8Z" />
    <path d="M7.6 14.2 6.4 18" />
  </Icon>
);

/** A pipette: squeeze bulb, shoulder, tube drawn down to a point. */
const DropperIcon = (
  <Icon>
    <path d="M7.2 5.1a2.8 2.8 0 0 1 5.6 0v2.5H7.2z" />
    <path d="M6.2 7.6h7.6" />
    <path d="M8.9 8.8h2.2v5.9L10 17.8l-1.1-3.1z" />
  </Icon>
);

/** Printer's crop marks, which is what the tool does to the canvas. */
const CropIcon = (
  <Icon>
    <path d="M6 2.2V14h11.8" />
    <path d="M2.2 6H14v11.8" />
  </Icon>
);

/** Four ways out of the centre: the view moves, not the art. */
const PanIcon = (
  <Icon>
    <path d="M10 2.6v14.8M2.6 10h14.8" />
    <path d="M7.4 5.2 10 2.6l2.6 2.6M7.4 14.8 10 17.4l2.6-2.6M5.2 7.4 2.6 10l2.6 2.6M14.8 7.4 17.4 10l-2.6 2.6" />
  </Icon>
);

/** A curve with a control point on it, in the old line style. */
const SplineIcon = (
  <Icon>
    <path d="M2.6 15.4C5 15.4 6 4.6 10 4.6s5 10.8 7.4 10.8" />
    <path d="M8.4 3h3.2v3.2H8.4z" />
  </Icon>
);

/** A framed picture, a hill and a sun, in the old line style. */
const ReferenceIcon = (
  <Icon>
    <path d="M2.6 3.6h14.8v12.8H2.6z" />
    <path d="M2.6 13.4 7.4 8.6l3.8 3.8 2.2-2.2 4 4" />
    <path d="M13.4 5.6h1.6v1.6h-1.6z" />
  </Icon>
);

export const LEGACY_TOOL_ICON: Record<ToolId, React.ReactElement> = {
  stamp: StampIcon,
  type: TypeIcon,
  brush: BrushIcon,
  line: LineIcon,
  box: BoxIcon,
  ellipse: EllipseIcon,
  fill: FillIcon,
  erase: EraseIcon,
  select: SelectIcon,
  lasso: LassoIcon,
  dropper: DropperIcon,
  spline: SplineIcon,
  reference: ReferenceIcon,
  crop: CropIcon,
  pan: PanIcon,
};

/**
 * The two shape styles, as the shape itself.
 *
 * The only difference the tool makes is whether the inside is written, so
 * the only difference between the icons is whether the inside is there.
 */
export const LEGACY_SHAPE_STYLE_ICON: Record<ShapeStyle, React.ReactElement> = {
  outline: (
    <Icon>
      <path d="M3.8 6h12.4v8H3.8z" />
    </Icon>
  ),
  fill: (
    <Icon>
      <path d="M3.8 6h12.4v8H3.8z" fill="currentColor" />
    </Icon>
  ),
};

/* --- the pixel tool column ------------------------------------------------ */

/*
 * The pixel set the tool column wore after the hairlines and before the
 * Fluent icons in `icons.tsx`: sixteen of sixteen, in the palette of
 * `icons.tsx`, drawn there by `pixelIcon`. Kept as data only, as rows of
 * palette keys ("." transparent).
 */

type Pixels = readonly string[];

/**
 * The thirteen tools.
 *
 * Each comment says what the icon is and, where it matters, what keeps it
 * apart from its nearest neighbour. If that second sentence cannot be
 * written, the icon is not finished.
 */
export const PIXEL_TOOL_PIXELS: Record<ToolId, Pixels> = {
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
export const PIXEL_ATTR_PIXELS: Record<AttrId, Pixels> = {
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
 * The last three never had a button.
 */
export const PIXEL_VIEW_PIXELS: Record<ViewToggle, Pixels> = {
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
