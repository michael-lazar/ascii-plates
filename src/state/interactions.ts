/**
 * Pointer gestures.
 *
 * Translates press/move/release on a cell into tool behaviour. Kept apart
 * from the React components so the gesture logic is plain functions over a
 * store, and can be tested without a DOM.
 */

import type { Rect } from "@/core/border";
import {
  cropChangesCanvas,
  cropGripAt,
  cropView,
  fullFrame,
  minCropSize,
  moveCropFrame,
} from "@/core/crop";
import { anchorX, attrsOf, cellWidth, EMPTY, getCell } from "@/core/grid";
import type { Transaction } from "@/core/history";
import { lineCells, SINGLE_CELL } from "@/core/nib";
import {
  applyFill,
  EMPTY_PHASE,
  eraseCell,
  eraseCellParts,
  fillPlanHolds,
  type PaintContext,
  paintCell,
  paintRun,
  planFill,
  type RunPhase,
  runPhase,
  runPositions,
  sampleCell,
  stampGrid,
} from "@/core/paint";
import { activeLayer } from "@/core/plate";
import { dragReference } from "@/core/reference";
import {
  combineSelection,
  polygonSelection,
  rectFromPoints,
  rectSelection,
  type SelectionMode,
  selectionContains,
} from "@/core/selection";
import { shapeRect, shapeStrokePoints } from "@/core/shapes";
import { type Spline, type SplineGrip, splineAt, viewToCell } from "@/core/spline";
import { type CellMetrics, type GridView, gridView, type Viewport } from "@/render/metrics";
import type { EditorStore } from "@/state/store";
import {
  draftCanFinish,
  type EditorState,
  fillBasis,
  marqueeIsClick,
  type Point,
  sameFillBasis,
  stampHold,
  type ToolId,
  toolNib,
} from "@/state/types";

export interface PointerInfo {
  /** Cell under the pointer; may be outside the canvas. */
  cell: Point;
  /** Pixel position within the canvas element, for panning. */
  px: number;
  py: number;
  /**
   * The button pressed, numbered as the DOM numbers them: 0 the left, 1
   * the middle, 2 the right -- or a pen turned over to its eraser end,
   * which erases as the right button does -- and 3 and 4 Back and
   * Forward, which the canvas leaves alone.
   */
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  /** Ctrl on Windows and Linux, Command on macOS. */
  accelKey: boolean;
  /** Space held, which pans regardless of the active tool. */
  spaceKey: boolean;
  /**
   * How big a cell is on screen, which two gestures need in pixels: a
   * shape squared against the aspect, and the crop frame's handles, which
   * are chrome rather than cells and so are hit where they are drawn.
   */
  metrics: CellMetrics;
}

/**
 * Shift or Alt pressed or let go with the pointer still: a shape being
 * dragged takes it at once, so it does not change under the release.
 */
export function holdShapeKeys(store: EditorStore, keys: { shift: boolean; alt: boolean }): void {
  const { drag } = store.getState();
  if (drag?.kind !== "shape") return;
  if (drag.square === keys.shift && drag.centered === keys.alt) return;
  store.set({ drag: { ...drag, square: keys.shift, centered: keys.alt } });
}

/** A cell's width over its height, so a shape can be squared on screen. */
function cellAspect(info: PointerInfo): number {
  return info.metrics.cellWidth / info.metrics.cellHeight;
}

/**
 * How far outside the plate a drag may reach, in cells.
 *
 * A shape larger than the canvas is a reasonable thing to draw -- an arc
 * across a plate is a slice of a circle much bigger than it -- and a crop
 * frame outside the canvas is the canvas with room added on that side. So
 * neither is pinned to the edge the way a selection is. Both are pinned to
 * something, though: a pointer dragged onto a second monitor should not
 * describe a rectangle the size of a county.
 */
const DRAG_REACH = 512;

function selectionMode(info: PointerInfo): SelectionMode {
  if (info.shiftKey) return "add";
  if (info.altKey) return "subtract";
  return "replace";
}

/**
 * Whether a press here would take hold of the selection and move it: a
 * plain press, with a selecting tool, inside what is selected. The canvas
 * asks the same question of a hover, to show the pointer that says so.
 */
export function grabsSelection(state: EditorState, info: PointerInfo): boolean {
  if (info.spaceKey || info.button === 1) return false;
  if (state.tool !== "select" && state.tool !== "lasso") return false;
  if (selectionMode(info) !== "replace") return false;
  // A block in hand is taken hold of by its own outline, which goes on
  // past the plate's edges: the part hanging off is drawn, so it can be
  // grabbed, and so can a block carried wholly off.
  const { floating } = state;
  if (floating) {
    return selectionContains(
      floating.shape,
      info.cell.x - floating.at.x,
      info.cell.y - floating.at.y,
    );
  }
  // Where the pointer really is: held to the plate, a press out beside it
  // took hold of a selection running along that edge.
  if (state.selection === null) return false;
  return selectionContains(state.selection, info.cell.x, info.cell.y);
}

/**
 * A press that is not about the held block sets it down first.
 *
 * Whatever this press is about to do -- open a new marquee, lay a stroke,
 * flood a region -- it is not the move that is still in hand, and
 * everything that writes to the plate needs the block to be part of the
 * plate first. Panning is the exception: it moves the window rather than
 * the artwork, which is the same reason a selection survives it.
 */
function settleFloating(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  if (!state.floating) return;
  if (info.spaceKey || info.button === 1 || state.tool === "pan") return;

  if (!grabsSelection(state, info)) store.commitFloating();
}

