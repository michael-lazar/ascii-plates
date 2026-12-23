/**
 * Cell-level editing: brush, line, fill, paste, erase.
 *
 * Every write goes through a Transaction so a whole stroke commits as one
 * undo step, and every write is gated on the layer's lock, the layer's mask
 * and the active selection.
 */

import type { Rect } from "@/core/border";
import { COLOR_INHERIT, type ColorRef } from "@/core/colors";
import {
  ATTR_NONE,
  ATTRS_MARKING_A_SPACE,
  anchorX,
  attrsOf,
  type Cell,
  type CellAttrs,
  cellIndex,
  cellWidth,
  copyRegion,
  createGrid,
  EMPTY,
  type Grid,
  getCell,
  inBounds,
  isBlankGlyph,
  isHole,
  WIDE_CONT,
} from "@/core/grid";
import type { Transaction } from "@/core/history";
import type { LayerId } from "@/core/layer";
import { maskAllows } from "@/core/layer";
import { findLayer, type Plate } from "@/core/plate";
import { linePoints, type Selection, selectionContains } from "@/core/selection";

export const ERASED: Cell = { char: EMPTY, fg: COLOR_INHERIT, bg: COLOR_INHERIT };

/** How a stamped grid combines with what is already on the layer. */
export type PasteMode = "over" | "transparent" | "under";

/**
 * Which of a cell's four parts an operation touches.
 *
 * The same shape as the editor's apply flags, declared here so the paint
 * layer does not reach up into the state for it.
 */
export interface CellParts {
  char: boolean;
  fg: boolean;
  bg: boolean;
  attr: boolean;
}

export interface FillOptions {
  /** Spread only through touching cells, rather than across the layer. */
  contiguous: boolean;
}

export const DEFAULT_FILL: FillOptions = { contiguous: true };

export interface PaintContext {
  plate: Plate;
  layerId: LayerId;
  selection: Selection | null;
}

/**
 * True when a cell may be written: on the canvas, inside the selection,
 * unmasked, on an unlocked layer.
 *
 * The border and the margin outside it used to be refused here too. They
 * are not any more: drawing that breaks the frame is wanted, and a frame
 * that is not to be broken masks the art drawn on it rather than refusing
 * it, so that turning the mask off brings it back.
 */
export function canPaint(ctx: PaintContext, x: number, y: number): boolean {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer || layer.locked || !inBounds(layer.grid, x, y)) return false;
  if (!maskAllows(layer, x, y)) return false;
  return selectionContains(ctx.selection, x, y);
}

/**
 * Whether the grapheme anchored at (ax, y) may be changed: both of its
 * columns when it is a wide one, since a wide grapheme belongs to a
 * selection or a mask only when both of its halves are inside it.
 */
function canPaintGlyph(ctx: PaintContext, grid: Grid, ax: number, y: number): boolean {
  if (!canPaint(ctx, ax, y)) return false;
  return cellWidth(grid.chars[cellIndex(grid, ax, y)]!) !== 2 || canPaint(ctx, ax + 1, y);
}

/**
 * Whether writing `width` columns from (x, y) would break a wide grapheme
 * that is not wholly paintable.
 *
 * A write over one half of a wide grapheme clears the other, so where the
 * edge of a selection or a mask runs between the two, the half outside
 * would go with no one having touched it. A grapheme cut by the edge is
 * not the selection's to change, so the write is refused instead -- as a
 * wide brush whose second column falls outside is refused rather than
 * half-written.
 */
function breaksGlyphOutside(ctx: PaintContext, x: number, y: number, width: number): boolean {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return true;
  const grid = layer.grid;
  // Only the first column can be the tail of one to its left, and only the
  // last the anchor of one to its right: anything between is overwritten whole.
  const i = cellIndex(grid, x, y);
  if (grid.chars[i] === WIDE_CONT && x > 0 && !canPaintGlyph(ctx, grid, x - 1, y)) return true;
  const last = x + width - 1;
  return cellWidth(grid.chars[i + width - 1]!) === 2 && !canPaintGlyph(ctx, grid, last, y);
}

