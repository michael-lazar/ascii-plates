/**
 * Toolbar icons.
 *
 * Drawn rather than borrowed from a font: the glyphs that came closest were
 * all meant for something else, and half of them rendered differently from
 * one machine to the next.
 *
 * One language throughout -- a single hairline stroke on a 20x20 grid, open
 * shapes, square caps, no fills -- so the row reads as a set and sits
 * quietly next to the artwork rather than competing with it. Every icon
 * strokes in `currentColor`, so a pressed tool inherits its colour from the
 * button without a second rule here.
 */

import type { ShapeStyle } from "@/core/shapes";
import type { ToolId } from "@/state/types";

/** The weight the whole set is drawn at, at the toolbar's own size. */
const STROKE = 1.35;

/** The toolbar's icons; the panels use smaller ones in the same language. */
const TOOL_SIZE = 19;
const PANEL_SIZE = 14;
const ROW_SIZE = 12;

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

export const TOOL_ICON: Record<ToolId, React.ReactElement> = {
  type: TypeIcon,
  brush: BrushIcon,
  line: LineIcon,
  box: BoxIcon,
  ellipse: EllipseIcon,
  fill: FillIcon,
  erase: EraseIcon,
  stamp: StampIcon,
  select: SelectIcon,
  lasso: LassoIcon,
  dropper: DropperIcon,
  crop: CropIcon,
  pan: PanIcon,
};

/**
 * The two shape styles, as the shape itself.
 *
 * The only difference the tool makes is whether the inside is written, so
 * the only difference between the icons is whether the inside is there.
 */
/* --- panel and row icons ------------------------------------------------
 *
 * The same hairline language at the sizes the panels use. Drawn rather
 * than typed for the same reason the tools are: the obvious characters --
 * a filled circle for visible, a padlock, a pair of arrows -- are all
 * glyphs that land differently from one machine's fonts to the next.
 */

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
 * The marquee again, at the size the status bar reads at.
 *
 * It stands in for the word "sel", which was an abbreviation nobody asked
 * for next to a tool whose own button is this same dashed rectangle.
 */
export const SELECTION_ICON = (
  <Icon size={ROW_SIZE}>
    <path d="M3.6 4.6h12.8v10.8H3.6z" strokeDasharray="3 2.4" />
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

export const SHAPE_STYLE_ICON: Record<ShapeStyle, React.ReactElement> = {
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
