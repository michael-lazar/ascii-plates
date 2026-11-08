/**
 * A titled box, docked in the sidebar or loose over the canvas.
 *
 * The same component draws both. Floating is a portal into the body
 * rather than a second component, so the panel's contents keep their place
 * in the React tree across a float: the character picker's search, the
 * layer list's selection and every other piece of state inside one is
 * owned above this and never sees the move.
 *
 * The title bar is both the collapse toggle and the grip. A press that
 * goes nowhere is a click and folds the panel; a press that travels picks
 * it up. The two cannot be told apart at the moment of pressing, which is
 * the same bargain the Type tool's own press makes on the canvas.
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PanelId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { CLOSED_ICON, DOCK_ICON, FLOAT_ICON, OPEN_ICON } from "@/ui/icons";

/** Marks the sidebar as the place a dragged panel can be put back into. */
export const DOCK_TARGET_ATTR = "data-dock-target";

/**
 * How far a press has to travel before it is a drag rather than a click.
 * Three pixels is past the wobble of a deliberate click and well short of
 * anything that reads as having moved the panel.
 */
const DRAG_SLOP = 3;

/** The title bar's height, which is what must stay on screen. */
const TITLE_HEIGHT = 19;

/** Floating panels sit above the chrome and below the modal, which is 50. */
const FLOAT_Z = 40;

/** The lift a panel takes when the float button, rather than a drag, frees it. */
const POP_OFFSET = 10;

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/**
 * Keep a panel where it can be reached.
 *
 * Fully on screen across, since every panel is narrower than any window
 * worth running this in; down only as far as the title bar, because the
 * character picker is taller than some screens and refusing to let it
 * sit low would be worse than letting its foot run off.
 */
function onScreen(x: number, y: number, width: number): { x: number; y: number } {
  return {
    x: clamp(x, 0, Math.max(0, window.innerWidth - width)),
    y: clamp(y, 0, Math.max(0, window.innerHeight - TITLE_HEIGHT)),
  };
}

/** True when the point is over the sidebar, and so over somewhere to dock. */
function overDock(x: number, y: number): boolean {
  const target = document.querySelector(`[${DOCK_TARGET_ATTR}]`);
  if (!target) return false;
  const box = target.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

interface PanelProps {
  id: PanelId;
  title: string;
  children: React.ReactNode;
  /** Panels start open unless told otherwise. */
  defaultOpen?: boolean;
}

/** A titled, collapsible box that can be pulled out of the sidebar. */
export function Panel({ id, title, children, defaultOpen = true }: PanelProps): React.ReactElement {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const store = useStore();
  const placement = useEditor().prefs.panels[id];
  const { floating } = placement;

  const boxRef = useRef<HTMLElement | null>(null);
  // A press that turned into a drag leaves a click behind it. Swallow that
  // one, or every panel put down would also fold itself.
  const draggedRef = useRef(false);

  /** The panel's own size, for keeping it on screen. */
  const measure = useCallback(() => boxRef.current?.getBoundingClientRect() ?? null, []);

  const beginDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const box = measure();
    if (!box) return;

    draggedRef.current = false;
    const startX = event.clientX;
    const startY = event.clientY;
    // Where in the panel the grab landed, so it tracks under the pointer
    // instead of jumping its corner to it.
    const grabX = startX - box.left;
    const grabY = startY - box.top;
    let dragging = false;

    const move = (moved: PointerEvent) => {
      if (!dragging) {
        if (Math.abs(moved.clientX - startX) < DRAG_SLOP) {
          if (Math.abs(moved.clientY - startY) < DRAG_SLOP) return;
        }
        dragging = true;
        draggedRef.current = true;
      }
      const at = onScreen(moved.clientX - grabX, moved.clientY - grabY, box.width);
      store.movePanel(id, at.x, at.y);
      store.setDocking(overDock(moved.clientX, moved.clientY) ? id : null);
    };

    const end = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      if (!dragging) return;
      // Let go over the column and it goes back in it -- including the
      // short drag that never really left, which is what someone who
      // changed their mind a pixel in meant.
      const docking = store.getState().docking === id;
      store.setDocking(null);
      if (docking) store.dockPanel(id);
      // The click this press leaves behind has already been dispatched by
      // the time anything queued here runs, so the flag is spent rather
      // than left lying in wait for the next press on a fresh button.
      setTimeout(() => {
        draggedRef.current = false;
      }, 0);
    };

    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  };

  const toggle = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    setOpen((value) => !value);
  };

  /** The float button's own move: out and up a little from where it sits. */
  const pop = () => {
    const box = measure();
    const at = onScreen(
      (box?.left ?? 0) - POP_OFFSET,
      (box?.top ?? 0) - POP_OFFSET,
      box?.width ?? 0,
    );
    store.movePanel(id, at.x, at.y);
  };

  // A window that shrinks can strand a panel off the edge, and the point
  // it was left at outlives the session that chose it.
  useEffect(() => {
    if (!floating) return;
    const settle = () => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box) return;
      const at = onScreen(placement.x, placement.y, box.width);
      if (at.x !== placement.x || at.y !== placement.y) store.movePanel(id, at.x, at.y);
    };
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
    };
  }, [floating, placement.x, placement.y, id, store]);

  const box = (
    <section
      ref={boxRef}
      className={floating ? "panel panel-floating" : "panel"}
      style={
        floating
          ? { left: placement.x, top: placement.y, zIndex: FLOAT_Z + placement.z }
          : undefined
      }
      onPointerDownCapture={
        floating
          ? () => {
              store.raisePanel(id);
            }
          : undefined
      }
    >
      <div className="panel-title">
        <button
          type="button"
          className="panel-grip"
          aria-expanded={open}
          aria-controls={bodyId}
          onPointerDown={beginDrag}
          onClick={toggle}
        >
          <span>{title}</span>
          {open ? OPEN_ICON : CLOSED_ICON}
        </button>
        <button
          type="button"
          className="panel-dock"
          aria-label={floating ? `Dock ${title}` : `Float ${title}`}
          title={floating ? "Put back in the sidebar" : "Pull out of the sidebar"}
          onClick={() => {
            if (floating) store.dockPanel(id);
            else pop();
          }}
        >
          {floating ? DOCK_ICON : FLOAT_ICON}
        </button>
      </div>
      {open ? (
        <div className="panel-body" id={bodyId}>
          {children}
        </div>
      ) : null}
    </section>
  );

  return floating ? createPortal(box, document.body) : box;
}