/**
 * Write one cell.
 *
 * A double-width grapheme needs both of its columns to be paintable, so it
 * is refused rather than half-written when the selection clips it, and so
 * is any write that would break a wide grapheme the selection clips.
 */
export function paintCell(
  tx: Transaction,
  ctx: PaintContext,
  x: number,
  y: number,
  cell: Cell,
): boolean {
  if (!canPlace(ctx, x, y, cell)) return false;
  return tx.setCell(ctx.layerId, x, y, cell);
}

/**
 * Erase the grapheme covering a cell, including its other half.
 * Returns false when there was nothing there to erase, or when the
 * grapheme is a wide one with a half outside the selection or the mask.
 */
export function eraseCell(tx: Transaction, ctx: PaintContext, x: number, y: number): boolean {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return false;
  const ax = anchorX(layer.grid, x, y);
  if (!canPaintGlyph(ctx, layer.grid, ax, y)) return false;

  const current = getCell(layer.grid, ax, y);
  if (current.char === EMPTY && current.fg === COLOR_INHERIT && current.bg === COLOR_INHERIT) {
    return false;
  }
  return tx.setCell(ctx.layerId, ax, y, ERASED);
}

/**
 * Erase some of a cell's parts and keep the rest.
 *
 * A colour goes back to inherit, which is what an erased cell holds, and
 * the attributes go back to none. Erasing the character takes the
 * attributes with it whatever the flag says, because an attribute is how
 * a character is written and means nothing without one. So the
 * character and both colours are a whole erase, and take the same path
 * one always has.
 */
export function eraseCellParts(
  tx: Transaction,
  ctx: PaintContext,
  x: number,
  y: number,
  parts: CellParts,
): boolean {
  if (parts.char && parts.fg && parts.bg) return eraseCell(tx, ctx, x, y);
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return false;
  const ax = anchorX(layer.grid, x, y);
  if (!canPaintGlyph(ctx, layer.grid, ax, y)) return false;

  const current = getCell(layer.grid, ax, y);
  const next: Cell = {
    char: parts.char ? EMPTY : current.char,
    fg: parts.fg ? COLOR_INHERIT : current.fg,
    bg: parts.bg ? COLOR_INHERIT : current.bg,
    attrs: parts.char || parts.attr ? ATTR_NONE : attrsOf(current),
  };
  if (sameCell(current, next)) return false;
  return tx.setCell(ctx.layerId, ax, y, next);
}

/**
 * Paint a sequence of cells, laying double-width graphemes on the lattice
 * and stepping over the columns they cover.
 *
 * Without this, dragging a double-width brush would stamp at every column
 * and each stamp would detach the one before it, leaving only the last.
 * `cellFor` is consulted per position, so a stroke that only changes colour
 * can keep whatever character it passes over.
 *
 * The whole of a shape or a fill arrives in one call, so there is no
 * phase to carry: the run takes its lattice from the first glyph it lays
 * and holds it across every row. A stroke is the one that spans calls,
 * and it goes through `runPositions` itself to keep hold of it.
 */
export function paintRun(
  tx: Transaction,
  ctx: PaintContext,
  points: ReadonlyArray<{ x: number; y: number }>,
  cellFor: (x: number, y: number) => Cell,
): number {
  let painted = 0;
  for (const { x, y, cell } of runPositions(ctx, points, cellFor)) {
    if (paintCell(tx, ctx, x, y, cell)) painted++;
  }
  return painted;
}

/** Whether a cell could be written here, which is what paintCell asks. */
export function canPlace(ctx: PaintContext, x: number, y: number, cell: Cell): boolean {
  if (!canPaint(ctx, x, y)) return false;
  const width = cellWidth(cell.char);
  if (width === 2 && !canPaint(ctx, x + 1, y)) return false;
  return !breaksGlyphOutside(ctx, x, y, width);
}