export function pointerDown(store: EditorStore, info: PointerInfo): void {
  // Back and Forward are for going somewhere else. Taken as the left
  // button, as they once were, a thumb reaching for one painted a cell or
  // set down a block in hand.
  if (info.button === 3 || info.button === 4) return;
  // The right button is the other half of a tool that draws: it erases.
  // The tools that only look, select or arrange have no other half, so
  // with them it does nothing at all, not even setting down a block in
  // hand. It used to do what the left button does, which no editor does
  // on purpose: pixel editors give it a second colour, and the rest a
  // menu.
  if (info.button === 2 && RIGHT_DOES_NOTHING.has(store.getState().tool)) return;
  // Cells the Stamp cut out go down where they are held, under the
  // pointer, and only a click puts them there: any other press leaves
  // them in hand. Panning still pans.
  const held = store.getState();
  if (held.tool === "stamp" && held.floating?.stamp && !info.spaceKey && info.button !== 1) {
    if (info.button === 0) store.placeStampCut(info.cell);
    return;
  }
  settleFloating(store, info);
  const state = store.getState();
  const { plate } = state;

  // Space or the middle button pans, whatever tool is selected.
  if (info.spaceKey || info.button === 1) {
    store.set({
      drag: { kind: "pan", last: { x: info.px, y: info.py } },
    });
    return;
  }

  // A press on the canvas puts the hand back in charge, so a text cursor
  // the keys brought out under another tool goes away again. A pan is
  // only looking, and leaves it.
  if (state.cursorShown) store.set({ cursorShown: false });

  const cell = clampToPlate(info.cell, plate.width, plate.height);
  // Where the pointer really is, which the painting tools go by: a press
  // beside the plate paints nothing, rather than the nearest cell on its
  // edge, and a stroke starts on the plate where the drag crosses onto it.
  const reach = clampToReach(info.cell, plate.width, plate.height);
  const onPlate = inPlate(info.cell, plate.width, plate.height);
  const erasing = info.button === 2;

  // Alt with a tool that paints picks up the cell instead, as the Dropper.
  if (info.altKey && info.button === 0 && PICKS_WITH_ALT.has(state.tool)) {
    if (onPlate) pickUp(store, cell);
    return;
  }

  // The Stamp picks up or lays its block; its right button erases, as
  // every tool that draws does, below.
  if (state.tool === "stamp" && !erasing) {
    stampPress(store, info, cell, onPlate);
    return;
  }

  // A hidden or locked layer takes nothing, and the status bar says why.
  if ((PICKS_WITH_ALT.has(state.tool) || state.tool === "stamp") && !store.canWriteLayer()) return;

  switch (state.tool) {
    case "type": {
      // Clicking the tail of a wide glyph addresses the glyph itself.
      const x = anchorX(activeLayer(plate).grid, cell.x, cell.y);
      store.setCursor(x, cell.y);
      // Held and dragged, this becomes a selection instead. Nothing is
      // drawn for the press itself, so a plain click looks like a click.
      store.set({ drag: { kind: "typePress", from: cell } });
      return;
    }

    case "brush":
    case "erase":
    case "stamp": {
      const eraseTool = state.tool === "erase" ? !erasing : erasing;
      const tx = store.beginStroke();
      const ctx = store.context();

      // Shift carries a straight stroke on from where the last one ended,
      // as a click and a Shift-click do in every paint program.
      const from = info.shiftKey && store.strokeEnd ? store.strokeEnd : reach;
      const phase = strokeBetween(store, tx, ctx, from, reach, eraseTool, EMPTY_PHASE);
      store.strokeWrote({ drag: { kind: "paint", last: reach, erasing: eraseTool, phase } });
      if (onPlate) store.setCursor(cell.x, cell.y);
      return;
    }

    case "line":
      store.set({ drag: { kind: "line", from: reach, to: reach, erasing } });
      return;

    case "box":
    case "ellipse": {
      // The two tool ids are the two shape kinds, so the tool is the shape.
      // The corners are not pinned to the plate: a shape may be bigger than
      // the canvas, and only the part that lands on it is written.
      const corner = clampToReach(info.cell, plate.width, plate.height);
      store.set({
        drag: {
          kind: "shape",
          shape: state.tool,
          from: corner,
          to: corner,
          square: info.shiftKey,
          centered: info.altKey,
          aspect: cellAspect(info),
          erasing,
        },
      });
      return;
    }

    case "fill": {
      // Nothing yet: the region is shown while the press lasts, and the
      // fill lands on release, so a fill that would reach further than
      // meant can be slid off and let go.
      if (!onPlate) return;
      const plan = planFill(
        store.context(),
        cell.x,
        cell.y,
        (existing) => store.brushCell(existing),
        {
          contiguous: state.fillContiguous,
        },
      );
      store.set({
        drag: { kind: "fill", from: cell, plan, inside: plan !== null, basis: fillBasis(state) },
      });
      return;
    }

    case "dropper": {
      if (onPlate) pickUp(store, cell);
      return;
    }

    case "select":
    case "lasso": {
      // Dragging from inside the selection moves its contents -- or moves
      // them again, where a block is already in hand.
      if (grabsSelection(state, info)) {
        // Where the pointer really is, as the drag goes by.
        beginMove(store, info.cell);
        return;
      }
      const mode = selectionMode(info);
      // Kept on the drag, so a marquee abandoned with Escape can put back
      // the selection that dropped out from under it.
      const before = state.selection;
      // The old selection stays until the press leaves its cell: a click
      // goes back to typing on release, and dropping it on the press left
      // the selection's commands greyed out for as long as the button was
      // held.
      store.set({
        drag:
          state.tool === "select"
            ? { kind: "marquee", from: cell, to: cell, mode, strayed: false, before }
            : { kind: "lasso", points: [cell], mode, before },
      });
      return;
    }

    case "spline": {
      splinePress(store, info);
      return;
    }

    case "crop": {
      // The frame is taken hold of in pixels rather than in cells: a
      // handle is chrome, the same size at every zoom, so the cell it
      // happens to sit on says nothing about whether it was hit.
      const before = state.crop ?? fullFrame(plate.width, plate.height);
      const grip = cropGripAt(before, info.px, info.py, cropView(info.metrics, state.viewport));
      // Out past the frame there is nothing to take hold of, and the press
      // does not land. It used to throw the frame away and drag a fresh
      // one out from under the pointer, which is a jarring amount to lose
      // to a click that merely missed.
      if (grip === null) return;
      const corner = clampToReach(info.cell, plate.width, plate.height);
      store.set({
        crop: before,
        drag: { kind: "crop", grip, origin: before, before, from: corner },
      });
      return;
    }

    case "reference": {
      // Taken hold of the way the crop frame is, in pixels: a handle is
      // chrome, the same size at every zoom. A press off the picture, or
      // with no picture at all, takes hold of nothing.
      const origin = store.referenceFrame();
      if (!origin || !state.prefs.showReference) return;
      const view = gridView(info.metrics, state.viewport);
      const grip = cropGripAt(origin, info.px, info.py, view);
      if (grip === null) return;
      store.set({
        drag: { kind: "reference", grip, origin, from: viewToCell(info.px, info.py, view) },
      });
      return;
    }

    case "pan":
      store.set({
        drag: { kind: "pan", last: { x: info.px, y: info.py } },
      });
      return;
  }
}

