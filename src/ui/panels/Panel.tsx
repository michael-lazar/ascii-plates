/**
 * A titled box, docked in the sidebar or loose over the canvas.
 *
 * The same component draws both. Floating is a portal into the body
 * rather than a second component, so the panel's contents keep their place
 * in the React tree across a float: the character picker's search, the
 * layer list's selection and every other piece of state inside one is
 * owned above this and never sees the move.
 *
 * Docked, the title bar is both the collapse toggle and the grip. A press
 * that goes nowhere is a click and folds the panel; a press that travels
 * picks it up. The two cannot be told apart at the moment of pressing,
 * which is the same bargain the Type tool's own press makes on the canvas.
 * Loose, there is nothing to fold -- a panel out over the canvas is one
 * being used -- so the title is only a grip and the chevron goes.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type DockTarget, PANEL_IDS, type PanelId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { CLOSED_ICON, DOCK_ICON, FLOAT_ICON, OPEN_ICON } from "@/ui/icons";

/** Marks the sidebar as the place a dragged panel can be put back into. */
export const DOCK_TARGET_ATTR = "data-dock-target";

/** Names the panel a box belongs to, which is how a drop finds its place. */
export const PANEL_ATTR = "data-panel";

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

/** A panel opened from the strip sits over the floating ones. */
const FLYOUT_Z = 48;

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

/** How thick the line marking a drop is, and the gap it is centred in. */
const MARK_HEIGHT = 4;

/** The sidebar's own padding, which is the inset its line is drawn to. */
const COLUMN_INSET = 2;

/**
 * Where to draw the line saying a drop here would put this panel back, or
 * null when the point is not over the column at all.
 *
 * The column's order is fixed, so wherever on it the panel is let go, it
 * goes back to its own place: above the first docked panel that comes
 * after it, or at the foot. Measured live rather than from anything held
 * in state, because the column scrolls, panels fold, and the one being
 * dragged is not in it at all.
 */
