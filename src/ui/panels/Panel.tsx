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
 * Docked, the title bar is both the fold toggle and the grip. A press
 * that goes nowhere is a click and folds the panel; a press that travels
 * picks it up. The two cannot be told apart at the moment of pressing,
 * which is the same bargain the Type tool's own press makes on the canvas.
 * Floating, there is nothing to fold -- a panel out over the canvas is one
 * being used -- so the title is only a grip and the chevron goes.
 *
 * The Characters panel also resizes while it floats, by any edge or by
 * the grip in its bottom-right corner, in whole cells. Only wider and
 * taller than it is docked: that is the size its rows are laid out for.
 * Docked, it is the sidebar's width again, and the size waits for the
 * next float, as the place it was left at does.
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
import { RESIZE_HANDLES, type ResizeHandle, resizePanel } from "@/state/panels";
import type { DockTarget, PanelId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { CLOSED_ICON, DOCK_ICON, FLOAT_ICON, OPEN_ICON } from "@/ui/icons";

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

/**
 * The size grip's two shades: three ridges on the diagonal, each a light
 * line over two shadow ones, as the era drew the grip in a window's
 * corner. The title grip's light-over-shadow ridge, turned to the corner
 * it pulls.
 */
const SIZE_GRIP = (() => {
  let light = "";
  let shadow = "";
  for (let sum = 11; sum <= 21; sum++) {
    const shade = (sum - 11) % 4;
    if (shade === 3) continue;
    for (let x = sum - 11; x <= 11; x++) {
      const pixel = `M${x} ${sum - x}h1v1h-1z`;
      if (shade === 0) light += pixel;
      else shadow += pixel;
    }
  }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
      <path className="size-grip-light" d={light} />
      <path className="size-grip-shadow" d={shadow} />
    </svg>
  );
})();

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

/**
 * How far down a window floated at a point must go so that no floating
 * window's title bar is under its own: below each title bar in the way,
 * as the era's cascade stepped windows down, so the one already there
 * can still be taken hold of. Panels, Character Lookup and the preview.
 */
function clearOfTitles(x: number, y: number, width: number, own: PanelId): number {
  const titles = [...document.querySelectorAll(".panel-floating, .preview-window")]
    .filter((window) => window.getAttribute(PANEL_ATTR) !== own)
    .map((window) => window.querySelector(".panel-title, .preview-title")?.getBoundingClientRect())
    .filter((title): title is DOMRect => title !== undefined)
    .sort((a, b) => a.top - b.top);
  let top = y;
  for (const title of titles) {
    const across = title.left < x + width && title.right > x;
    const covered = title.bottom > top && title.top < top + TITLE_HEIGHT;
    if (across && covered) top = title.bottom + SIDE_GAP;
  }
  return top;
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
   * A count that opens the panel, folded or not, and scrolls the sidebar
   * to it, each time it goes up: something elsewhere wants it seen.
   */
  openOn?: number;
  /**
   * Resizes while floating, by this much a step: a column of characters
   * across and a row down.
   */
  resizeStep?: { x: number; y: number };
  /**
   * A checkbox before the title that turns on what the whole panel sets,
   * as the Frame panel's does. Beside the grip rather than in it, so a
   * click on it neither folds the panel nor picks it up.
   */
  titleSwitch?: React.ReactNode;
}

