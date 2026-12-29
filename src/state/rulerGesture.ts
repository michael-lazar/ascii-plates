/**
 * A press and drag on a ruler.
 *
 * What a ruler takes:
 *
 * - A click adds a mark at the nearest cell edge, as a tab stop is
 *   clicked onto a word processor's ruler.
 * - A drag along the ruler sweeps out a span, as a loop is dragged along
 *   a timeline. Alt grows it both ways from where the press was.
 * - A drag out onto the canvas pulls out a mark that follows the pointer,
 *   as a guide is pulled out of an image editor's ruler.
 * - A drag on a mark moves it; on a span's end, resizes it (Alt for both
 *   ends); inside a span, carries it whole.
 * - A click on a mark or anywhere on a span selects it, for Delete, as a
 *   guide is clicked in Figma. A span is the band, not only its ends, so
 *   a click inside one adds nothing: a mark inside a span is made on the
 *   bare ruler and dragged in.
 * - Whatever a gesture makes, moves or resizes is left selected, so a
 *   wrong one goes with one key.
 * - Let go past the ruler's outer side, away from the canvas, and the
 *   mark or span in hand is deleted; a new one is not made.
 *
 * Marks are only ever taken hold of on the ruler. On the canvas every
 * tool writes the cell under the pointer, and the cell beside a mark is
 * exactly where a stroke drawn against it is aimed.
 *
 * DOM-free: the canvas turns pointer events into distances along and
 * across the ruler and hands them here, and puts what comes back in the
 * store.
 */

import {
  edgeAt,
  type MarkAxis,
  type MarkHit,
  movedSpan,
  type RulerMark,
  type RulerView,
  resizedSpan,
  rulerMarkAt,
  sweptSpan,
} from "@/core/rulerMarks";
import type { RulerEdit } from "@/state/types";

/** How far the pointer has to go before a press is a drag, in pixels. */
const DRAG_SLOP = 3;
/** How far past the ruler's outer side a drag has to go to delete, in pixels. */
const DELETE_REACH = 8;

export interface RulerDrag {
  axis: MarkAxis;
  /** Where the press was, along the ruler and across it, in pixels. */
  along: number;
  across: number;
  /** The ruler's depth, so across can say whether the pointer is out on the canvas. */
  depth: number;
  /** The marks as they were when the press came down. */
  before: readonly RulerMark[];
  /** What the press took hold of, or null for the bare ruler. */
  hit: MarkHit | null;
  /** Past the slop: a drag rather than a click. */
  moved: boolean;
  /** What a drag from the bare ruler is making, once it is known. */
  making: "mark" | "span" | null;
}

export function beginRulerDrag(
  marks: readonly RulerMark[],
  axis: MarkAxis,
  along: number,
  across: number,
  depth: number,
  view: RulerView,
): RulerDrag {
  return {
    axis,
    along,
    across,
    depth,
    before: marks,
    hit: rulerMarkAt(marks, axis, along, view),
    moved: false,
    making: null,
  };
}

/**
 * The marks as they would be with the pointer here, or null while the
 * press is still a click. Updates `drag` as the gesture becomes known.
 */
export function moveRulerDrag(
  drag: RulerDrag,
  along: number,
  across: number,
  centred: boolean,
  view: RulerView,
): RulerEdit | null {
  if (!drag.moved && Math.hypot(along - drag.along, across - drag.across) <= DRAG_SLOP) {
    return null;
  }
  drag.moved = true;
  const deleting = across < -DELETE_REACH;
  const { before, hit } = drag;

  if (!hit) {
    // Off the ruler's inner side and more across than along is a mark
    // pulled out; anything else is a span. Settled once, so a span that
    // wanders onto the canvas stays a span.
    if (drag.making === null) {
      const out =
        across > drag.depth && Math.abs(across - drag.across) > Math.abs(along - drag.along);
      drag.making = out ? "mark" : "span";
    }
    const made: RulerMark | null =
      drag.making === "mark"
        ? { kind: "mark", axis: drag.axis, at: edgeAt(along, view) }
        : sweptSpan(drag.axis, edgeAt(drag.along, view), edgeAt(along, view), centred, view.cells);
    if (!made) return { marks: before, active: null, deleting };
    return { marks: [...before, made], active: before.length, deleting };
  }

  const held = before[hit.index]!;
  let next: RulerMark = held;
  if (held.kind === "mark") next = { ...held, at: edgeAt(along, view) };
  else if (hit.part === "body") {
    next = movedSpan(held, edgeAt(along, view) - edgeAt(drag.along, view), view.cells);
  } else if (hit.part === "start" || hit.part === "end") {
    next = resizedSpan(held, hit.part, edgeAt(along, view), centred, view.cells);
  }
  const marks = before.map((mark, i) => (i === hit.index ? next : mark));
  return { marks, active: hit.index, deleting };
}

/** What letting go of a press on a ruler leaves. */
export interface RulerDragEnd {
  /** The marks to keep, with the undo step's label, or null for no change to them. */
  change: { label: string; marks: readonly RulerMark[] } | null;
  /** The one selected afterwards, by its place in the marks kept, or null for none. */
  selected: number | null;
}

/**
 * What letting go leaves, or null when the gesture came to nothing and
 * the marks and their selection stay as they were.
 */
export function endRulerDrag(
  drag: RulerDrag,
  edit: RulerEdit | null,
  view: RulerView,
): RulerDragEnd | null {
  const { before, hit } = drag;
  if (!drag.moved) {
    // A click on a mark or a span selects it; on the bare ruler, adds a
    // mark there.
    if (hit) return { change: null, selected: hit.index };
    const mark: RulerMark = { kind: "mark", axis: drag.axis, at: edgeAt(drag.along, view) };
    return { change: { label: "Add mark", marks: [...before, mark] }, selected: before.length };
  }
  if (!edit || edit.active === null) return null;
  const made = edit.marks[edit.active]!;
  if (edit.deleting) {
    if (!hit) return null;
    return {
      change: { label: `Delete ${made.kind}`, marks: before.filter((_, i) => i !== hit.index) },
      selected: null,
    };
  }
  const kept = (label: string): RulerDragEnd => ({
    change: { label, marks: edit.marks },
    selected: edit.active,
  });
  if (!hit) return kept(`Add ${made.kind}`);
  const held = before[hit.index]!;
  if (held.kind === "mark") return kept("Move mark");
  return kept(hit.part === "body" ? "Move span" : "Resize span");
}
