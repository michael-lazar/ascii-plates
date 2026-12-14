/**
 * A titled box, docked in the sidebar or floating over the canvas, and
 * its slot in the sidebar.
 *
 * The same component draws both. Floating is a portal into the body
 * rather than a second component, so the panel's contents keep their place
 * in the React tree across a float: the character picker's search, the
 * layer list's selection and every other piece of state inside one is
 * owned above this and never sees the move.
 *
 * The title bar is a grip and nothing else: a press that travels picks
 * the panel up. Panels do not fold. Folding was a third thing a title bar
 * did, beside floating and docking, and the one least used; a panel that
 * is in the way is floated off or the sidebar collapsed.
 *
 * In the expanded sidebar a docked panel is in its place and a floating
 * one leaves nothing behind: its dock button, or a drop on the sidebar,
 * takes it back. Collapsed, every panel has a slot, a button with its
 * name on it: raised while the panel is behind it, and sunken while the
 * panel is out. A raised one floats its panel, by a click or by a drag as
 * a title does; a sunken one docks it. The strip keeps every name so none
 * moves under the pointer.
 */

import { useCallback, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { DockTarget, PanelId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { DOCK_ICON, FLOAT_ICON } from "@/ui/icons";

/** Marks the sidebar as the place a dragged panel can be put back into. */
export const DOCK_TARGET_ATTR = "data-dock-target";

/** Names the panel a box belongs to, which is how a drop finds its place. */
export const PANEL_ATTR = "data-panel";

/** Names the panel a slot is the place of. */
export const SLOT_ATTR = "data-slot";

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

/** The gap between the sidebar and a panel floated beside it. */
const SIDE_GAP = 2;

/**
 * Where a panel is held when it is dragged out by its slot in the
 * collapsed sidebar: on its title bar, a little way along. It is hidden
 * until then, so there is no place on it that the press landed.
 */
const SLOT_GRAB = { x: 40, y: 9 };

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

/** The width a floating panel takes, which is the one it lays out in. */
function panelWidth(): number {
  return (
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--panel-width"),
    ) || 0
  );
}

/** The sidebar's box. Measured live, because it changes width when it collapses. */
function sidebarBox(): DOMRect | null {
  return document.querySelector(`[${DOCK_TARGET_ATTR}]`)?.getBoundingClientRect() ?? null;
}

/**
 * The sidebar's box when the point is over it, which is where a drop would
 * dock the panel, or null when it is not.
 *
 * The order is fixed, so anywhere on the sidebar will do: the panel goes
 * back to its own slot.
 */
function sidebarAt(x: number, y: number): Omit<DockTarget, "id"> | null {
  const box = sidebarBox();
  if (!box) return null;
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

interface PanelProps {
  id: PanelId;
  title: string;
  children: React.ReactNode;
  /**
   * A count that scrolls the sidebar to the panel each time it goes up:
   * something elsewhere wants it seen.
   */
  showOn?: number;
}

/** A titled box that floats out of its place in the sidebar. */
export function Panel({ id, title, children, showOn }: PanelProps): React.ReactElement {
  const titleId = useId();
  const store = useStore();
  const { prefs, sidebarCollapsed } = useEditor();
  const placement = prefs.panels[id];
  const { floating } = placement;
  // Collapsed, a docked panel is tucked away behind its slot. It stays
  // mounted, so nothing inside it starts over.
  const tucked = !floating && sidebarCollapsed;

  const boxRef = useRef<HTMLElement | null>(null);

  /** The panel's own size, for keeping it on screen. */
  const measure = useCallback(() => boxRef.current?.getBoundingClientRect() ?? null, []);

  /** Float the panel at a point. */
  const float = useCallback(
    (x: number, y: number) => {
      store.movePanel(id, x, y);
    },
    [id, store],
  );

  const lastShowOn = useRef(showOn);
  useEffect(() => {
    if (showOn === lastShowOn.current) return;
    lastShowOn.current = showOn;
    boxRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [showOn]);

  const beginDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    // Where in the panel the grab landed, so it tracks under the pointer
    // instead of jumping its corner to it.
    let grab = SLOT_GRAB;
    let width = panelWidth();
    if (!tucked) {
      const box = measure();
      if (!box) return;
      grab = { x: startX - box.left, y: startY - box.top };
      width = box.width;
    }
    let travelled = false;

    const move = (moved: PointerEvent) => {
      if (!travelled) {
        if (Math.abs(moved.clientX - startX) < DRAG_SLOP) {
          if (Math.abs(moved.clientY - startY) < DRAG_SLOP) return;
        }
        travelled = true;
      }
      const at = onScreen(moved.clientX - grab.x, moved.clientY - grab.y, width);
      float(at.x, at.y);
      const spot = sidebarAt(moved.clientX, moved.clientY);
      store.setDocking(spot === null ? null : { id, ...spot });
    };

    const end = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      if (!travelled) return;
      // Let go over the sidebar and it goes back into it, in its own slot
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

  /**
   * The float button's move, and a click on the slot's: out beside the
   * sidebar, level with where the panel or its slot was. One place for
   * both, clear of the sidebar and of the switch above it. The button
   * once lifted the panel ten pixels up and left, which left it over the
   * sidebar it had just come out of.
   */
  const floatBeside = (from: DOMRect) => {
    const width = panelWidth();
    const edge = sidebarBox()?.left ?? from.left;
    const at = onScreen(edge - width - SIDE_GAP, from.top, width);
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

  const box = (
    <section
      ref={boxRef}
      className={floating ? "panel panel-floating" : "panel"}
      // Named, so a screen reader can go from panel to panel.
      aria-labelledby={titleId}
      {...{ [PANEL_ATTR]: id }}
      hidden={tucked}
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
        {/*
         * Only a grip. There is nothing here to click -- the button beside
         * it is the one control -- and a button that did nothing when
         * pressed would be a button in name only. Dragging is the one
         * thing here with no keyboard equivalent; the button has one.
         */}
        <div className="panel-grip" onPointerDown={beginDrag}>
          <span id={titleId}>{title}</span>
          <span className="title-grip" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="panel-dock"
          aria-label={`${floating ? "Dock" : "Float"} the ${title} panel`}
          title={`${floating ? "Dock" : "Float"} the ${title} panel`}
          onClick={() => {
            if (floating) {
              store.dockPanel(id);
              return;
            }
            const from = measure();
            if (from) floatBeside(from);
          }}
        >
          {floating ? DOCK_ICON : FLOAT_ICON}
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );

  // Named for its panel and pressed while the panel is out, so its name
  // is the same whichever way a press would take the panel.
  const slot = sidebarCollapsed ? (
    <button
      type="button"
      className="panel-slot"
      {...{ [SLOT_ATTR]: id }}
      aria-pressed={floating}
      title={`${floating ? "Dock" : "Float"} the ${title} panel`}
      onPointerDown={floating ? undefined : beginDrag}
      onClick={(event) => {
        if (floating) store.dockPanel(id);
        else floatBeside(event.currentTarget.getBoundingClientRect());
      }}
    >
      <span>{title}</span>
    </button>
  ) : null;

  return (
    <>
      {slot}
      {floating ? createPortal(box, document.body) : box}
    </>
  );
}
