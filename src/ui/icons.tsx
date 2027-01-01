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
function pixelIcon(
  pixels: Pixels,
  size: number = TOOL_SIZE,
  palette: Record<string, string> = PALETTE,
): React.ReactElement {
  const grid = pixels.length;
  const runs = new Map<string, string>();
  pixels.forEach((row, y) => {
    let x = 0;
    while (x < grid) {
      const key = row.charAt(x);
      let width = 1;
      while (x + width < grid && row.charAt(x + width) === key) width++;
      const fill = palette[key];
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

/* --- the tool column: Fluent ------------------------------------------- */

/** The size Fluent draws its icons at, shown unscaled. */
const FLUENT_SIZE = 20;

/**
 * One icon in the tool column, on Fluent's 20px grid, in `currentColor`
 * (`.fluent-icon` sets the ink for each appearance). Fluent's shapes are
 * drawn for that size and anti-aliased, so unlike the pixel icons they are
 * not drawn with `crispEdges`.
 */
function fluentIcon(body: React.ReactNode): React.ReactElement {
  return (
    <svg
      className="fluent-icon"
      width={FLUENT_SIZE}
      height={FLUENT_SIZE}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
}

/**
 * The tools, the attribute switches and the view switches are Fluent UI
 * System Icons (MIT, credited in About), picked one by one, Regular or
 * Filled each (https://claude.ai/artifact/2ToEFnJFoyodbEdXeUZJ3z, kept for
 * revisiting the weights). They replaced pixel art on a 16px grid, which
 * is kept in `icons.legacy.tsx`. Fluent has no blink and no reverse, so
 * those two are drawn here in its manner. The Spline tool has no button
 * for now, so no icon.
 */
export const TOOL_ICON: Partial<Record<ToolId, React.ReactElement>> = {
  /** Fluent text_t, Filled. */
  type: fluentIcon(
    <path d="M4 3.75c0-.41.34-.75.75-.75h10c.41 0 .75.34.75.75v1.5a.75.75 0 0 1-1.5 0V4.5h-3.5v11h1.25a.75.75 0 0 1 0 1.5h-4a.75.75 0 0 1 0-1.5H9v-11H5.5v.75a.75.75 0 0 1-1.5 0z" />,
  ),
  /** Fluent paint_brush, Regular. */
  brush: fluentIcon(
    <path d="M5.5 2a.5.5 0 0 0-.5.5V11c0 1.1.9 2 2 2h1v3a2 2 0 1 0 4 0v-3h1a2 2 0 0 0 2-2V2.5a.5.5 0 0 0-.5-.5zm.5 8h8v1a1 1 0 0 1-1 1h-1.5a.5.5 0 0 0-.5.5V16a1 1 0 1 1-2 0v-3.5a.5.5 0 0 0-.5-.5H7a1 1 0 0 1-1-1zm8-1H6V3h4v1.5a.5.5 0 0 0 1 0V3h1v2.5a.5.5 0 0 0 1 0V3h1z" />,
  ),
  /** Fluent eraser, Regular. */
  erase: fluentIcon(
    <path d="M11.2 2.44a1.5 1.5 0 0 1 2.12 0l4.24 4.24a1.5 1.5 0 0 1 0 2.12L9.36 17h5.14a.5.5 0 1 1 0 1H7.82a1.5 1.5 0 0 1-1.14-.44l-4.24-4.24a1.5 1.5 0 0 1 0-2.12zm1.41.7a.5.5 0 0 0-.7 0L5.53 9.52l4.95 4.95 6.36-6.36a.5.5 0 0 0 0-.71zM9.78 15.18l-4.95-4.95-1.69 1.69a.5.5 0 0 0 0 .7l4.25 4.25c.2.2.5.2.7 0z" />,
  ),
  /** Fluent paint_bucket, Filled. */
  fill: fluentIcon(
    <path d="M9 2.5a.5.5 0 0 0-1 0V4q-.31.1-.56.35L2.35 9.44a1.5 1.5 0 0 0 0 2.12L6.7 15.9a1.5 1.5 0 0 0 2.12 0l5.09-5.09a1.5 1.5 0 0 0 0-2.12L9.56 4.35A2 2 0 0 0 9 4zm4.27 7.5H3.2L8 5.2v1.3a.5.5 0 0 0 1 0V5.2l4.19 4.2a.5.5 0 0 1 .08.6m2.75 1.4a.6.6 0 0 0-1.04 0l-1.65 2.82a2.51 2.51 0 1 0 4.34 0z" />,
  ),
  /** Fluent classification, Filled. */
  stamp: fluentIcon(
    <path d="M13.73 2.73c-.23.23-.51.6-.79 1.01a35 35 0 0 0-1.7 2.72L9.65 4.88a3 3 0 0 0-4.24 0L3.5 6.79a1 1 0 0 0 0 1.41l.33.34-1.4 1.4a1.5 1.5 0 0 0 0 2.11l5.52 5.51a1.5 1.5 0 0 0 2.12 0l1.4-1.4.32.34a1 1 0 0 0 1.42 0l1.9-1.91a3 3 0 0 0 0-4.25l-1.57-1.58a59 59 0 0 0 2.72-1.7c.4-.28.78-.56 1-.8a2.5 2.5 0 0 0-3.53-3.53m-2.98 12.73-1.39 1.4a.5.5 0 0 1-.7 0l-5.51-5.51a.5.5 0 0 1 0-.71l1.4-1.4zm2.06-7.43-.84-.84.04-.07a59 59 0 0 1 1.75-2.8q.43-.63.68-.88a1.5 1.5 0 1 1 2.12 2.12q-.26.25-.87.68a33 33 0 0 1-2.44 1.54l-.37.2z" />,
  ),
  /** Fluent line, Filled. */
  line: fluentIcon(
    <path d="M17.78 2.22c.3.3.3.77 0 1.06l-14.5 14.5a.75.75 0 0 1-1.06-1.06l14.5-14.5c.3-.3.77-.3 1.06 0" />,
  ),
  /** Fluent square, Regular. */
  box: fluentIcon(
    <path d="M3 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v8c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />,
  ),
  /** Fluent circle, Regular. */
  ellipse: fluentIcon(
    <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m-8 7a8 8 0 1 1 16 0 8 8 0 0 1-16 0" />,
  ),
  /** Fluent square_hint, Regular: the dashed marquee, as the Lasso is dashed. */
  select: fluentIcon(
    <path d="M6 3.5a.5.5 0 0 0-.5-.5A2.5 2.5 0 0 0 3 5.5a.5.5 0 0 0 1 0C4 4.67 4.67 4 5.5 4a.5.5 0 0 0 .5-.5M16.5 6a.5.5 0 0 0 .5-.5A2.5 2.5 0 0 0 14.5 3a.5.5 0 0 0 0 1c.83 0 1.5.67 1.5 1.5 0 .28.22.5.5.5m-2 11a.5.5 0 0 1 0-1c.83 0 1.5-.67 1.5-1.5a.5.5 0 0 1 1 0 2.5 2.5 0 0 1-2.5 2.5m-11-3a.5.5 0 0 0-.5.5A2.5 2.5 0 0 0 5.5 17a.5.5 0 0 0 0-1A1.5 1.5 0 0 1 4 14.5a.5.5 0 0 0-.5-.5M3 9a.5.5 0 0 1 1 0v2a.5.5 0 0 1-1 0zm13.5-.5a.5.5 0 0 0-.5.5v2a.5.5 0 0 0 1 0V9a.5.5 0 0 0-.5-.5m-8-5c0-.28.22-.5.5-.5h2a.5.5 0 0 1 0 1H9a.5.5 0 0 1-.5-.5M9 16a.5.5 0 0 0 0 1h2a.5.5 0 0 0 0-1z" />,
  ),
  /** Fluent lasso, Regular. */
  lasso: fluentIcon(
    <path d="M8.16 2.21a8 8 0 0 1 3.68 0 .5.5 0 0 1-.23.98 7 7 0 0 0-3.22 0 .5.5 0 0 1-.23-.98M6.48 3.36a.5.5 0 0 1-.16.68 7 7 0 0 0-2.28 2.28.5.5 0 1 1-.85-.53 8 8 0 0 1 2.6-2.6.5.5 0 0 1 .7.17m7.04 0a.5.5 0 0 1 .69-.17 8 8 0 0 1 2.6 2.6.5.5 0 0 1-.85.53 7 7 0 0 0-2.28-2.28.5.5 0 0 1-.16-.68M2.82 7.79a.5.5 0 0 1 .37.6 7 7 0 0 0 0 3.22.5.5 0 0 1-.98.23 8 8 0 0 1 0-3.68.5.5 0 0 1 .6-.37m14.37 0a.5.5 0 0 1 .6.37 8 8 0 0 1 0 3.68.5.5 0 0 1-.98-.23 7 7 0 0 0 0-3.22.5.5 0 0 1 .38-.6M3.36 13.52a.5.5 0 0 1 .68.16q.88 1.4 2.28 2.28a.5.5 0 1 1-.53.85 8 8 0 0 1-2.6-2.6.5.5 0 0 1 .17-.7m13.57.73a.5.5 0 1 0-.86-.5l-.02.03a4 4 0 0 1-.32.46 8 8 0 0 1-1.16 1.22A6.6 6.6 0 0 0 10.5 14c-1.52 0-2.49.9-2.49 2s.97 2 2.49 2a7 7 0 0 0 4.03-1.26 9 9 0 0 1 1.5 1.95l.02.03a.5.5 0 1 0 .9-.44s-.13-.24 0 0l-.01-.02-.1-.18-.3-.48a10 10 0 0 0-1.19-1.45l-.02-.03a9 9 0 0 0 1.6-1.86zM10.5 15c1.3 0 2.38.46 3.23 1.07-.85.53-1.93.93-3.23.93-1.13 0-1.49-.6-1.49-1s.36-1 1.49-1" />,
  ),
  /** Fluent eyedropper, Filled. */
  dropper: fluentIcon(
    <path d="M17.25 2.75a2.6 2.6 0 0 0-3.71 0L12.5 3.8l-.35-.35a1.5 1.5 0 0 0-2.12 0l-.59.59a1.5 1.5 0 0 0 0 2.12l.35.35-6.35 6.35A1.5 1.5 0 0 0 3 13.91v.5l-.96 2.26a1 1 0 0 0 1.32 1.31L5.6 17h.49c.4 0 .78-.16 1.06-.44l6.35-6.35.35.35a1.5 1.5 0 0 0 2.12 0l.59-.58a1.5 1.5 0 0 0 0-2.13l-.35-.35 1.04-1.04a2.6 2.6 0 0 0 0-3.7M10.5 7.21l2.3 2.3-6.36 6.34a.5.5 0 0 1-.35.15H5.5a1 1 0 0 0-.2.04l-2.34 1.03 1-2.36a1 1 0 0 0 .04-.2v-.6a.5.5 0 0 1 .15-.35z" />,
  ),
  /** Fluent hand_left, Regular. */
  pan: fluentIcon(
    <path d="M16 12.02q0 1.6-.6 3.08l-.6 1.42a2.6 2.6 0 0 1-1.17 1.29q-.4.21-.86.21h-2.55c-.77 0-1.49-.41-1.87-1.08-.5-.87-1.02-1.7-1.72-2.43l-1.32-1.39c-.44-.46-.97-.84-1.49-1.23l-.59-.45a.6.6 0 0 1-.23-.47c0-.75.54-1.57 1.22-1.79A3.3 3.3 0 0 1 7 9.47V4.5a1.5 1.5 0 0 1 2.05-1.4 1.5 1.5 0 0 1 2.9 0A1.5 1.5 0 0 1 14 4.5v.09A1.5 1.5 0 0 1 16 6zM12 4.5v4a.5.5 0 0 1-1 0v-5a.5.5 0 0 0-1 0v5a.5.5 0 0 1-1 0v-4a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.85.37h-.01q-.31-.35-.72-.58c-.7-.35-2.22-.57-2.4.5l.53.4c.52.4 1.04.78 1.48 1.24l1.33 1.38c.75.79 1.31 1.7 1.85 2.63.21.36.6.58 1.01.58h2.55q.2 0 .4-.1.49-.26.71-.78l.59-1.42q.53-1.3.53-2.7V6a.5.5 0 0 0-1 0v3.5a.5.5 0 0 1-1 0v-5a.5.5 0 0 0-1 0" />,
  ),
  /** Fluent image, Regular. */
  reference: fluentIcon(
    <path d="M14 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m-1 0a.5.5 0 1 0-1 0 .5.5 0 0 0 1 0M3 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v8q0 .56.28 1.02l4.67-4.59a1.5 1.5 0 0 1 2.1 0l4.67 4.59Q16 14.56 16 14V6a2 2 0 0 0-2-2zm0 12h8a2 2 0 0 0 1.01-.27l-4.66-4.58a.5.5 0 0 0-.7 0l-4.66 4.58A2 2 0 0 0 6 16" />,
  ),
  /** Fluent crop, Filled. */
  crop: fluentIcon(
    <path d="M6 2.75a.75.75 0 0 0-1.5 0V4.5H2.75a.75.75 0 0 0 0 1.5H4.5v6.75a2.75 2.75 0 0 0 2.75 2.75H14v1.75a.75.75 0 0 0 1.5 0V15.5h1.75a.75.75 0 0 0 0-1.5h-10C6.56 14 6 13.44 6 12.75zm8 4.5V13h1.5V7.25a2.75 2.75 0 0 0-2.75-2.75H7V6h5.75c.69 0 1.25.56 1.25 1.25" />,
  ),
};

/**
 * B, I, U and S are the letterforms every editor has taught these buttons
 * to look like. Blink is a lit cell beside an unlit one, dashed; reverse a
 * block of ink with an R cut out of it.
 */
export const ATTR_ICON: Record<AttrId, React.ReactElement> = {
  /** Fluent text_bold, Filled. */
  bold: fluentIcon(
    <path d="M5 4.5C5 3.67 5.67 3 6.5 3h3.88a4.12 4.12 0 0 1 3.44 6.39 4.2 4.2 0 0 1 1.43 3.24A4.36 4.36 0 0 1 10.88 17H6.5A1.5 1.5 0 0 1 5 15.5zM8 6v2.25h2.38a1.13 1.13 0 0 0 0-2.25zm0 5.25V14h2.88c.7 0 1.37-.54 1.37-1.37s-.69-1.38-1.37-1.38z" />,
  ),
  /** Fluent text_italic, Filled. */
  italic: fluentIcon(
    <path d="M8 3.25c0-.41.34-.75.75-.75h7.5a.75.75 0 0 1 0 1.5h-3.23L8.59 15.5h2.66a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3.23L11.41 4H8.75A.75.75 0 0 1 8 3.25" />,
  ),
  /** Fluent text_underline, Filled. */
  underline: fluentIcon(
    <path d="M6.5 3.75a.75.75 0 0 0-1.5 0V9c0 1.37.34 2.74 1.16 3.78A4.7 4.7 0 0 0 10 14.5c1.7 0 3-.65 3.84-1.72A6 6 0 0 0 15 9V3.75a.75.75 0 0 0-1.5 0V9a4.6 4.6 0 0 1-.84 2.85C12.13 12.53 11.3 13 10 13c-1.3 0-2.13-.47-2.66-1.15A4.6 4.6 0 0 1 6.5 9zM5.75 15.5a.75.75 0 0 0 0 1.5h8.5a.75.75 0 0 0 0-1.5z" />,
  ),
  /** Fluent text_strikethrough, Filled. */
  strike: fluentIcon(
    <path d="M6.25 3.7c1-.7 2.33-1.2 3.75-1.2a6.4 6.4 0 0 1 5.1 2.3.75.75 0 0 1-1.2.9A5 5 0 0 0 10 4c-1.08 0-2.12.38-2.88.92C6.33 5.5 6 6.1 6 6.5c0 .78.38 1.29 1.11 1.71q.27.15.59.29H5.16a3.2 3.2 0 0 1-.66-2c0-1.1.8-2.11 1.75-2.8M16.5 10a.75.75 0 0 1 0 1.5h-1.66c.4.52.66 1.18.66 2 0 1.36-.87 2.38-1.91 3.01a7 7 0 0 1-3.59.99 8 8 0 0 1-3-.5 5 5 0 0 1-2.12-1.83.75.75 0 1 1 1.24-.84c.43.65.9 1.05 1.48 1.3.6.25 1.35.37 2.4.37.97 0 2.02-.28 2.8-.76q1.2-.76 1.2-1.74c0-.78-.38-1.29-1.11-1.71a5 5 0 0 0-.59-.29H3.5a.75.75 0 0 1 0-1.5z" />,
  ),
  /** Drawn for the app: a lit cell beside an unlit one. */
  blink: fluentIcon(
    <>
      <rect x="3" y="4" width="6" height="12" rx="1.5" />
      <rect
        x="11.5"
        y="4.5"
        width="5"
        height="11"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1.5 1.5"
      />
    </>,
  ),
  /** Drawn for the app: an R knocked out of a block of ink. */
  reverse: fluentIcon(
    <>
      <defs>
        <mask id="attr-reverse-knockout">
          <rect width="20" height="20" fill="#fff" />
          <path
            d="M7.5 14.5v-9h3a2.5 2.5 0 0 1 0 5h-3M10.25 10.5l2.75 4"
            fill="none"
            stroke="#000"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </mask>
      </defs>
      <rect x="3" y="3" width="14" height="14" rx="3" mask="url(#attr-reverse-knockout)" />
    </>,
  ),
};

/**
 * The things that can be drawn over the plate without being part of it.
 * Four have a switch beside the tools (WITH_BUTTONS in ToolBar.tsx): the
 * cell grid (Fluent table), the guides (frame), the reference image
 * (image, as the Reference tool) and the preview window
 * (picture_in_picture_enter). The rest are switched from the View menu.
 */
export type ViewToggle =
  | "grid"
  | "guides"
  | "reference"
  | "preview"
  | "rulerMarks"
  | "splines"
  | "mask";

export const VIEW_ICON: Partial<Record<ViewToggle, React.ReactElement>> = {
  /** Fluent table, Regular. */
  grid: fluentIcon(
    <path d="M17 5.5A2.5 2.5 0 0 0 14.5 3h-9A2.5 2.5 0 0 0 3 5.5v9A2.5 2.5 0 0 0 5.5 17h9a2.5 2.5 0 0 0 2.5-2.5zm-13 9V13h3v3H5.36A1.5 1.5 0 0 1 4 14.5m8-1.5v3H8v-3zm2.5 3H13v-3h3v1.64A1.5 1.5 0 0 1 14.5 16M12 8v4H8V8zm1 0h3v4h-3zm-1-4v3H8V4zm1 0h1.64A1.5 1.5 0 0 1 16 5.5V7h-3zM7 4v3H4V5.36A1.5 1.5 0 0 1 5.5 4zm0 4v4H4V8z" />,
  ),
  /** Fluent frame, Regular. */
  guides: fluentIcon(
    <path d="M5 2.5a.5.5 0 0 0-1 0V4H2.5a.5.5 0 0 0 0 1H4v10H2.5a.5.5 0 0 0 0 1H4v1.5a.5.5 0 0 0 1 0V16h10v1.5a.5.5 0 0 0 1 0V16h1.5a.5.5 0 0 0 0-1H16V5h1.5a.5.5 0 0 0 0-1H16V2.5a.5.5 0 0 0-1 0V4H5zM15 5v10H5V5z" />,
  ),
  /** Fluent image, Regular. */
  reference: fluentIcon(
    <path d="M14 7.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m-1 0a.5.5 0 1 0-1 0 .5.5 0 0 0 1 0M3 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v8q0 .56.28 1.02l4.67-4.59a1.5 1.5 0 0 1 2.1 0l4.67 4.59Q16 14.56 16 14V6a2 2 0 0 0-2-2zm0 12h8a2 2 0 0 0 1.01-.27l-4.66-4.58a.5.5 0 0 0-.7 0l-4.66 4.58A2 2 0 0 0 6 16" />,
  ),
  /** Fluent picture_in_picture_enter, Regular. */
  preview: fluentIcon(
    <path d="M2 5.75A2.75 2.75 0 0 1 4.75 3h10.5A2.75 2.75 0 0 1 18 5.75V10h-1V5.75C17 4.78 16.22 4 15.25 4H4.75C3.78 4 3 4.78 3 5.75v6.5c0 .97.78 1.75 1.75 1.75H9v1H4.75A2.75 2.75 0 0 1 2 12.25zM11.5 11c-.83 0-1.5.67-1.5 1.5v4c0 .83.67 1.5 1.5 1.5h6c.83 0 1.5-.67 1.5-1.5v-4c0-.83-.67-1.5-1.5-1.5zM4.65 5.65c.2-.2.5-.2.7 0L8 8.29V6.5a.5.5 0 0 1 1 0v3a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1 0-1h1.8L4.64 6.35a.5.5 0 0 1 0-.7" />,
  ),
};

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

/* --- options bar cell parts -------------------------------------------
 *
 * The four parts of a cell, for the options bar's Affects and Picks: a
 * bare `#` for the character, a white cell with a blue `#` for the
 * foreground, a blue cell with the `#` knocked out for the background,
 * and a cell split down the middle for the attributes, its left half ink
 * and its right half paper, the way reverse video swaps the two. Three
 * masses -- a bare glyph, an outlined box, a solid box -- and a half one,
 * so they are told apart in greyscale, not only by the blue. Flat, with
 * no shadow tone inside the box: each is one object, and flat reads
 * faster at 16px.
 *
 * The glyph is a `#` rather than a letter: Type and the attribute
 * switches have spent the letterform.
 *
 * Drawn in the pixel palette's keys but filled from tokens, so they follow
 * the appearance: `K` the keyline round a cell (`--icon-keyline`, black in
 * light, light grey in dark), `I` ink drawn straight on the button, Char's
 * hash and Attr's ink half (`currentColor`), `W` the cell's paper
 * (`--field`), `B` the blue drawn on paper and `b` the blue that fills a
 * cell (`--icon-blue-ink`, `--icon-blue`). With black keylines and a black
 * hash they vanished on the dark bar; line drawings stood in for them for
 * a while and are kept in `icons.alternates.ts`. Picked in
 * https://claude.ai/artifact/DRKejzR6Tgqkce5pxLALqo (set D, light keyline,
 * dark field).
 */
const CELL_PALETTE: Record<string, string> = {
  K: "var(--icon-keyline)",
  I: "currentColor",
  W: "var(--field)",
  B: "var(--icon-blue-ink)",
  b: "var(--icon-blue)",
};

const CHANNEL_PIXELS: Record<Channel, Pixels> = {
  char: [
    "................",
    "................",
    "................",
    ".....II..II.....",
    ".....II..II.....",
    "...IIIIIIIIII...",
    "...IIIIIIIIII...",
    ".....II..II.....",
    ".....II..II.....",
    "...IIIIIIIIII...",
    "...IIIIIIIIII...",
    ".....II..II.....",
    ".....II..II.....",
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
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KIIIIIWWWWWK..",
    "..KKKKKKKKKKKK..",
    "................",
  ],
};

export const CHANNEL_ICON: Record<Channel, React.ReactElement> = {
  char: pixelIcon(CHANNEL_PIXELS.char, TOOL_SIZE, CELL_PALETTE),
  fg: pixelIcon(CHANNEL_PIXELS.fg, TOOL_SIZE, CELL_PALETTE),
  bg: pixelIcon(CHANNEL_PIXELS.bg, TOOL_SIZE, CELL_PALETTE),
  attr: pixelIcon(CHANNEL_PIXELS.attr, TOOL_SIZE, CELL_PALETTE),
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