/**
 * The lattice a gesture lays its double-width glyphs on.
 *
 * A stroke is not one call. It arrives as a press and then a pointer move
 * for every cell the hand crosses, and a nib makes it worse: each event
 * widens to a whole block of cells, and the block moves with the pointer.
 * Where a wide glyph may start is therefore a fact about the whole
 * gesture, and cannot be worked out from one event's worth of it.
 *
 * So the gesture keeps one column, and every wide glyph it writes starts
 * an even number of columns from there. A block that has shifted along by
 * one since the last event lands on the same lattice as before, which is
 * what stops the next glyph being anchored across the tail of the one
 * already there: that is what was pushing characters around and leaving
 * half-erased ones behind.
 *
 * The column is the first wide glyph the gesture manages to lay, rather
 * than the cell it was begun on. Those are usually the same cell, and
 * where they are not it is because that cell would not take a glyph --
 * the last column of the plate holds no wide one, and a stroke begun
 * there should not spend the whole of its length a column out of true.
 *
 * `placed` is the other half of it, and matters where the glyphs are not
 * all the same width -- a recolouring stroke keeps whatever characters it
 * passes over. It remembers where the last glyph of each row landed, so a
 * narrow mark cannot be written onto the second column of a wide one.
 */
export interface RunPhase {
  /** The column the lattice is phased on, or null before one is laid. */
  readonly anchor: number | null;
  /** Where the last glyph landed on each row the run has touched. */
  readonly placed: ReadonlyMap<number, { x: number; width: number }>;
}

/** The lattice of a gesture that has not laid a wide glyph yet. */
export const EMPTY_PHASE: RunPhase = { anchor: null, placed: new Map() };

/**
 * The same lattice with no row marked off.
 *
 * What the tool cursor is outlined on mid-stroke. It wants the columns
 * the stroke is laying its glyphs in, but not the memory of which rows
 * have already had one: that is there to stop a second glyph landing on
 * the first, and a preview lands on nothing.
 */
export function bareLattice(phase: RunPhase): RunPhase {
  return { anchor: phase.anchor, placed: EMPTY_PHASE.placed };
}

/**
 * The positions along a run that actually take a glyph, with the glyph.
 *
 * Shared with the drag preview, so what you are shown before releasing is
 * laid out by exactly the rule that writes it -- including the places a
 * run declines to write, which must not reserve space for a glyph that
 * never lands.
 */
export function runPositions(
  ctx: PaintContext,
  points: ReadonlyArray<{ x: number; y: number }>,
  cellFor: (x: number, y: number) => Cell,
  phase: RunPhase = EMPTY_PHASE,
): Array<{ x: number; y: number; cell: Cell }> {
  const out: Array<{ x: number; y: number; cell: Cell }> = [];
  const placed = new Map(phase.placed);
  let anchor = phase.anchor;
  const grid = findLayer(ctx.plate, ctx.layerId)?.grid;

  for (const p of points) {
    let x = p.x;
    let cell = cellFor(x, p.y);

    // A cell that keeps the character already there -- a stroke with Char
    // off, or Replace -- keeps a wide glyph's right half as its marker,
    // and written back that marker is an empty cell that takes the glyph
    // with it. Such a write is about the glyph, as Fill and Erase are, so
    // it goes to the left half and keeps the glyph whole. A write that
    // brings a character of its own stays in the column it was put in.
    if (cell.char === WIDE_CONT && x > 0) {
      x -= 1;
      cell = cellFor(x, p.y);
    }
    const width = cellWidth(cell.char);

    // A wide glyph only starts on the gesture's own lattice. Every row of
    // every event of the stroke measures from the same column, so the one
    // written here cannot land across the tail of one already down. One
    // the stroke keeps is down already, wherever it stands, and is not
    // being laid at all.
    const kept =
      grid !== undefined &&
      inBounds(grid, x, p.y) &&
      grid.chars[cellIndex(grid, x, p.y)] === cell.char;
    if (width === 2 && !kept && anchor !== null && Math.abs(x - anchor) % 2 !== 0) continue;

    // And whatever the width, skip the columns the previous glyph on this
    // row already covers, in whichever direction the stroke is travelling.
    const covering = placed.get(p.y);
    if (covering && Math.abs(x - covering.x) < covering.width) continue;

    if (!canPlace(ctx, x, p.y, cell)) continue;

    out.push({ x, y: p.y, cell });
    placed.set(p.y, { x, width });
    // The first wide glyph to land is the one the rest are measured from.
    if (width === 2 && anchor === null) anchor = x;
  }
  return out;
}

