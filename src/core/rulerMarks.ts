/**
 * Ruler marks: the places and runs of cells set on the rulers.
 *
 * Two kinds, on either ruler. A mark is one cell edge, and runs across
 * the canvas as a line. A span is a run of whole cells between two edges,
 * with a width that is always a whole number of cells -- the thing a
 * pixel ruler cannot promise, and the reason a span is worth having on a
 * grid of cells: the margin is 4 wide, the column is 22, the title goes
 * in the middle of 46.
 *
 * Counted in cells from the canvas's top-left corner, as the rulers are,
 * and kept on the canvas: a mark or span is never further out than the
 * ruler's numbers go. They belong to the document, like the splines, and
 * like them are never exported.
 *
 * Like `spline.ts`, this knows nothing about the editor. It measures, says
 * what a press on a ruler landed on, and words what a mark is. The gesture
 * is in `src/state/rulerGesture.ts`.
 */

/** Which ruler: the top one counts columns, the left one rows. */
export type MarkAxis = "x" | "y";

export type RulerMark =
  | { readonly kind: "mark"; readonly axis: MarkAxis; readonly at: number }
  | {
      readonly kind: "span";
      readonly axis: MarkAxis;
      /** The edge the span starts at: the first cell it covers. */
      readonly start: number;
      /** The edge it ends at, one past the last cell it covers. Always more than `start`. */
      readonly end: number;
    };

export type RulerSpan = Extract<RulerMark, { kind: "span" }>;

/** How many cells a ruler counts. */
export function axisCells(size: { width: number; height: number }, axis: MarkAxis): number {
  return axis === "x" ? size.width : size.height;
}

export function spanWidth(span: RulerSpan): number {
  return span.end - span.start;
}

/**
 * The middle of a span. An odd one has a middle cell, and text of odd
 * length centres on it exactly; an even one has a middle edge, and even
 * text centres on that. Text of the other parity is half a cell off
 * whatever is done, which is why the middle is shown at all.
 */
export function spanMiddle(
  span: RulerSpan,
): { kind: "edge"; at: number } | { kind: "cell"; at: number } {
  const width = spanWidth(span);
  if (width % 2 === 0) return { kind: "edge", at: span.start + width / 2 };
  return { kind: "cell", at: span.start + (width - 1) / 2 };
}

/**
 * Bring marks and spans within a canvas this size.
 *
 * A mark past the far edge goes, and a span is cut to what is left of it,
 * or goes once nothing is. What a resize to smaller, or a crop, does.
 */
export function fitRulerMarks(
  marks: readonly RulerMark[],
  width: number,
  height: number,
): RulerMark[] {
  const out: RulerMark[] = [];
  for (const mark of marks) {
    const cells = axisCells({ width, height }, mark.axis);
    if (mark.kind === "mark") {
      if (mark.at >= 0 && mark.at <= cells) out.push(mark);
      continue;
    }
    const start = Math.max(0, mark.start);
    const end = Math.min(cells, mark.end);
    if (end <= start) continue;
    out.push(start === mark.start && end === mark.end ? mark : { ...mark, start, end });
  }
  return out;
}

/** Move every mark and span by whole cells, as a crop moves the art. */
export function shiftRulerMarks(marks: readonly RulerMark[], dx: number, dy: number): RulerMark[] {
  return marks.map((mark) => {
    const d = mark.axis === "x" ? dx : dy;
    if (d === 0) return mark;
    if (mark.kind === "mark") return { ...mark, at: mark.at + d };
    return { ...mark, start: mark.start + d, end: mark.end + d };
  });
}

export function sameRulerMark(a: RulerMark, b: RulerMark): boolean {
  if (a.kind !== b.kind || a.axis !== b.axis) return false;
  if (a.kind === "mark") return a.at === (b as typeof a).at;
  return a.start === (b as typeof a).start && a.end === (b as typeof a).end;
}

export function sameRulerMarks(a: readonly RulerMark[], b: readonly RulerMark[]): boolean {
  return a.length === b.length && a.every((mark, i) => sameRulerMark(mark, b[i]!));
}

/**
 * The list with any mark or span that repeats one before it taken out.
 * Two in the same place look like one, and deleting it would leave the
 * other behind with nothing on screen to say so.
 */
export function withoutRepeats(marks: readonly RulerMark[]): RulerMark[] {
  return marks.filter((mark, i) => !marks.slice(0, i).some((other) => sameRulerMark(mark, other)));
}

/** What a mark is called in the copy: _mark_ or _span_. */
export function rulerMarkNoun(mark: RulerMark): "mark" | "span" {
  return mark.kind;
}

/**
 * What the status bar says about a mark or span, while it is dragged or
 * under the pointer: _Ruler Mark at 24_, _Ruler Span from 8 to 19_. Each
 * names itself in full, since on its own _Mark_ did not say whose, and a
 * bare _12 columns (8-19)_ did not say what. A span's width is left to
 * its band on the ruler, where it is written.
 *
 * A span is numbered by the first and last cells it covers, as the status
 * bar counts them, rather than by its two edges: edges 8 and 20 read
 * _8 to 20_, which sounds like thirteen cells. One a cell wide is _at_
 * that cell, as a mark is.
 */
export function describeRulerMark(mark: RulerMark): string {
  if (mark.kind === "mark") return `Ruler Mark at ${mark.at}`;
  if (spanWidth(mark) === 1) return `Ruler Span at ${mark.start}`;
  return `Ruler Span from ${mark.start} to ${mark.end - 1}`;
}