export function pointerMove(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  const { plate } = state;

  // The coordinate readout follows the pointer whether or not a drag is on.
  store.setHover(inPlate(info.cell, plate.width, plate.height) ? info.cell : null);
  // And the guides follow it to the pixel, which is what the path
  // trailing the pointer and the handle under it are drawn from.
  if (state.tool === "spline") store.setSplinePointer(splineTrail(state, info));

  // Cells the Stamp cut out follow the pointer, held by their middle.
  const { floating } = store.getState();
  if (state.tool === "stamp" && floating?.stamp) {
    const hold = stampHold(floating.grid.width, floating.grid.height);
    store.carryFloating({ x: info.cell.x - hold.x, y: info.cell.y - hold.y });
  }

  const drag = store.getState().drag;
  if (!drag) return;
  const cell = clampToPlate(info.cell, plate.width, plate.height);
  const reach = clampToReach(info.cell, plate.width, plate.height);

  switch (drag.kind) {
    case "fill": {
      const inside =
        drag.plan !== null &&
        inPlate(info.cell, plate.width, plate.height) &&
        ((info.cell.x === drag.from.x && info.cell.y === drag.from.y) ||
          fillPlanHolds(drag.plan, drag.from, info.cell.x, info.cell.y));
      if (inside !== drag.inside) store.set({ drag: { ...drag, inside } });
      return;
    }

    case "stampGrab": {
      // Until it leaves the cell it was pressed on, it takes that glyph
      // whole; from then on, exactly the box it is dragged over.
      const strayed = drag.strayed || cell.x !== drag.from.x || cell.y !== drag.from.y;
      if (!strayed) return;
      const rect = rectFromPoints(drag.from.x, drag.from.y, cell.x, cell.y);
      store.set({ drag: { ...drag, strayed, rect } });
      return;
    }

    case "stamp": {
      const stamp = state.stamp;
      const tx = store.stroke();
      if (!stamp || !tx) return;
      // The slot on the lattice the pointer is in, counted in blocks from
      // the first one: a drag tiles the block rather than smearing it.
      const slot = {
        x: Math.floor((info.cell.x - drag.origin.x) / stamp.width),
        y: Math.floor((info.cell.y - drag.origin.y) / stamp.height),
      };
      if (slot.x === drag.slot.x && slot.y === drag.slot.y) return;
      // Every slot between, so a fast drag leaves no gaps.
      for (const step of lineCells(drag.slot, slot, undefined, SINGLE_CELL).slice(1)) {
        stampGrid(
          tx,
          store.context(),
          stamp,
          drag.origin.x + step.x * stamp.width,
          drag.origin.y + step.y * stamp.height,
          state.prefs.pasteMode,
        );
      }
      store.strokeWrote({ drag: { ...drag, slot } });
      return;
    }

    case "typePress": {
      // Moving off the pressed cell means a selection was wanted.
      if (cell.x === drag.from.x && cell.y === drag.from.y) return;
      store.set({
        tool: "select",
        selection: null,
        drag: {
          kind: "marquee",
          from: drag.from,
          to: cell,
          mode: "replace",
          strayed: true,
          before: null,
        },
      });
      return;
    }

    case "pan": {
      // By how far the pointer went since the last event, on the view as
      // it now stands: a wheel or pinch zoom taken mid-pan is kept, where
      // a pan measured from the view at the press would undo it.
      const { viewport } = store.getState();
      store.set({
        viewport: {
          ...viewport,
          offsetX: viewport.offsetX + (info.px - drag.last.x),
          offsetY: viewport.offsetY + (info.py - drag.last.y),
        },
        drag: { ...drag, last: { x: info.px, y: info.py } },
      });
      return;
    }

    case "paint": {
      if (reach.x === drag.last.x && reach.y === drag.last.y) return;
      const tx = store.stroke();
      if (!tx) return;
      // Join to the previous cell so a fast drag leaves no gaps, carrying
      // the phase so a wide glyph is not re-anchored one column along --
      // which would detach the one just placed and unpick the trail.
      const phase = strokeBetween(
        store,
        tx,
        store.context(),
        drag.last,
        reach,
        drag.erasing,
        drag.phase,
      );
      store.strokeWrote({ drag: { ...drag, last: reach, phase } });
      return;
    }

    case "line":
      store.set({ drag: { ...drag, ...lineEnd(drag.from, reach, info) } });
      return;

    case "crop": {
      // The frame moves; the drag does not. Measured from the frame as it
      // was when the press landed, so a drag that doubles back lands
      // exactly where it started.
      const corner = clampToReach(info.cell, plate.width, plate.height);
      store.set({
        crop: moveCropFrame(
          drag.origin,
          drag.grip,
          corner.x - drag.from.x,
          corner.y - drag.from.y,
          info.shiftKey,
          minCropSize(plate),
        ),
      });
      return;
    }

    case "reference": {
      // In fractional cells, measured from the press, so a drag that
      // doubles back puts the picture exactly where it was.
      const at = viewToCell(info.px, info.py, gridView(info.metrics, state.viewport));
      store.moveReference(
        dragReference(drag.origin, drag.grip, at.x - drag.from.x, at.y - drag.from.y, {
          keepRatio: info.shiftKey,
          fromCentre: info.altKey,
        }),
      );
      return;
    }

    case "spline": {
      const to = splineTarget(info, state.viewport);
      const dx = to.x - drag.from.x;
      const dy = to.y - drag.from.y;
      if (drag.grip.kind === "point") {
        // A point just placed swings about the one before it, as the
        // stretch between them is what Shift is lining up.
        if (drag.anchor) {
          const at = info.shiftKey ? snapAngle(drag.anchor, to, info.metrics) : to;
          store.dragSplinePoint(drag.id, drag.grip.index, at);
          return;
        }
        const origin = drag.origin[drag.grip.index];
        if (!origin) return;
        store.dragSplinePoint(
          drag.id,
          drag.grip.index,
          constrain(origin, dx, dy, info.shiftKey, info.metrics),
        );
        return;
      }
      // The curve itself was grabbed, so the whole guide travels.
      const held = constrain({ x: 0, y: 0 }, dx, dy, info.shiftKey, info.metrics);
      store.dragSpline(drag.id, drag.origin, held.x, held.y);
      return;
    }

    case "shape":
      store.set({
        drag: {
          ...drag,
          to: clampToReach(info.cell, plate.width, plate.height),
          square: info.shiftKey,
          centered: info.altKey,
        },
      });
      return;

    case "marquee": {
      const strayed = drag.strayed || cell.x !== drag.from.x || cell.y !== drag.from.y;
      store.set({
        drag: { ...drag, to: cell, strayed },
        // Once it is a drag, a replacing one has decided the old selection
        // is gone, so it goes now rather than on release: leaving its ants
        // crawling under the one being dragged reads as two selections.
        ...(strayed && drag.mode === "replace" ? { selection: null } : {}),
      });
      return;
    }

    case "lasso": {
      const last = drag.points.at(-1);
      if (last && last.x === cell.x && last.y === cell.y) return;
      store.set({
        drag: { ...drag, points: [...drag.points, cell] },
        // The same as the marquee, at the trace's first step.
        ...(drag.mode === "replace" ? { selection: null } : {}),
      });
      return;
    }

    case "move": {
      const floating = state.floating;
      if (!floating) return;
      // The pointer as it is, not held to the plate: the block goes
      // wherever it is carried, wholly off the plate too. Held to the
      // plate, the block stopped when the pointer reached the edge, so
      // how far it would go off depended on where it had been grabbed.
      const at = info.cell;
      if (!drag.strayed && (at.x !== drag.from.x || at.y !== drag.from.y)) {
        store.set({ drag: { ...drag, strayed: true } });
      }
      // Only the held block moves. Nothing is written to the layer until
      // the move is committed, however far it is carried first; what is
      // off the plate then is lost, in a step that undoes.
      store.carryFloating({
        x: drag.origin.x + (at.x - drag.from.x),
        y: drag.origin.y + (at.y - drag.from.y),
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

    case "fill": {
      store.set({ drag: null });
      if (!drag.inside) return;
      const { from } = drag;
      const filled = store.edit("Fill", (tx, ctx) => {
        // The plan the press made, unless something it was made from has
        // changed since: working it out again doubled the wait for a fill
        // on a big plate.
        const now = store.getState();
        const plan =
          drag.plan && sameFillBasis(drag.basis, fillBasis(now))
            ? drag.plan
            : planFill(ctx, from.x, from.y, (existing) => store.brushCell(existing), {
                contiguous: now.fillContiguous,
              });
        if (plan) applyFill(tx, ctx, plan);
      });
      if (filled) store.noteBrushPlaced();
      return;
    }

    case "paint":
    case "stamp":
      store.finishStroke();
      return;

    case "stampGrab":
      store.set({ drag: null });
      store.grabStamp(drag.rect, drag.cut, info.cell, !drag.strayed);
      return;

    case "move": {
      store.set({ drag: null });
      const floating = state.floating;
      if (!floating) return;

      // A first press that never moved is a click, not a drag: put the
      // cells straight back and go back to typing. Both halves matter --
      // this grab never left its cell, and the block is still where it
      // was lifted from -- or carrying a block home and letting go would
      // throw the whole move away. Never left, rather than ended where it
      // began: a block carried off and brought back was dragged.
      const stillHome = floating.at.x === floating.home.x && floating.at.y === floating.home.y;
      if (stillHome && !drag.strayed) {
        // A pasted block has no home to go back to, so a click on it sets
        // it down where it is instead of throwing it away.
        if (floating.pasted) store.commitFloating();
        else store.cancelFloating();
        returnToTyping(store, cell);
      }
      return;
    }

    case "line": {
      store.set({ drag: null });
      const end = lineEnd(drag.from, clampToReach(info.cell, plate.width, plate.height), info);
      const drawn = store.edit(
        drag.erasing ? "Erase line" : store.strokeLabel("Line"),
        (tx, ctx) => {
          strokeBetween(store, tx, ctx, drag.from, end.to, drag.erasing, EMPTY_PHASE, end.run);
        },
      );
      if (drawn && !drag.erasing) store.noteBrushPlaced();
      return;
    }

    case "shape": {
      store.set({ drag: null });
      const corner = clampToReach(info.cell, plate.width, plate.height);
      const span = drag.erasing ? 1 : store.brushSpan();
      const rect = shapeRect(
        drag.from,
        corner,
        { square: info.shiftKey, centered: info.altKey },
        drag.aspect,
        span,
      );
      const points = shapeStrokePoints(
        drag.shape,
        state.shapeStyle,
        rect,
        toolNib(drag.shape, state.nib),
        plateRect(plate),
        span,
      );
      const name = drag.shape === "box" ? "Box" : "Ellipse";
      const label = drag.erasing ? `Erase ${name.toLowerCase()}` : store.strokeLabel(name);
      const drawn = store.edit(label, (tx, ctx) => {
        if (drag.erasing) {
          for (const p of points) eraseCell(tx, ctx, p.x, p.y);
          return;
        }
        paintRun(tx, ctx, points, (x, y) => store.brushCell(store.cellAt(x, y)));
      });
      if (drawn && !drag.erasing) store.noteBrushPlaced();
      return;
    }

    case "typePress":
      store.set({ drag: null });
      return;

    case "marquee": {
      if (marqueeIsClick(drag) && isBareClick(drag.mode, drag.from, cell)) {
        returnToTyping(store, cell);
        return;
      }
      const rect = rectFromPoints(drag.from.x, drag.from.y, cell.x, cell.y);
      const next = rectSelection(rect, plate.width, plate.height);
      store.set({
        drag: null,
        selection: combineSelection(state.selection, next, drag.mode),
      });
      return;
    }

    case "lasso": {
      const start = drag.points[0];
      if (start && isBareClick(drag.mode, start, cell) && drag.points.length === 1) {
        returnToTyping(store, cell);
        return;
      }
      const next = polygonSelection(drag.points, plate.width, plate.height);
      store.set({
        drag: null,
        selection: combineSelection(state.selection, next, drag.mode),
      });
      return;
    }

    case "spline":
      store.finishStroke();
      return;

    case "crop":
      // Nothing to settle: every crop grip has been moving the frame as it
      // went, and the frame it leaves behind is the frame.
      store.set({ drag: null });
      return;

    case "reference":
      // Nor here: the picture has been moving as it went, and it is not on
      // the history, so there is no step to close.
      store.set({ drag: null });
      return;
  }
}

/**
 * Where a press landed, in fractional cells.
 *
 * Fractional because a guide does not sit on the grid -- a curve through
 * cell centres is a curve nobody drew.
 */
function splineTarget(info: PointerInfo, viewport: Viewport): Point {
  return viewToCell(info.px, info.py, gridView(info.metrics, viewport));
}

/**
 * Where the stretch trailing the pointer ends: where the next press would
 * put a point, snapped as that press would snap it.
 */
function splineTrail(state: EditorState, info: PointerInfo): Point {
  const at = splineTarget(info, state.viewport);
  const last = state.draft?.points.at(-1);
  return info.shiftKey && last && !state.drag ? snapAngle(last, at, info.metrics) : at;
}

/** The steps a Shift-held spline snaps to, on screen. */
const SPLINE_ANGLE_STEP = Math.PI / 12;

/**
 * Where `to` lands with Shift held: on the nearest line through `from` at a
 * multiple of 15 degrees, as far along it as the pointer has come.
 *
 * Measured on screen, where a cell is about twice as tall as it is wide,
 * because a guide is traced over a picture by eye; the angles a grid draws
 * cleanly are the Line tool's business.
 */
function snapAngle(from: Point, to: Point, metrics: CellMetrics): Point {
  const { cellWidth: cw, cellHeight: ch } = metrics;
  const dx = (to.x - from.x) * cw;
  const dy = (to.y - from.y) * ch;
  const angle = Math.round(Math.atan2(dy, dx) / SPLINE_ANGLE_STEP) * SPLINE_ANGLE_STEP;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const along = dx * cos + dy * sin;
  return { x: from.x + (along * cos) / cw, y: from.y + (along * sin) / ch };
}

/** Shift holds a drag to the 15-degree step nearest the way it set out. */
function constrain(
  origin: Point,
  dx: number,
  dy: number,
  shift: boolean,
  metrics: CellMetrics,
): Point {
  const to = { x: origin.x + dx, y: origin.y + dy };
  return shift ? snapAngle(origin, to, metrics) : to;
}

/**
 * A press with the Spline tool in hand.
 *
 * Three rules, and the whole table falls out of them. Press-and-drag
 * always places and then adjusts, so a point is held by the pointer until
 * release whether it is new or was already there. Alt is the structural
 * modifier, as it is in the selection tools: it adds a point where there
 * is none and takes one away where there is one. And a press on nothing
 * starts a path, because that is the only thing it could mean.
 */
function splinePress(store: EditorStore, info: PointerInfo): void {
  const state = store.getState();
  const view = gridView(info.metrics, state.viewport);
  const at = splineTarget(info, state.viewport);
  // So the path trails the pointer from the press rather than from the
  // first move after it.
  store.setSplinePointer(at);

  // A path in hand takes every press until it is finished.
  const draft = state.draft;
  if (draft) {
    // Back on the first point: a last point lands exactly on it, which
    // closes the path, and that finishes it.
    const first = draft.points[0];
    if (first && draft.points.length >= 3 && pointGrip(draft, info, view) === 0) {
      store.appendDraftPoint(first);
      store.finishDraft();
      return;
    }
    const anchor = draft.points.at(-1);
    const placed = info.shiftKey && anchor ? snapAngle(anchor, at, info.metrics) : at;
    const index = store.appendDraftPoint(placed);
    beginSplineDrag(store, draft.id, { kind: "point", index }, placed, "", anchor);
    return;
  }

  const grab = splineAt(state.plate.splines, info.px, info.py, view);

  if (info.altKey) {
    if (!grab) return;
    if (grab.grip.kind === "point") {
      store.deleteSplinePoint(grab.id, grab.grip.index);
      return;
    }
    // A press on the curve with alt held puts a point there, and carries
    // it: inserting one and then having to find it again to move it is
    // two gestures for what is plainly one.
    store.beginSplineEdit();
    store.insertSplinePoint(grab.id, grab.grip.index, at);
    beginSplineDrag(store, grab.id, { kind: "point", index: grab.grip.index }, at, "Add point");
    return;
  }

  if (!grab) {
    const id = store.startDraft(at);
    beginSplineDrag(store, id, { kind: "point", index: 0 }, at, "");
    return;
  }

  store.selectSpline(grab.id, grab.grip.kind === "point" ? grab.grip.index : null);
  store.beginSplineEdit();
  beginSplineDrag(
    store,
    grab.id,
    grab.grip,
    at,
    grab.grip.kind === "point" ? "Move point" : "Move spline",
  );
}

/**
 * A double-click with the Spline tool in hand: mid-path, it ends the path.
 *
 * The gesture every pen tool ends one with, and the only way to stop
 * drawing without reaching for a key.
 */
export function splineDoubleClick(store: EditorStore): void {
  const state = store.getState();
  if (state.tool !== "spline" || !state.draft) return;
  // The two presses of the pair each placed a point, one on top of the
  // other, so the second comes back off before the path lands. With only
  // one point left there is no line yet, and the path stays in hand.
  store.popDraftPoint();
  if (draftCanFinish(store.getState().draft)) store.finishDraft();
}

/** Which control point of a guide a press landed on, or null. */
function pointGrip(spline: Spline, info: PointerInfo, view: GridView): number | null {
  const grab = splineAt([spline], info.px, info.py, view);
  return grab?.grip.kind === "point" ? grab.grip.index : null;
}

/**
 * Open the drag, carrying the points as they stand.
 *
 * From the points the press found rather than from the ones in front of
 * it at each move, so a drag that doubles back lands exactly where it
 * started -- the same reason the crop frame carries an origin.
 */
function beginSplineDrag(
  store: EditorStore,
  id: string,
  grip: SplineGrip,
  from: Point,
  label: string,
  anchor?: Point,
): void {
  const spline =
    store.getState().draft?.id === id
      ? store.getState().draft
      : store.getState().plate.splines.find((s) => s.id === id);
  if (!spline) return;
  const origin: Point[] = spline.points.map((p) => ({ ...p }));
  store.set({
    drag: { kind: "spline", id, grip, from, origin, label, ...(anchor ? { anchor } : {}) },
  });
}

/**
 * True when a selection gesture never left the cell it started on.
 *
 * Only for a plain press: holding shift or alt is a deliberate add or
 * subtract, and a click with one of those held should still do that.
 */
function isBareClick(mode: SelectionMode, from: Point, to: Point): boolean {
  return mode === "replace" && from.x === to.x && from.y === to.y;
}

/**
 * Drop the selection and go back to typing at the clicked cell.
 *
 * Clicking without dragging reads as "put the cursor here", so the editor
 * follows the intent rather than leaving a selection tool armed.
 */
function returnToTyping(store: EditorStore, cell: Point): void {
  const grid = activeLayer(store.getState().plate).grid;
  store.set({ drag: null, selection: null, tool: "type" });
  store.setCursor(anchorX(grid, cell.x, cell.y), cell.y);
}

/**
 * Cut the canvas to the crop frame.
 *
 * Reports whether there was anything to do, so Enter can fall through to
 * what it otherwise means. A frame sitting exactly on the plate's edges is
 * nothing to do: letting it through would push an undo step that changed
 * nothing.
 */
export function commitCrop(store: EditorStore): boolean {
  const { crop, plate } = store.getState();
  if (!crop || !cropChangesCanvas(crop, plate.width, plate.height)) return false;
  store.set({ drag: null });
  store.crop(crop);
  return true;
}

export function cancelDrag(store: EditorStore): void {
  const drag = store.getState().drag;
  if (!drag) return;
  store.cancelStroke();
  // A crop drag has been moving the frame as it went, so backing out of
  // one means putting the frame back where the press found it.
  if (drag.kind === "spline") store.cancelSplineEdit();
  // The picture has been moving too, so it goes back where it was taken.
  if (drag.kind === "reference") store.moveReference(drag.origin);
  // A replacing marquee or lasso let the old selection go on the press,
  // and backing out of the drag is backing out of that too.
  const undone =
    drag.kind === "crop"
      ? { crop: drag.before }
      : drag.kind === "marquee" || drag.kind === "lasso"
        ? { selection: drag.before }
        : {};
  store.set({ drag: null, ...undone });
}

/**
 * Lift the selection off the layer so it can be dragged.
 *
 * The cells are cut out once, here, and from then on they travel as a
 * preview drawn over the scene. Nothing is written back until the drag
 * ends -- writing on every move would stamp the floating cells into
 * everything the pointer crossed on the way.
 */
/**
 * Take hold of the selected cells.
 *
 * The first press lifts them off the layer; a press on a block already in
 * hand just takes hold of it again. Nothing is written either way -- a
 * move does not land until something commits it -- so nudging a block
 * five times costs one undo step and picks up nothing it passed over.
 */
function beginMove(store: EditorStore, cell: Point): void {
  const state = store.getState();
  if (!state.floating) {
    if (!store.canWriteLayer()) return;
    store.liftSelection(state.selection!);
  }
  const origin = store.getState().floating?.at ?? cell;
  store.set({ drag: { kind: "move", from: cell, origin, strayed: false } });
}

/**
 * Paint one leg of a stroke, and report where it left off.
 *
 * Each cell takes the brush composed against whatever is already there, so
 * a recolour stroke keeps the characters it passes over, and the run steps
 * over the second column of a double-width glyph. The phase goes in and
 * comes back out because a stroke spans many pointer events and that
 * stepping has to span them too.
 */
function strokeBetween(
  store: EditorStore,
  tx: Transaction,
  ctx: PaintContext,
  from: Point,
  to: Point,
  erasing: boolean,
  phase: RunPhase,
  run?: number,
): RunPhase {
  // Erasing clears cells rather than laying glyphs, so it is measured in
  // columns whatever the brush is loaded with.
  const span = erasing ? 1 : store.brushSpan();
  const points = lineCells(from, to, run, store.getState().nib, span);
  if (erasing) {
    // The Erase tool clears the parts its bar says to. A right-drag with
    // a drawing tool is a quick erase and has no bar of its own to ask,
    // so it takes the whole cell, as it always has.
    const state = store.getState();
    if (state.tool === "erase") {
      for (const p of points) eraseCellParts(tx, ctx, p.x, p.y, state.eraseApply);
    } else {
      for (const p of points) eraseCell(tx, ctx, p.x, p.y);
    }
    return phase;
  }
  const spots = runPositions(ctx, points, (x, y) => store.brushCell(store.cellAt(x, y)), phase);
  for (const spot of spots) paintCell(tx, ctx, spot.x, spot.y, spot.cell);
  return runPhase(spots, phase);
}

/**
 * Load the brush from the cell under the pointer, the parts the Dropper's
 * bar asks for: what the Dropper does, and what Alt does with any tool
 * that paints, so a colour can be picked up without putting the tool down.
 */
/**
 * A press with the Stamp's left button.
 *
 * Empty, it starts picking up. Loaded, it lays the block with its middle
 * on the pointer, and a drag goes on laying it once per block. A
 * character from the panel on Cut is laid once and the stamp empties,
 * as cut cells are: the drag that follows has nothing to lay. Alt
 * picks up the other way from the switch on the bar, and with a block
 * loaded it picks up afresh rather than laying the one in hand.
 */
function stampPress(store: EditorStore, info: PointerInfo, cell: Point, onPlate: boolean): void {
  const state = store.getState();
  const { stamp } = state;
  if (!stamp || info.altKey) {
    if (!onPlate) return;
    const cut = (state.stampPick === "cut") !== info.altKey;
    store.set({
      drag: { kind: "stampGrab", from: cell, rect: glyphRect(store, cell), strayed: false, cut },
    });
    return;
  }
  if (!store.canWriteLayer()) return;
  const hold = stampHold(stamp.width, stamp.height);
  const origin = { x: info.cell.x - hold.x, y: info.cell.y - hold.y };
  const tx = store.beginStroke();
  stampGrid(tx, store.context(), stamp, origin.x, origin.y, state.prefs.pasteMode);
  const once = state.stampFromChar && state.stampPick === "cut";
  store.strokeWrote({
    drag: { kind: "stamp", origin, slot: { x: 0, y: 0 } },
    ...(once ? { stamp: null, stampFromChar: false } : {}),
  });
}

/** The cells of the glyph at a cell of the active layer: both of a wide one. */
function glyphRect(store: EditorStore, cell: Point): Rect {
  const grid = activeLayer(store.getState().plate).grid;
  const x = anchorX(grid, cell.x, cell.y);
  return { x, y: cell.y, width: cellWidth(getCell(grid, x, cell.y).char), height: 1 };
}

function pickUp(store: EditorStore, cell: Point): void {
  const state = store.getState();
  const picked = sampleCell(store.composited(), cell.x, cell.y);
  if (!picked) return;
  // Only the parts the bar says to pick up: matching a colour should
  // not cost the brush the character it is loaded with.
  const picks = state.pickApply;
  // An empty cell has no character and no attributes to give, so it
  // leaves both as they were rather than clearing the brush's.
  if (picks.char && picked.char !== EMPTY) store.setBrushChar(picked.char);
  if (picks.attr && picked.char !== EMPTY) store.setBrushAttrs(attrsOf(picked));
  if (picks.fg) store.setBrushColor("fg", picked.fg);
  if (picks.bg) store.setBrushColor("bg", picked.bg);
  // Foreground first, so it is the one that comes first when both
  // are new.
  if (picks.fg) store.addSwatch(picked.fg);
  if (picks.bg) store.addSwatch(picked.bg);
}

/** Which pointer the canvas shows: see `src/ui/pointers.ts`. */
export type CanvasPointer = "cross" | "pick" | "add" | "subtract" | "move";

/**
 * The pointer for what a press here would do, given the keys held.
 *
 * Only keys can be shown ahead of a press; the button is not known until
 * it goes down. So the pointer answers for Alt and Shift: the pipette
 * where a press picks up a cell, and a + or - where it adds to or takes
 * from a selection or a guide. The Spline tool's line, which a press
 * carries whole, shows the move pointer, as a selection does under Select,
 * and keeps it while carried. Everything else is the plain crosshair,
 * including the Stamp, whose Copy/Cut switch already shows what Alt does.
 * A marquee or lasso being dragged keeps the mark it began with, since
 * that is what it will do when let go.
 */
export function canvasPointer(
  state: EditorState,
  keys: { alt: boolean; shift: boolean },
  at: { px: number; py: number; metrics: CellMetrics } | null,
): CanvasPointer {
  const { tool, drag } = state;
  if (tool === "dropper") return "pick";
  if (drag?.kind === "marquee" || drag?.kind === "lasso") {
    return drag.mode === "add" ? "add" : drag.mode === "subtract" ? "subtract" : "cross";
  }
  if (drag?.kind === "spline" && drag.grip.kind === "curve") return "move";
  if (drag) return "cross";
  if (PICKS_WITH_ALT.has(tool)) return keys.alt ? "pick" : "cross";
  if (tool === "select" || tool === "lasso") {
    if (keys.shift) return "add";
    return keys.alt ? "subtract" : "cross";
  }
  // As a press would: a path in hand takes every press, and Alt only
  // means anything over a guide.
  if (tool === "spline" && !state.draft && at) {
    const view = gridView(at.metrics, state.viewport);
    const grab = splineAt(state.plate.splines, at.px, at.py, view);
    if (grab && keys.alt) return grab.grip.kind === "point" ? "subtract" : "add";
    if (grab?.grip.kind === "curve") return "move";
  }
  return "cross";
}

/** The tools whose right button does nothing, as they have no second action for it. */
export const RIGHT_DOES_NOTHING: ReadonlySet<ToolId> = new Set<ToolId>([
  "select",
  "lasso",
  "dropper",
  "spline",
  "reference",
  "crop",
]);

/** The tools that paint: Alt picks up a cell under them, and they write to the layer. */
export const PICKS_WITH_ALT: ReadonlySet<ToolId> = new Set<ToolId>([
  "brush",
  "erase",
  "line",
  "box",
  "ellipse",
  "fill",
]);

/** The most cells along a row a Shift-dragged line steps by before it lies flat. */
const MAX_RUN = 8;

/**
 * Where a line ends, and whether it is a stair: where the pointer is, or
 * with Shift held, snapped to straight down, to a stair of one, two,
 * three or more cells along each row, or to straight across.
 *
 * A stair of whole cells is what a grid draws cleanly: every step the same
 * length, which no other slope gives. The nearest is chosen by its angle
 * on screen, where a cell is about twice as tall as it is wide, and the
 * number of rows by how far the pointer has gone along it. The end is the
 * last cell of the last run.
 */
function lineEnd(
  from: Point,
  to: Point,
  info: PointerInfo,
): { to: Point; run: number | undefined } {
  if (!info.shiftKey) return { to, run: undefined };
  const { cellWidth: cw, cellHeight: ch } = info.metrics;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  const angle = Math.atan2(Math.abs(dy) * ch, Math.abs(dx) * cw);
  // Straight down, each stair, then straight across, by angle on screen.
  let best = { run: 0, off: Math.abs(angle - Math.PI / 2) };
  for (let run = 1; run <= MAX_RUN; run++) {
    const off = Math.abs(angle - Math.atan2(ch, run * cw));
    if (off < best.off) best = { run, off };
  }
  if (Math.abs(angle) < best.off) return { to: { x: to.x, y: from.y }, run: undefined };
  if (best.run === 0) return { to: { x: from.x, y: to.y }, run: undefined };
  const { run } = best;
  // How many rows down the pointer has come, measured along the stair.
  const along =
    (Math.abs(dx) * cw * run * cw + Math.abs(dy) * ch * ch) / (run * run * cw * cw + ch * ch);
  const rows = Math.max(0, Math.round(along));
  return { to: { x: from.x + sx * (run * (rows + 1) - 1), y: from.y + sy * rows }, run };
}

function inPlate(point: Point, width: number, height: number): boolean {
  return point.x >= 0 && point.y >= 0 && point.x < width && point.y < height;
}

/** Clamp a drag's corner, which may sit well outside the plate. */
function clampToReach(point: Point, width: number, height: number): Point {
  return {
    x: Math.max(-DRAG_REACH, Math.min(width - 1 + DRAG_REACH, point.x)),
    y: Math.max(-DRAG_REACH, Math.min(height - 1 + DRAG_REACH, point.y)),
  };
}

/** The whole plate, as the clip a shape's cells are wanted within. */
function plateRect(plate: { width: number; height: number }) {
  return { x: 0, y: 0, width: plate.width, height: plate.height };
}

function clampToPlate(point: Point, width: number, height: number): Point {
  return {
    x: Math.max(0, Math.min(width - 1, point.x)),
    y: Math.max(0, Math.min(height - 1, point.y)),
  };
}