/** Where a run left off, for the next event of the same stroke to resume from. */
export function runPhase(
  positions: ReadonlyArray<{ x: number; y: number; cell: Cell }>,
  phase: RunPhase = EMPTY_PHASE,
): RunPhase {
  const placed = new Map(phase.placed);
  let anchor = phase.anchor;
  for (const spot of positions) {
    const width = cellWidth(spot.cell.char);
    placed.set(spot.y, { x: spot.x, width });
    if (width === 2 && anchor === null) anchor = spot.x;
  }
  return { anchor, placed };
}

/** Paint a straight run of cells between two points. */
export function paintLine(
  tx: Transaction,
  ctx: PaintContext,
  from: { x: number; y: number },
  to: { x: number; y: number },
  cell: Cell,
): void {
  paintRun(tx, ctx, linePoints(from.x, from.y, to.x, to.y), () => cell);
}

export function eraseLine(
  tx: Transaction,
  ctx: PaintContext,
  from: { x: number; y: number },
  to: { x: number; y: number },
): void {
  for (const p of linePoints(from.x, from.y, to.x, to.y)) {
    eraseCell(tx, ctx, p.x, p.y);
  }
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.char === b.char && a.fg === b.fg && a.bg === b.bg && attrsOf(a) === attrsOf(b);
}

/**
 * The cells the same as the one at (x, y): the touching run of them, or
 * every one on the layer when the fill is not contiguous.
 * Returned as a list of positions in row-major order.
 *
 * The right half of a wide glyph is not a cell of its own: it is the
 * glyph's, and is the same as the target when its anchor is. Compared
 * as cells, every right half on the layer would match every other, and a
 * fill from one would reach every wide glyph there is. A wide glyph is
 * only reached whole, when both halves may be painted.
 */
function fillRegion(
  ctx: PaintContext,
  grid: Grid,
  x: number,
  y: number,
  options: FillOptions,
): Array<{ x: number; y: number }> {
  const target = getCell(grid, x, y);
  const found: number[] = [];
  const wanted = (px: number, py: number) => {
    const ax = anchorX(grid, px, py);
    return sameCell(getCell(grid, ax, py), target) && canPaintGlyph(ctx, grid, ax, py);
  };

  if (!options.contiguous) {
    for (let py = 0; py < grid.height; py++) {
      for (let px = 0; px < grid.width; px++) {
        if (wanted(px, py)) found.push(py * grid.width + px);
      }
    }
    return found.map((index) => ({ x: index % grid.width, y: Math.floor(index / grid.width) }));
  }

  const seen = new Uint8Array(grid.width * grid.height);
  const stack: number[] = [y * grid.width + x];
  while (stack.length > 0) {
    const index = stack.pop()!;
    if (seen[index] !== 0) continue;
    seen[index] = 1;

    const px = index % grid.width;
    const py = (index - px) / grid.width;
    if (!wanted(px, py)) continue;

    found.push(index);
    if (px > 0) stack.push(index - 1);
    if (px + 1 < grid.width) stack.push(index + 1);
    if (py > 0) stack.push(index - grid.width);
    if (py + 1 < grid.height) stack.push(index + grid.width);
  }

  // Row-major order so the stride logic can step along each row in turn.
  found.sort((a, b) => a - b);
  return found.map((index) => ({ x: index % grid.width, y: Math.floor(index / grid.width) }));
}

/**
 * Where a double-width glyph lands in a filled region.
 *
 * Two things matter, and neither falls out of a plain left-to-right run.
 * The columns are phased on the cell that was clicked rather than on each
 * row's left edge, so the fill lines up with where the pointer went and
 * stays in step from row to row. And a glyph is only placed when both of
 * its columns are inside the region, so a fill never reaches out and
 * overwrites a neighbour that was not part of it.
 */
