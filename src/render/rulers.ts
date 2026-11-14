/**
 * The rulers along the top and left of the canvas.
 *
 * Counted in cells, from the plate's top-left corner, and over the plate
 * only: a ruler that ran on into the backdrop would number cells that do
 * not exist, negative ones included. A tick every cell, a taller one
 * every five, and a number every ten -- the ten is no taller than the
 * five, so it is the number that marks it rather than a third height of
 * tick. Zoomed out far enough that a tick a cell would be a smear, the
 * ticks and the numbers both thin out to coarser steps.
 *
 * The marker is a hairline at the pointer, wherever the pointer is. It is
 * the exact position rather than the cell it is in, so it slides across a
 * cell instead of stepping, and it is shown off the plate as well as on
 * it: reading how far something sits from the edge is half of what a
 * ruler is for.
 */

/** Thickness of a ruler, in CSS pixels. The corner square is this on a side. */
export const RULER_SIZE = 17;

/**
 * What a ruler is drawn in: the chrome's own colours and caption type.
 *
 * Taken from the stylesheet's tokens when there is a stylesheet to take
 * them from (see `rulerChrome`), so the rulers cannot drift from the
 * chrome round them; these are the same values, for when there is not.
 * There is no edge colour: the canvas's sunken bevel runs along the
 * ruler's inner side and is the edge.
 */
export interface RulerChrome {
  ground: string;
  ink: string;
  /** The navy the rest of the chrome highlights in. */
  marker: string;
  font: string;
}

export const RULER_CHROME: RulerChrome = {
  ground: "#ffffff",
  ink: "#000000",
  marker: "#000080",
  font: "10px system-ui, 'Segoe UI', Tahoma, sans-serif",
};

/** The ruler's chrome, read off the stylesheet's tokens on `root`. */
export function rulerChrome(style: Pick<CSSStyleDeclaration, "getPropertyValue">): RulerChrome {
  const token = (name: string) => style.getPropertyValue(name).trim();
  const size = token("--ui-size-caps");
  const family = token("--ui-font");
  return {
    ground: token("--field") || RULER_CHROME.ground,
    ink: token("--text") || RULER_CHROME.ink,
    marker: token("--highlight") || RULER_CHROME.marker,
    font: size && family ? `${size} ${family}` : RULER_CHROME.font,
  };
}

/** Steps a number may fall on, finest first. */
const LABEL_STEPS = [10, 20, 50, 100, 200, 500, 1000];
/** Steps a tick may fall on, finest first. */
const TICK_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** Closest two ticks may sit before they thin, in CSS pixels. */
const MIN_TICK_GAP = 4;
/**
 * Closest two numbers may sit before they thin. Wider along the top,
 * where a number lies along the ruler and takes up its own length.
 */
const MIN_LABEL_GAP = { horizontal: 34, vertical: 30 } as const;

const MINOR_TICK = 3;
const MAJOR_TICK = 6;

export type RulerAxis = "horizontal" | "vertical";

export interface RulerTick {
  /** Distance along the ruler, in whole CSS pixels. */
  at: number;
  /** How far the tick reaches in from the canvas edge. */
  length: number;
  /** The cell count written beside it, if any. */
  label?: string;
}

export interface RulerSteps {
  /** Cells between ticks. */
  tick: number;
  /** Cells between the taller ticks, or 0 for none. */
  mid: number;
  /** Cells between numbers. */
  label: number;
}

/** How finely to divide a ruler whose cells are `cellPx` long. */
export function rulerSteps(cellPx: number, axis: RulerAxis): RulerSteps {
  const gap = MIN_LABEL_GAP[axis];
  const label =
    LABEL_STEPS.find((step) => step * cellPx >= gap) ?? LABEL_STEPS[LABEL_STEPS.length - 1]!;
  const tick =
    TICK_STEPS.find((step) => step * cellPx >= MIN_TICK_GAP && label % step === 0) ?? label;
  const half = label / 2;
  const mid = half > tick && half % tick === 0 ? half : 0;
  return { tick, mid, label };
}

/**
 * The ticks a ruler shows.
 *
 * `origin` is where cell 0 starts along the ruler, `cellPx` the length of
 * one cell on screen, `count` the plate's width or height in cells and
 * `length` how long the ruler is. Only what falls on the ruler is
 * returned.
 *
 * The far edge always gets a tick, even when the step does not divide
 * the plate, so the end of the plate is always marked; it is numbered
 * only when it lands on a number like any other.
 */
export function rulerTicks(
  origin: number,
  cellPx: number,
  count: number,
  length: number,
  axis: RulerAxis,
): RulerTick[] {
  if (count <= 0 || cellPx <= 0) return [];
  const steps = rulerSteps(cellPx, axis);
  // A number is drawn just past its tick, so one a little off the near
  // end can still reach onto the ruler.
  const slack = MIN_LABEL_GAP[axis];
  const first = Math.max(0, Math.floor((-origin - slack) / cellPx / steps.tick) * steps.tick);
  const last = Math.min(count, Math.ceil((length - origin) / cellPx));

  const ticks: RulerTick[] = [];
  for (let n = first; n <= last; n = n < count && n + steps.tick > count ? count : n + steps.tick) {
    const labelled = n % steps.label === 0;
    const tall = labelled || (steps.mid > 0 && n % steps.mid === 0);
    ticks.push({
      at: Math.round(origin + n * cellPx),
      length: tall ? MAJOR_TICK : MINOR_TICK,
      ...(labelled ? { label: String(n) } : {}),
    });
  }
  return ticks;
}

/** What a ruler is drawn onto. A subset of the 2D context. */
export interface RulerContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
}

/**
 * Draw one ruler, `length` long, with the canvas along its inner edge --
 * the bottom of the top ruler and the right of the left one.
 *
 * `marker` is the pointer's distance along the ruler, or null when the
 * pointer is not over the canvas.
 */
export function drawRuler(
  ctx: RulerContext,
  axis: RulerAxis,
  ticks: readonly RulerTick[],
  length: number,
  marker: number | null,
  chrome: RulerChrome = RULER_CHROME,
): void {
  const horizontal = axis === "horizontal";
  // The ticks run right up to the canvas's bevel, which is the edge.
  const inner = RULER_SIZE;
  const width = horizontal ? length : RULER_SIZE;
  const height = horizontal ? RULER_SIZE : length;

  ctx.fillStyle = chrome.ground;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = chrome.ink;
  ctx.font = chrome.font;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  for (const tick of ticks) {
    if (horizontal) ctx.fillRect(tick.at, inner - tick.length, 1, tick.length);
    else ctx.fillRect(inner - tick.length, tick.at, tick.length, 1);
    if (tick.label === undefined) continue;
    if (horizontal) {
      ctx.fillText(tick.label, tick.at + 2, 1);
    } else {
      // Turned to read up the ruler, and set just below its tick, the
      // way the top ruler's numbers sit just after theirs. Right-aligned
      // once turned, which puts the text below the anchor rather than
      // above it, over the ticks it is not about.
      ctx.save();
      ctx.translate(1, tick.at + 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "right";
      ctx.fillText(tick.label, 0, 0);
      ctx.restore();
    }
  }

  if (marker === null) return;
  ctx.fillStyle = chrome.marker;
  const at = Math.round(marker);
  if (horizontal) ctx.fillRect(at, 0, 1, inner);
  else ctx.fillRect(0, at, inner, 1);
}
