/**
 * Dragging a character out of the Characters panel or Character Lookup
 * and dropping it on the canvas.
 *
 * A press on a character cell is a click until the pointer travels a few
 * pixels; then it is a drag, and the cell under the pointer on the plate
 * shows the character as the brush would write it, outlined as the
 * brush's cursor is. Letting go there writes it, as one step to undo.
 * Letting go anywhere else drops nothing.
 *
 * The lists do not know where the canvas is or how big its cells are, so
 * the canvas says which cell is under a point (`setCanvasHitTest`) and
 * the drag asks it on every move.
 */

import type { EditorStore } from "@/state/store";
import type { Point } from "@/state/types";

/** How far the pointer goes before a press is a drag rather than a click. */
const DRAG_THRESHOLD = 4;

type HitTest = (clientX: number, clientY: number) => Point | null;

let hitTest: HitTest | null = null;

/** Say which plate cell is under a point on the screen, or null to stop answering. */
export function setCanvasHitTest(test: HitTest | null): void {
  hitTest = test;
}

/** Start watching a press on a character cell, which may become a drag. */
export function beginCharDrag(
  event: React.PointerEvent<HTMLElement>,
  char: string,
  store: EditorStore,
): void {
  // A finger scrolls the list, and the browser takes the press for that.
  if (event.button !== 0 || event.pointerType === "touch" || char === "") return;
  const startX = event.clientX;
  const startY = event.clientY;
  const id = event.pointerId;
  let dragging = false;

  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    if (!dragging) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD) return;
      dragging = true;
      document.documentElement.classList.add("char-dragging");
    }
    e.preventDefault();
    store.setCharDrag({ char, cell: hitTest?.(e.clientX, e.clientY) ?? null });
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    finish();
    if (!dragging || e.type === "pointercancel") return;
    const cell = hitTest?.(e.clientX, e.clientY) ?? null;
    if (cell) store.dropChar(char, cell.x, cell.y);
    // A drag let go over the cell it began on is not also a click on it.
    const swallow = (click: MouseEvent) => {
      click.stopPropagation();
      click.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => {
      window.removeEventListener("click", swallow, { capture: true });
    }, 0);
  };
  const finish = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", end);
    document.removeEventListener("pointercancel", end);
    document.documentElement.classList.remove("char-dragging");
    store.setCharDrag(null);
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
}