function wideSpots(
  ctx: PaintContext,
  region: ReadonlyArray<{ x: number; y: number }>,
  anchorColumn: number,
  cell: Cell,
): Array<{ x: number; y: number; cell: Cell }> {
  const out: Array<{ x: number; y: number; cell: Cell }> = [];

  for (let i = 0; i < region.length; i++) {
    const p = region[i]!;
    if (Math.abs((p.x - anchorColumn) % 2) !== 0) continue;
    // The region is in row-major order, so the cell to the right is in it
    // only if it is the next one along. Looking it up by a string key
    // instead was the slowest part of a wide fill on a full-size plate.
    const next = region[i + 1];
    if (next?.y !== p.y || next.x !== p.x + 1) continue;
    if (canPlace(ctx, p.x, p.y, cell)) out.push({ x: p.x, y: p.y, cell });
  }
  return out;
}

/** What a fill from one cell reaches, and what it would write there. */
export interface FillPlan {
  /** Every cell the fill reaches, in row-major order. */
  region: Array<{ x: number; y: number }>;
  /**
   * The cells it writes. Empty when the clicked cell already holds what
   * the brush would put there; fewer than the region when a wide glyph
   * covers two of its columns at a time.
   */
  spots: Array<{ x: number; y: number; cell: Cell }>;
}

/**
 * Work out a fill from (x, y) without making it: the region of cells the
 * same as the clicked one, and the cells written over it. Null when the
 * clicked cell cannot be painted at all.
 *
 * The fill and its hover preview both come from here, so the preview
 * cannot show a region the click would not fill.
 *
 * Sameness is the whole cell, on the active layer's own cells rather than
 * the composite, so fill replaces what you can actually edit. Every cell
 * reached is identical, so the one cell composed from the clicked one is
 * what goes in all of them.
 */
export function planFill(
  ctx: PaintContext,
  x: number,
  y: number,
  fill: Cell | ((existing: Cell) => Cell),
  options: FillOptions = DEFAULT_FILL,
): FillPlan | null {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return null;
  const grid = layer.grid;
  // A click on a wide glyph's right half is a click on the glyph.
  const ax = anchorX(grid, x, y);
  if (!canPaintGlyph(ctx, grid, ax, y)) return null;
  const target = getCell(grid, ax, y);
  const cell = typeof fill === "function" ? fill(target) : fill;

  const region = fillRegion(ctx, grid, ax, y, options);
  if (sameCell(target, cell)) return { region, spots: [] };
  const spots =
    cellWidth(cell.char) === 2
      ? wideSpots(ctx, region, ax, cell)
      : runPositions(ctx, region, () => cell);
  return { region, spots };
}

/**
 * Whether a fill planned from `from` is also the fill from (x, y), so a
 * preview can keep it as the pointer moves rather than flood again.
 *
 * It is when (x, y) is in the region: every cell of a region is the same,
 * so a flood from any of them finds the same region and writes the same
 * cell. Wide glyphs are phased on the clicked column, so for them the
 * column has to be in step with the one the plan was made from as well.
 */
export function fillPlanHolds(
  plan: FillPlan,
  from: { x: number; y: number },
  x: number,
  y: number,
): boolean {
  const wide = plan.spots.length > 0 && cellWidth(plan.spots[0]!.cell.char) === 2;
  if (wide && Math.abs(x - from.x) % 2 !== 0) return false;
  const { region } = plan;
  let lo = 0;
  let hi = region.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const p = region[mid]!;
    if (p.y < y || (p.y === y && p.x < x)) lo = mid + 1;
    else hi = mid;
  }
  const found = region[lo];
  return found !== undefined && found.x === x && found.y === y;
}

/**
 * Fill the cells the same as the one at (x, y) -- by default the touching
 * run of them. Returns how many cells were written.
 */
export function floodFill(
  tx: Transaction,
  ctx: PaintContext,
  x: number,
  y: number,
  fill: Cell | ((existing: Cell) => Cell),
  options: FillOptions = DEFAULT_FILL,
): number {
  const plan = planFill(ctx, x, y, fill, options);
  return plan ? applyFill(tx, ctx, plan) : 0;
}

/**
 * Make a fill already planned. Returns how many cells were written.
 *
 * For a plan held from the press to the release, so a fill on a big plate
 * is worked out once rather than once to show and again to make.
 */
