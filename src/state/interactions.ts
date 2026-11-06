/**
 * Pointer gestures.
 *
 * Translates press/move/release on a cell into tool behaviour. Kept apart
 * from the React components so the gesture logic is plain functions over a
 * store, and can be tested without a DOM.
 */

import { anchorX, EMPTY, type Grid, getCell, WIDE_CONT } from "@/core/grid";
import type { Transaction } from "@/core/history";
import {
  copySelection,
  eraseCell,
  eraseSelection,
  floodFill,
  type PaintContext,
  paintCell,
  paintRun,
  sampleCell,
  stampGrid,
} from "@/core/paint";
import { activeLayer } from "@/core/plate";
import {
  combineSelection,
  linePoints,
  polygonSelection,
  rectFromPoints,
  rectSelection,
  type SelectionMode,
  selectionContains,
  translateSelection,
} from "@/core/selection";
import type { EditorStore } from "@/state/store";
import type { Point } from "@/state/types";

export interface PointerInfo {
  /** Cell under the pointer; may be outside the canvas. */
  cell: Point;
  /** Pixel position within the canvas element, for panning. */
  px: number;
  py: number;
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  /** Ctrl on Windows and Linux, Command on macOS. */
  accelKey: boolean;
  /** Space held, which pans regardless of the active tool. */
  spaceKey: boolean;
}

function selectionMode(info: PointerInfo): SelectionMode {
  if (info.shiftKey) return "add";
  if (info.altKey) return "subtract";
  return "replace";
}

/** Erase only the cells a floating grid actually covers. */
function clearFloating(tx: Transaction, ctx: PaintContext, floating: Grid, at: Point): void {
  for (let y = 0; y < floating.height; y++) {
    for (let x = 0; x < floating.width; x++) {
      const cell = getCell(floating, x, y);
      if (cell.char === EMPTY || cell.char === WIDE_CONT) continue;
      eraseCell(tx, ctx, at.x + x, at.y + y);
    }
  }
}

/** A paint context that ignores the selection, for writing outside it. */
function unclipped(store: EditorStore): PaintContext {
  return { ...store.context(), selection: null };
}

export function pointerDown(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  const { plate } = state;

  // Space or the middle button pans, whatever tool is selected.
  if (info.spaceKey || info.button === 1) {
    store.set({
      drag: { kind: "pan", from: { x: info.px, y: info.py }, origin: state.viewport },
    });
    return;
  }

  const cell = clampToPlate(info.cell, plate.width, plate.height);
  const erasing = info.button === 2;

  switch (state.tool) {
    case "type": {
      // Clicking the tail of a wide glyph addresses the glyph itself.
      const x = anchorX(activeLayer(plate).grid, cell.x, cell.y);
      store.setCursor(x, cell.y);
      return;
    }

    case "brush":
    case "erase": {
      const eraseTool = state.tool === "erase" ? !erasing : erasing;
      const tx = store.beginStroke();
      const ctx = store.context();

      // Shift extends a stroke from the cursor, like a terminal editor.
      if (info.shiftKey) {
        strokeBetween(store, tx, ctx, state.cursor, cell, eraseTool);
      } else {
        paintAt(store, tx, ctx, cell, eraseTool);
      }
      store.set({ drag: { kind: "paint", last: cell, erasing: eraseTool } });
      store.setCursor(cell.x, cell.y);
      return;
    }

    case "line":
      store.set({ drag: { kind: "line", from: cell, to: cell, erasing } });
      return;

    case "fill": {
      store.edit("Fill", (tx, ctx) => {
        floodFill(tx, ctx, cell.x, cell.y, store.brushCell(store.cellAt(cell.x, cell.y)));
      });
      return;
    }

    case "dropper": {
      const picked = sampleCell(store.composited(), cell.x, cell.y);
      if (!picked) return;
      if (picked.char !== EMPTY) store.setBrushChar(picked.char);
      store.setBrushColor("fg", picked.fg);
      store.setBrushColor("bg", picked.bg);
      return;
    }

    case "select":
    case "lasso": {
      // Dragging from inside the selection moves its contents.
      if (
        state.selection &&
        selectionMode(info) === "replace" &&
        selectionContains(state.selection, cell.x, cell.y)
      ) {
        beginMove(store, cell);
        return;
      }
      store.set(
        state.tool === "select"
          ? { drag: { kind: "marquee", from: cell, to: cell, mode: selectionMode(info) } }
          : { drag: { kind: "lasso", points: [cell], mode: selectionMode(info) } },
      );
      return;
    }

    case "crop":
      store.set({ drag: { kind: "crop", from: cell, to: cell } });
      return;
  }
}