function dropSpotAt(id: PanelId, x: number, y: number): Omit<DockTarget, "id"> | null {
  const column = document.querySelector(`[${DOCK_TARGET_ATTR}]`);
  if (!column) return null;
  const box = column.getBoundingClientRect();
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null;

  // Kept inside the column even when the panel it belongs to is half
  // scrolled past, so the line never floats loose of what it is marking.
  const line = (at: number, panel: DOMRect | null) => ({
    // Rounded, because a measured box need not land on a whole pixel and
    // a hairline groove drawn across half of one is a smear, not a line.
    top: Math.round(clamp(at - MARK_HEIGHT / 2, box.top, box.bottom - MARK_HEIGHT)),
    left: panel ? panel.left : box.left + COLUMN_INSET,
    width: panel ? panel.width : Math.max(0, box.width - COLUMN_INSET * 2),
  });

  const sections = [...column.querySelectorAll<HTMLElement>(`[${PANEL_ATTR}]`)];
  const after = PANEL_IDS.slice(PANEL_IDS.indexOf(id) + 1);
  const next = sections.find((section) =>
    after.includes(section.getAttribute(PANEL_ATTR) as PanelId),
  );
  if (next) {
    const panel = next.getBoundingClientRect();
    return line(panel.top, panel);
  }

  const last = sections.at(-1)?.getBoundingClientRect() ?? null;
  return line(last ? last.bottom : box.top + COLUMN_INSET, last);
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
  const titleId = useId();
  const store = useStore();
  const { prefs, panelsCollapsed, stripPanel, foldRequest } = useEditor();
  const placement = prefs.panels[id];
  const { floating } = placement;
  // Collapsed, a docked panel is either open beside the strip or tucked
  // away. Tucked, it stays mounted so nothing inside it starts over.
  const flyout = !floating && stripPanel?.id === id;
  const tucked = !floating && panelsCollapsed && !flyout;
  const loose = floating || flyout;

  const boxRef = useRef<HTMLElement | null>(null);

  /** The panel's own size, for keeping it on screen. */
  const measure = useCallback(() => boxRef.current?.getBoundingClientRect() ?? null, []);

  /**
   * Set a panel loose at a point.
   *
   * Opening it is part of floating rather than a side effect: a loose
   * panel does not fold, so one pulled out while shut would be a title
   * bar and nothing else, with no control left to open it.
   */
  const float = useCallback(
    (x: number, y: number) => {
      setOpen(true);
      store.movePanel(id, x, y);
    },
    [id, store],
  );

  const beginDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const box = measure();
    if (!box) return;

    const startX = event.clientX;
    const startY = event.clientY;
    // Where in the panel the grab landed, so it tracks under the pointer
    // instead of jumping its corner to it.
    const grabX = startX - box.left;
    const grabY = startY - box.top;
    let travelled = false;

    const move = (moved: PointerEvent) => {
      if (!travelled) {
        if (Math.abs(moved.clientX - startX) < DRAG_SLOP) {
          if (Math.abs(moved.clientY - startY) < DRAG_SLOP) return;
        }
        travelled = true;
      }
      const at = onScreen(moved.clientX - grabX, moved.clientY - grabY, box.width);
      float(at.x, at.y);
      const spot = dropSpotAt(id, moved.clientX, moved.clientY);
      store.setDocking(spot === null ? null : { id, ...spot });
    };

    const end = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      if (!travelled) return;
      // Let go over the column and it goes back into it, in its own place
      // -- including the short drag that never really left, which is what
      // someone who changed their mind a pixel in meant.
      const target = store.getState().docking;
      store.setDocking(null);
      if (target?.id === id) store.dockPanel(id);
    };

    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  };

  /** The float button's own move: out and up a little from where it sits. */
  const pop = () => {
    const box = measure();
    const at = onScreen(
      (box?.left ?? 0) - POP_OFFSET,
      (box?.top ?? 0) - POP_OFFSET,
      box?.width ?? 0,
    );
    float(at.x, at.y);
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

  // Fold All and Open All reach the docked panels; a loose one never folds.
  const lastFold = useRef(foldRequest.id);
  useEffect(() => {
    if (foldRequest.id === lastFold.current) return;
    lastFold.current = foldRequest.id;
    if (!floating) setOpen(foldRequest.open);
  }, [foldRequest, floating]);

  // Opened level with its name, but never with its foot off the window.
  useLayoutEffect(() => {
    if (!flyout || !stripPanel) return;
    const node = boxRef.current;
    if (!node) return;
    const top = clamp(stripPanel.top, 0, Math.max(0, window.innerHeight - node.offsetHeight));
    node.style.top = `${top}px`;
  }, [flyout, stripPanel]);

  const box = (
    <section
      ref={boxRef}
      className={
        floating ? "panel panel-floating" : flyout ? "panel panel-floating panel-flyout" : "panel"
      }
      // Named, so a screen reader can go from panel to panel.
      aria-labelledby={titleId}
      // A tucked panel is not in the column, so a drop must not aim at it.
      {...(tucked ? {} : { [PANEL_ATTR]: id })}
      hidden={tucked}
      style={
        floating
          ? { left: placement.x, top: placement.y, zIndex: FLOAT_Z + placement.z }
          : flyout && stripPanel
            ? { top: stripPanel.top, right: stripPanel.right, zIndex: FLYOUT_Z }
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
        {loose ? (
          // Only a grip. There is nothing here to click -- the dock button
          // is the one control -- and a button that did nothing when
          // pressed would be a button in name only. Dragging is the one
          // thing here with no keyboard equivalent; docking, which is how
          // a panel gets back to somewhere it can be reached, has one.
          <div className="panel-grip" onPointerDown={beginDrag}>
            <span id={titleId}>{title}</span>
            <span className="title-grip" aria-hidden="true" />
          </div>
        ) : (
          <button
            type="button"
            className="panel-grip"
            aria-expanded={open}
            aria-controls={bodyId}
            onPointerDown={beginDrag}
            onClick={() => {
              setOpen((value) => !value);
            }}
          >
            <span id={titleId}>{title}</span>
            <span className="title-grip" aria-hidden="true" />
            {open ? OPEN_ICON : CLOSED_ICON}
          </button>
        )}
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
      {open || flyout ? (
        <div className="panel-body" id={bodyId}>
          {children}
        </div>
      ) : null}
    </section>
  );

  return loose ? createPortal(box, document.body) : box;
}
