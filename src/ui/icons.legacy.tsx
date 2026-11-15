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
 * without going through the history, and so the two can be compared.
 */

import type { ShapeStyle } from "@/core/shapes";
import type { ToolId } from "@/state/types";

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
