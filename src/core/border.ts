/**
 * The plate border.
 *
 * The border is an overlay, not baked into any layer: it sits on a rectangle
 * inset from the canvas edge, and the inset is what you adjust to eyeball
 * the margin. The rectangle is always centred, so the inset is one value
 * per axis. Art under the border is preserved, not overwritten.
 */

export interface BorderStyle {
  readonly id: string;
  readonly name: string;
  readonly topLeft: string;
  readonly top: string;
  readonly topRight: string;
  readonly right: string;
  readonly bottomRight: string;
  readonly bottom: string;
  readonly bottomLeft: string;
  readonly left: string;
}

function style(id: string, name: string, glyphs: string): BorderStyle {
  const [topLeft, top, topRight, right, bottomRight, bottom, bottomLeft, left] = [...glyphs];
  return {
    id,
    name,
    topLeft: topLeft!,
    top: top!,
    topRight: topRight!,
    right: right!,
    bottomRight: bottomRight!,
    bottom: bottom!,
    bottomLeft: bottomLeft!,
    left: left!,
  };
}

/**
 * The rules a plate can be framed in. Glyph order is clockwise from the
 * top-left corner.
 *
 * Five, where there were twelve. The three dashed weights and the heavy
 * dashed one were four ways of drawing the same broken line, and at a
 * plate's size the difference between a two-dash and a four-dash rule is
 * not a choice anyone is making; Block and Shade were a solid bar rather
 * than a rule, which is a thing to draw rather than a frame to set
 * something in; and Blank was a border that is not there, which the Show
 * checkbox already says more plainly. What is left is the four real
 * weights -- light, rounded, double and heavy -- and the ASCII fallback,
 * for a plate that has to survive being pasted somewhere plain.
 *
 * A file saved with one of the old ids still opens: `getBorderStyle`
 * falls back to Single for a style it does not know.
 */
export const BORDER_STYLES: readonly BorderStyle[] = [
  style("single", "Single", "┌─┐│┘─└│"),
  style("round", "Round", "╭─╮│╯─╰│"),
  style("double", "Double", "╔═╗║╝═╚║"),
  style("heavy", "Heavy", "┏━┓┃┛━┗┃"),
  style("ascii", "ASCII", "+-+|+-+|"),
];

const STYLE_BY_ID = new Map(BORDER_STYLES.map((s) => [s.id, s]));

export const DEFAULT_BORDER_STYLE_ID = "single";

/**
 * No rule at all.
 *
 * Not a style in the list above, because there are no glyphs to it: it is
 * the border's way of being switched off. It used to be a Show checkbox
 * beside the style. The ground layer's eye took over hiding things, and
 * it hides the lettering along with the rule, so a plate that wants a
 * caption and no rule says so here instead.
 */
export const BORDER_NONE_ID = "none";

/** True when a style id draws a rule; false for "none" and nothing else. */
export function hasRule(styleId: string): boolean {
  return styleId !== BORDER_NONE_ID;
}

export function getBorderStyle(id: string): BorderStyle {
  return STYLE_BY_ID.get(id) ?? STYLE_BY_ID.get(DEFAULT_BORDER_STYLE_ID)!;
}

/**
 * Distance from the canvas edge to the border, per axis.
 *
 * The border is always centred, so one value per axis says everything: the
 * same margin applies to left and right, and to top and bottom. Any odd
 * column or row left over therefore falls inside the border, not beside it.
 */
export interface Inset {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The rectangle the border occupies, given canvas size and inset.
 * Returns null when the inset leaves no room to draw one.
 */
export function borderRect(canvasWidth: number, canvasHeight: number, inset: Inset): Rect | null {
  const width = canvasWidth - inset.x * 2;
  const height = canvasHeight - inset.y * 2;
  if (width < 2 || height < 2) return null;
  return { x: inset.x, y: inset.y, width, height };
}

/** The area enclosed by the border, where the art goes. */
export function borderInterior(rect: Rect): Rect {
  return { x: rect.x + 1, y: rect.y + 1, width: rect.width - 2, height: rect.height - 2 };
}

/** The border glyph at (x, y), or null when the cell is not on the border. */
export function borderGlyphAt(rect: Rect, style: BorderStyle, x: number, y: number): string | null {
  const right = rect.x + rect.width - 1;
  const bottom = rect.y + rect.height - 1;
  if (x < rect.x || x > right || y < rect.y || y > bottom) return null;

  const onLeft = x === rect.x;
  const onRight = x === right;
  const onTop = y === rect.y;
  const onBottom = y === bottom;

  if (onTop && onLeft) return style.topLeft;
  if (onTop && onRight) return style.topRight;
  if (onBottom && onLeft) return style.bottomLeft;
  if (onBottom && onRight) return style.bottomRight;
  if (onTop) return style.top;
  if (onBottom) return style.bottom;
  if (onLeft) return style.left;
  if (onRight) return style.right;
  return null;
}