/** A titled box that folds, and floats out of its slot in the sidebar. */
export function Panel({
  id,
  title,
  children,
  openOn,
  resizeStep,
  titleSwitch,
}: PanelProps): React.ReactElement {
  const bodyId = useId();
  const titleId = useId();
  const store = useStore();
  const { prefs, sidebarCollapsed, foldedPanels } = useEditor();
  // In the store rather than here, so a tab keeps it across a reload.
  const open = !foldedPanels.includes(id);
  const setOpen = useCallback(
    (value: boolean) => {
      store.setPanelFolded(id, !value);
    },
    [id, store],
  );
  const placement = prefs.panels[id];
  const { floating } = placement;
  // Collapsed, a docked panel is tucked away behind its slot. It stays
  // mounted, so nothing inside it starts over.
  const tucked = !floating && sidebarCollapsed;
  const resizable = floating && resizeStep !== undefined;
  // What it grows by is kept for any panel, but drawn only for one that resizes.
  const growX = resizeStep ? placement.growX : 0;

  const boxRef = useRef<HTMLElement | null>(null);

  /** The panel's own size, for keeping it on screen. */
  const measure = useCallback(() => boxRef.current?.getBoundingClientRect() ?? null, []);

  /**
   * Float the panel at a point.
   *
   * Opening it is part of floating rather than a side effect: a floating
   * panel does not fold, so one floated while shut would be a title bar
   * and nothing else, with no control left to open it.
   */
  const float = useCallback(
    (x: number, y: number) => {
      setOpen(true);
      store.movePanel(id, x, y);
    },
    [id, store, setOpen],
  );

  const lastOpenOn = useRef(openOn);
  useEffect(() => {
    if (openOn === lastOpenOn.current) return;
    lastOpenOn.current = openOn;
    setOpen(true);
    // After the body is in, so the scroll is to the panel at full height.
    requestAnimationFrame(() => {
      boxRef.current?.scrollIntoView?.({ block: "nearest" });
    });
  }, [openOn, setOpen]);

  // Floated by the store, which is not this component's own doing, a
  // shut panel opens all the same.
  useEffect(() => {
    if (floating) setOpen(true);
  }, [floating, setOpen]);

  const beginDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    // Where in the panel the grab landed, so it tracks under the pointer
    // instead of jumping its corner to it.
    let grab = SLOT_GRAB;
    let width = panelWidth() + growX;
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
   * The float button's move, and a click on the slot's: out to the top
   * right of the canvas, against the sidebar. One
   * place for both, wherever the panel was. It went out level with where
   * the panel or its slot was, which put a panel from low in the column
   * low on the screen; and before that it was lifted ten pixels up and
   * left, which left it over the sidebar it had just come out of.
   */
  const floatBeside = (from: DOMRect) => {
    const width = panelWidth() + growX;
    const box = sidebarBox();
    const x = (box?.left ?? from.left) - width - SIDE_GAP;
    const at = onScreen(x, clearOfTitles(x, box?.top ?? from.top, width, id), width);
    float(at.x, at.y);
  };

  /** A drag on an edge, a corner or the grip, which resizes the panel. */
  const beginResize = (handle: ResizeHandle) => (event: React.PointerEvent<HTMLElement>) => {
    const box = measure();
    if (event.button !== 0 || !resizeStep || !box) return;
    event.preventDefault();
    const target = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const start = placement;
    // Captured, so the resize arrows stay on the pointer however far it
    // runs ahead of the edge it holds.
    target.setPointerCapture?.(event.pointerId);
    const move = (moved: PointerEvent) => {
      const room = { width: window.innerWidth, height: window.innerHeight };
      const dx = moved.clientX - startX;
      const dy = moved.clientY - startY;
      store.sizePanel(id, resizePanel(start, box, handle, dx, dy, room, resizeStep));
    };
    const end = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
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
      className={floating ? `panel panel-floating${resizable ? " panel-resizable" : ""}` : "panel"}
      // Named, so a screen reader can go from panel to panel.
      aria-labelledby={titleId}
      {...{ [PANEL_ATTR]: id }}
      hidden={tucked}
      style={
        floating
          ? ({
              left: placement.x,
              top: placement.y,
              zIndex: FLOAT_Z + placement.z,
              // Read by the panel's width here and by the grid's height inside.
              "--panel-grow-x": `${growX}px`,
              "--panel-grow-y": `${resizable ? placement.growY : 0}px`,
            } as React.CSSProperties)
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
        {titleSwitch ? <span className="panel-switch">{titleSwitch}</span> : null}
        {floating ? (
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
              setOpen(!open);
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
      {open ? (
        <div className="panel-body" id={bodyId}>
          {children}
        </div>
      ) : null}
      {/*
       * Every edge and corner, as the preview window has, and a grip in
       * the bottom-right corner over the space the footer leaves. The grip
       * has no tooltip: its arrows say what it does, as the edges' do.
       */}
      {resizable
        ? RESIZE_HANDLES.map((handle) => (
            <div
              key={handle}
              className={`window-edge window-edge-${handle}`}
              onPointerDown={beginResize(handle)}
            />
          ))
        : null}
      {resizable ? (
        <div className="size-grip" aria-hidden="true" onPointerDown={beginResize("se")}>
          {SIZE_GRIP}
        </div>
      ) : null}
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