/**
 * Where a ruler is, on screen: where cell 0 starts along it and how long
 * a cell is there, in CSS pixels, and how many cells it counts.
 */
export interface RulerView {
  origin: number;
  cellPx: number;
  cells: number;
}

/** The cell edge nearest a point along a ruler, kept on the canvas. */
export function edgeAt(along: number, view: RulerView): number {
  if (view.cellPx <= 0) return 0;
  return Math.max(0, Math.min(view.cells, Math.round((along - view.origin) / view.cellPx)));
}

/** Where an edge is along a ruler, in CSS pixels. */
export function edgePx(edge: number, view: RulerView): number {
  return view.origin + edge * view.cellPx;
}

/** Which part of a mark or span a press took hold of. */
export type MarkPart = "mark" | "start" | "end" | "body";

export interface MarkHit {
  /** Where it is in the plate's list. */
  index: number;
  part: MarkPart;
}

/** How near a mark a press has to be to take it, in pixels either side. */
const MARK_REACH = 4;
/** How near a span's end, which sits against the band it bounds. */
const END_REACH = 3;

/**
 * What a press at `along` on one ruler takes hold of, or null for none.
 *
 * Measured in pixels, as the spline handles are: a mark is chrome, the
 * same size at any zoom. Marks before spans, since a mark is a hairline
 * and a span a band it may sit inside; ends before bodies; and the newest
 * of each first, since it is drawn last and so on top.
 */
export function rulerMarkAt(
  marks: readonly RulerMark[],
  axis: MarkAxis,
  along: number,
  view: RulerView,
): MarkHit | null {
  const order = marks.map((mark, index) => ({ mark, index })).reverse();
  const near = (edge: number, reach: number) => Math.abs(edgePx(edge, view) - along) <= reach;
  for (const { mark, index } of order) {
    if (mark.axis === axis && mark.kind === "mark" && near(mark.at, MARK_REACH)) {
      return { index, part: "mark" };
    }
  }
  for (const { mark, index } of order) {
    if (mark.axis !== axis || mark.kind !== "span") continue;
    if (near(mark.start, END_REACH)) return { index, part: "start" };
    if (near(mark.end, END_REACH)) return { index, part: "end" };
  }
  for (const { mark, index } of order) {
    if (mark.axis !== axis || mark.kind !== "span") continue;
    if (along > edgePx(mark.start, view) && along < edgePx(mark.end, view)) {
      return { index, part: "body" };
    }
  }
  return null;
}

/**
 * The span a drag along a ruler sweeps out, from the edge pressed to the
 * edge the pointer is nearest; or, `centred`, out both ways from the edge
 * pressed, as a shape grows from its centre with Alt. Null while it is
 * still no cells wide.
 */
export function sweptSpan(
  axis: MarkAxis,
  from: number,
  to: number,
  centred: boolean,
  cells: number,
): RulerSpan | null {
  const reach = Math.abs(to - from);
  const start = centred ? Math.max(0, from - reach) : Math.min(from, to);
  const end = centred ? Math.min(cells, from + reach) : Math.max(from, to);
  return end > start ? { kind: "span", axis, start, end } : null;
}

/**
 * A span with one end dragged to an edge. The other end stays, and the
 * span never closes up: dragged onto the other end, it keeps one cell.
 * `centred` moves both ends, about the span's middle, so an odd span
 * stays odd and an even one even.
 */
export function resizedSpan(
  span: RulerSpan,
  part: "start" | "end",
  to: number,
  centred: boolean,
  cells: number,
): RulerSpan {
  if (centred) {
    const middle = (span.start + span.end) / 2;
    const least = spanWidth(span) % 2 === 0 ? 1 : 0.5;
    const reach = Math.max(least, Math.abs(to - middle));
    return {
      ...span,
      start: Math.max(0, middle - reach),
      end: Math.min(cells, middle + reach),
    };
  }
  const other = part === "start" ? span.end : span.start;
  const edge = to === other ? other + (part === "start" ? -1 : 1) : to;
  const start = Math.max(0, Math.min(other, edge));
  const end = Math.min(cells, Math.max(other, edge));
  return end > start ? { ...span, start, end } : span;
}

/** A span carried whole by `delta` cells, its width kept, on the canvas. */
export function movedSpan(span: RulerSpan, delta: number, cells: number): RulerSpan {
  const width = spanWidth(span);
  const start = Math.max(0, Math.min(cells - width, span.start + delta));
  return { ...span, start, end: start + width };
}

/** The marks as the .plate writes them. */
export function serializeRulerMarks(marks: readonly RulerMark[]): unknown[] {
  return marks.map((mark) =>
    mark.kind === "mark"
      ? { kind: "mark", axis: mark.axis, at: mark.at }
      : { kind: "span", axis: mark.axis, start: mark.start, end: mark.end },
  );
}

/**
 * Marks read back from a .plate. Anything that is not a whole, sensible
 * mark or span is dropped rather than guessed at; the plate they go on
 * then fits them to its size.
 */
export function readRulerMarks(raw: unknown): RulerMark[] {
  if (!Array.isArray(raw)) return [];
  const whole = (value: unknown): value is number => Number.isInteger(value);
  const out: RulerMark[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { kind, axis, at, start, end } = item as Record<string, unknown>;
    if (axis !== "x" && axis !== "y") continue;
    if (kind === "mark" && whole(at)) out.push({ kind, axis, at });
    else if (kind === "span" && whole(start) && whole(end) && end > start) {
      out.push({ kind, axis, start, end });
    }
  }
  return out;
}