export function applyFill(tx: Transaction, ctx: PaintContext, plan: FillPlan): number {
  let painted = 0;
  for (const spot of plan.spots) {
    if (paintCell(tx, ctx, spot.x, spot.y, spot.cell)) painted++;
  }
  return painted;
}

/** Erase every selected cell on the layer. */
export function eraseSelection(tx: Transaction, ctx: PaintContext, bounds?: Rect): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return 0;
  const area = bounds ?? { x: 0, y: 0, width: layer.grid.width, height: layer.grid.height };
  let erased = 0;
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      if (getCell(layer.grid, x, y).char === WIDE_CONT) continue;
      if (eraseCell(tx, ctx, x, y)) erased++;
    }
  }
  return erased;
}

/**
 * Whether one cell of a stamped block lands, given the mode and what is
 * already at the place it would land on.
 *
 * Pulled out of `stampGrid` so the preview can ask the same question:
 * the block carried by a move drag is drawn from this, which is the only way it and the write
 * that follows cannot disagree about which cells arrive.
 */
export function stampLands(cell: Cell, under: Cell, mode: PasteMode): boolean {
  if (cell.char === WIDE_CONT) return false; // the anchor writes both columns
  if (mode === "transparent" && showsNothing(cell)) return false;
  if (mode === "under" && !isBlank(under)) return false;
  return true;
}

function isBlank(cell: Cell): boolean {
  return isBlankGlyph(cell.char, attrsOf(cell));
}

/**
 * A blank with no background either, which Transparent lets the layer
 * show through, and which a click with the Stamp will not pick up.
 */
export function showsNothing(cell: Cell): boolean {
  return isBlank(cell) && cell.bg === COLOR_INHERIT;
}

/**
 * Stamp a grid onto the layer at an offset.
 *
 * `over` writes every source cell including its blanks, so the stamp lands
 * as a solid rectangle. `transparent` skips blank source cells, plain spaces
 * included. `under` writes only where the destination is blank. A hole,
 * where a lasso left a cell of its box out, is skipped in every mode.
 */
export function stampGrid(
  tx: Transaction,
  ctx: PaintContext,
  source: Grid,
  offsetX: number,
  offsetY: number,
  mode: PasteMode,
): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer) return 0;
  let written = 0;

  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const cell = getCell(source, x, y);
      const dx = offsetX + x;
      const dy = offsetY + y;

      if (isHole(source, x, y)) continue;
      if (!stampLands(cell, getCell(layer.grid, dx, dy), mode)) continue;
      if (paintCell(tx, ctx, dx, dy, cell)) written++;
    }
  }
  return written;
}

/**
 * Turn one attribute on or off across the selected cells of a layer.
 *
 * Sets rather than flips, so a selection that was half bold comes out
 * all bold: the button says what the cells will be, not what to invert.
 * Only the one bit changes -- an italic cell made bold stays italic --
 * and only where there is a grapheme, since an attribute belongs to one.
 * A wide grapheme is restyled once, by its anchor; a selection that
 * clips one of its halves leaves it alone, as painting does.
 *
 * Underline, strikethrough and reverse also cross the empty cells between
 * two characters on a row, as a word processor's do between words: each
 * becomes a space carrying the attribute, in the ink of the character
 * before it so the line stays one colour. Only a gap with selected
 * characters on both sides, and nothing unselected between, is crossed,
 * so the picture under a layer still shows round the text. Turning the
 * attribute off leaves plain spaces, which show nothing and cover nothing.
 */