export function pointerMove(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  const { plate } = state;

  // The coordinate readout follows the pointer whether or not a drag is on.
  store.setHover(inPlate(info.cell, plate.width, plate.height) ? info.cell : null);

  const drag = store.getState().drag;
  if (!drag) return;
  const cell = clampToPlate(info.cell, plate.width, plate.height);

  switch (drag.kind) {
    case "pan": {
      store.set({
        viewport: {
          ...drag.origin,
          offsetX: drag.origin.offsetX + (info.px - drag.from.x),
          offsetY: drag.origin.offsetY + (info.py - drag.from.y),
        },
      });
      return;
    }

    case "paint": {
      if (cell.x === drag.last.x && cell.y === drag.last.y) return;
      const tx = store.stroke();
      if (!tx) return;
      // Join to the previous cell so a fast drag leaves no gaps.
      strokeBetween(store, tx, store.context(), drag.last, cell, drag.erasing);
      store.set({ drag: { ...drag, last: cell } });
      return;
    }

    case "line":
    case "crop":
      store.set({ drag: { ...drag, to: cell } });
      return;

    case "marquee": {
      store.set({ drag: { ...drag, to: cell } });
      return;
    }

    case "lasso": {
      const last = drag.points.at(-1);
      if (last && last.x === cell.x && last.y === cell.y) return;
      store.set({ drag: { ...drag, points: [...drag.points, cell] } });
      return;
    }

    case "move": {
      const target = {
        x: drag.at.x + (cell.x - drag.to.x),
        y: drag.at.y + (cell.y - drag.to.y),
      };
      if (target.x === drag.at.x && target.y === drag.at.y) return;

      const tx = store.stroke();
      if (!tx) return;
      const ctx = unclipped(store);
      clearFloating(tx, ctx, drag.floating, drag.at);
      stampGrid(tx, ctx, drag.floating, target.x, target.y, "transparent");

      const dx = target.x - drag.base.bounds.x;
      const dy = target.y - drag.base.bounds.y;
      store.touch({
        drag: { ...drag, to: cell, at: target },
        selection: translateSelection(drag.base, dx, dy),
      });
      return;
    }
  }
}

export function pointerUp(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  const drag = state.drag;
  if (!drag) return;
  const { plate } = state;
  const cell = clampToPlate(info.cell, plate.width, plate.height);

  switch (drag.kind) {
    case "pan":
      store.set({ drag: null });
      return;

    case "paint":
      store.set({ drag: null });
      store.endStroke(drag.erasing ? "Erase" : "Paint");
      return;

    case "move":
      store.set({ drag: null });
      store.endStroke("Move");
      return;

    case "line": {
      store.set({ drag: null });
      store.edit(drag.erasing ? "Erase line" : "Line", (tx, ctx) => {
        strokeBetween(store, tx, ctx, drag.from, cell, drag.erasing);
      });
      return;
    }

    case "marquee": {
      const rect = rectFromPoints(drag.from.x, drag.from.y, cell.x, cell.y);
      const next = rectSelection(rect, plate.width, plate.height);
      store.set({
        drag: null,
        selection: combineSelection(state.selection, next, drag.mode),
      });
      return;
    }

    case "lasso": {
      const next = polygonSelection(drag.points, plate.width, plate.height);
      store.set({
        drag: null,
        selection: combineSelection(state.selection, next, drag.mode),
      });
      return;
    }

    case "crop":
      // The rectangle stays up so it can be adjusted, then confirmed.
      store.set({ drag: { ...drag, to: cell } });
      return;
  }
}

/** Confirm a pending crop rectangle. */
export function commitCrop(store: EditorStore): boolean {
  const drag = store.getState().drag;
  if (drag?.kind !== "crop") return false;
  store.set({ drag: null });
  store.crop(rectFromPoints(drag.from.x, drag.from.y, drag.to.x, drag.to.y));
  return true;
}

export function cancelDrag(store: EditorStore): void {
  if (!store.getState().drag) return;
  store.cancelStroke();
  store.set({ drag: null });
}

function beginMove(store: EditorStore, cell: Point): void {
  const state = store.getState();
  const selection = state.selection!;
  const floating = copySelection(state.plate, state.plate.activeLayerId, selection);

  const tx = store.beginStroke();
  // Lift the cells out, leaving the hole a move is expected to leave.
  eraseSelection(tx, store.context(), selection.bounds);
  stampGrid(tx, unclipped(store), floating, selection.bounds.x, selection.bounds.y, "transparent");

  store.set({
    drag: {
      kind: "move",
      from: cell,
      to: cell,
      floating,
      at: { x: selection.bounds.x, y: selection.bounds.y },
      base: selection,
    },
  });
}

function paintAt(
  store: EditorStore,
  tx: Transaction,
  ctx: PaintContext,
  cell: Point,
  erasing: boolean,
): void {
  if (erasing) eraseCell(tx, ctx, cell.x, cell.y);
  else paintCell(tx, ctx, cell.x, cell.y, store.brushCell(store.cellAt(cell.x, cell.y)));
}

function strokeBetween(
  store: EditorStore,
  tx: Transaction,
  ctx: PaintContext,
  from: Point,
  to: Point,
  erasing: boolean,
): void {
  const points = linePoints(from.x, from.y, to.x, to.y);
  if (erasing) {
    for (const p of points) eraseCell(tx, ctx, p.x, p.y);
    return;
  }
  // Each cell takes the brush composed against whatever is already there,
  // so a recolour stroke keeps the characters it passes over. paintRun
  // steps over the second column of a double-width glyph.
  paintRun(tx, ctx, points, (x, y) => store.brushCell(store.cellAt(x, y)));
}

function inPlate(point: Point, width: number, height: number): boolean {
  return point.x >= 0 && point.y >= 0 && point.x < width && point.y < height;
}

function clampToPlate(point: Point, width: number, height: number): Point {
  return {
    x: Math.max(0, Math.min(width - 1, point.x)),
    y: Math.max(0, Math.min(height - 1, point.y)),
  };
}