export function setSelectionAttr(
  tx: Transaction,
  ctx: PaintContext,
  bit: CellAttrs,
  on: boolean,
): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer || !ctx.selection) return 0;

  const { grid } = layer;
  const crosses = on && (bit & ATTRS_MARKING_A_SPACE) !== 0;
  const { x: x0, y: y0, width, height } = ctx.selection.bounds;
  let restyled = 0;
  for (let y = y0; y < y0 + height; y++) {
    // The ink of the last character met in this unbroken run, and the gap since.
    let ink: ColorRef | null = null;
    let gap: number[] = [];
    for (let x = x0; x < x0 + width; x++) {
      if (!selectionContains(ctx.selection, x, y)) {
        ink = null;
        gap = [];
        continue;
      }
      const cell = getCell(grid, x, y);
      if (cell.char === EMPTY) {
        if (ink !== null) gap.push(x);
        continue;
      }
      if (crosses && ink !== null) {
        for (const gx of gap) {
          const bg = getCell(grid, gx, y).bg;
          if (paintCell(tx, ctx, gx, y, { char: " ", fg: ink, bg, attrs: bit })) restyled++;
        }
      }
      gap = [];
      if (cell.char === WIDE_CONT) {
        ink ??= cell.fg;
        continue;
      }
      ink = cell.fg;
      const before = attrsOf(cell);
      const attrs = on ? before | bit : before & ~bit;
      if (attrs === before) continue;
      if (paintCell(tx, ctx, x, y, { ...cell, attrs })) restyled++;
    }
  }
  return restyled;
}

/**
 * Give the selected cells of a layer one colour, as picking a colour with
 * a selection does.
 *
 * A background goes on every selected cell, empty ones too, since an
 * empty cell can hold one; Transparent takes it off. A foreground goes
 * only where there is a grapheme, since on an empty cell it would show
 * nothing. A wide grapheme is recoloured once, by its anchor, and only
 * when both its halves are selected.
 */
export function recolorSelection(
  tx: Transaction,
  ctx: PaintContext,
  role: "fg" | "bg",
  color: ColorRef,
): number {
  const layer = findLayer(ctx.plate, ctx.layerId);
  if (!layer || !ctx.selection) return 0;

  const { x: x0, y: y0, width, height } = ctx.selection.bounds;
  let recolored = 0;
  for (let y = y0; y < y0 + height; y++) {
    for (let x = x0; x < x0 + width; x++) {
      const cell = getCell(layer.grid, x, y);
      if (cell.char === WIDE_CONT) continue;
      if (role === "fg" && cell.char === EMPTY) continue;
      if (cell[role] === color) continue;
      if (paintCell(tx, ctx, x, y, { ...cell, [role]: color })) recolored++;
    }
  }
  return recolored;
}

/**
 * Lift the selected cells of a layer into a standalone grid.
 *
 * A wide grapheme comes with it only when both of its halves are
 * selected, which is what `eraseSelection` takes away too, so a cut or a
 * move never loses one it did not carry. The cells of the bounding box the
 * selection leaves out are holes in the block, so that a lasso's shape is
 * all that lands when it is set down, whatever the paste mode.
 */
export function copySelection(plate: Plate, layerId: LayerId, selection: Selection): Grid {
  const layer = findLayer(plate, layerId);
  if (!layer) return createGrid(0, 0);

  const bounds = selection.bounds;
  const out = copyRegion(layer.grid, bounds.x, bounds.y, bounds.width, bounds.height);
  const taken = (x: number, y: number) => selectionContains(selection, bounds.x + x, bounds.y + y);
  const drop = (i: number) => {
    out.chars[i] = EMPTY;
    out.fg[i] = COLOR_INHERIT;
    out.bg[i] = COLOR_INHERIT;
    out.attrs[i] = ATTR_NONE;
  };

  let holes: Uint8Array | null = null;
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const i = y * out.width + x;
      // A wide grapheme half in and half out goes from both columns at
      // once. Its tail is never the first column, as copyRegion leaves
      // out one cut by either edge of the box.
      if (cellWidth(out.chars[i]!) === 2 && !(taken(x, y) && taken(x + 1, y))) {
        drop(i);
        drop(i + 1);
      }
      if (taken(x, y)) continue;
      drop(i);
      holes ??= new Uint8Array(out.width * out.height);
      holes[i] = 1;
    }
  }
  if (holes) out.holes = holes;
  return out;
}

/** The composited cell under the dropper, used to pick up char and colors. */
export function sampleCell(composited: Grid, x: number, y: number): Cell | null {
  if (!inBounds(composited, x, y)) return null;
  const ax = anchorX(composited, x, y);
  return getCell(composited, ax, y);
}
