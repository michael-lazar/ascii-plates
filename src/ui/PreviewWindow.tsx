/**
 * The preview window: the plate as it would export, in a window over the
 * canvas.
 *
 * It follows the drawing as it happens -- a stroke shows before it is let
 * go, and so does the line or shape a drag is describing -- because a
 * preview that only caught up on release would be telling you about the
 * plate you had a moment ago. Except on a large plate, where drawing the
 * whole picture costs more than a step of the stroke it is following: there
 * it holds still while a drag is in hand and catches up on release.
 *
 * It floats as the panels and Character Lookup do, out in the body and
 * stacked with them: anywhere in the app's window, kept by its top left,
 * and in front of the others once pressed. Until it has been moved it
 * opens in the canvas's bottom right, which an empty layer over the
 * canvas is there to measure.
 *
 * Dragging the title moves it. Every edge and corner resizes it,
 * to any shape; Shift keeps the plate's. The picture zooms and pans on its
 * own, as the canvas does: Ctrl or Cmd with the wheel, or a pinch, zooms
 * about the pointer, and the wheel or a drag pans, as far as the canvas
 * lets its own plate go. It is fitted to the window until it is zoomed or
 * moved, and Fit to Window, on the title bar and in the menu, or a
 * double-click, fits it again. Right-click for Fit to Window, the scaling
 * and the flips.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { defaultHex } from "@/core/colors";
import { getCell } from "@/core/grid";
import { plateCellCleared, plateTheme } from "@/core/plate";
import { clampViewport, measureCell, type Viewport } from "@/render/metrics";
import { previewCells } from "@/render/preview";
import { backdropColor } from "@/render/renderer";
import { renderThumbnail, sourceZoom } from "@/render/thumbnail";
import {
  firstPreviewPlace,
  fitPreview,
  fitPreviewView,
  PREVIEW_HANDLES,
  type PreviewHandle,
  pictureSize,
  placePreview,
  type Rect,
  type Room,
  resizePreview,
  zoomPreviewAt,
} from "@/state/previewWindow";
import { toolNib } from "@/state/types";
import { focusAfterMenu } from "@/ui/dom";
import { windowZ } from "@/ui/FloatingWindow";
import { useBlinking, useBlinkLit, useEditor, useStore } from "@/ui/hooks";
import { CLOSE_ICON, FIT_ICON, MENU_ICON } from "@/ui/icons";
import { menuArrows } from "@/ui/roving";
import { titleBarHeight } from "@/ui/windowTitle";

/**
 * The most cells the window follows a drag across. Past this a full draw
 * takes a few hundred milliseconds, on every step of a stroke.
 */
export const LIVE_PREVIEW_CELLS = 100_000;

/**
 * What the title says after "Preview" while the picture is mirrored:
 * " · Flipped", one word for either flip, since which way it was turned
 * is plain from the picture. Empty when neither. The view is not said
 * here: the preview follows the canvas, and the status bar says it.
 */
function previewTags(prefs: { previewFlipH: boolean; previewFlipV: boolean }): string {
  return prefs.previewFlipH || prefs.previewFlipV ? " · Flipped" : "";
}

/** How far one notch of the wheel zooms, as the canvas has it. */
const ZOOM_SENSITIVITY = 0.01;

/** The app's window, less a title bar the page draws. */
function appRoom(): Room {
  return { width: window.innerWidth, height: window.innerHeight, top: titleBarHeight() };
}

/** A gesture on the window in progress: a move by the title, or a resize. */
type Gesture = { kind: "move"; rect: Rect } | { kind: "resize"; handle: PreviewHandle; rect: Rect };

export function PreviewWindow(): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const { plate, prefs } = state;
  // In step with the canvas: both read the one clock.
  const lit = useBlinkLit(useBlinking() && prefs.showPreview);

  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** The full-size picture, kept between draws so a stroke does not allocate one per cell. */
  const sourceRef = useRef<HTMLCanvasElement | null>(null);
  /** What the full-size picture was last drawn from, so a zoom or a pan only scales it. */
  const drawnRef = useRef<readonly unknown[] | null>(null);
  const [room, setRoom] = useState<Room>(appRoom);
  /** The canvas's box in the app's window, which is where the window first opens. */
  const [canvasBox, setCanvasBox] = useState<Rect>({ x: 0, y: 0, width: 0, height: 0 });
  const [gesture, setGesture] = useState<Gesture | null>(null);
  // Where the picture has been zoomed and moved to, or null while it is fitted.
  const [view, setView] = useState<Viewport | null>(null);
  const [panning, setPanning] = useState(false);
  // Where the menu opens, and whether the keyboard opened it, which is when an item starts lit.
  const [menu, setMenu] = useState<{ x: number; y: number; byKeyboard: boolean } | null>(null);

  // Measured only while the window is open: shut, it has no use for the
  // answer, and no business making a canvas to get one.
  const metrics = useMemo(
    () =>
      measureCell(
        plate.font,
        prefs.showPreview ? document.createElement("canvas").getContext("2d") : null,
      ),
    [plate.font, prefs.showPreview],
  );
  const plateSize = {
    width: plate.width * metrics.cellWidth,
    height: plate.height * metrics.cellHeight,
  };
  const aspect = plateSize.height / Math.max(1, plateSize.width);
  const size = fitPreview({ width: prefs.previewWidth, height: prefs.previewHeight }, aspect, room);
  const place = prefs.previewPosition ?? firstPreviewPlace(size, canvasBox);
  const rect = gesture ? gesture.rect : placePreview(place, size, room);
  const picture = pictureSize(rect);
  // Held as the canvas is: some of the plate always in view, through a
  // pan, a zoom, or the window shrinking round it.
  const shown = view
    ? clampViewport(view, plate.width, plate.height, metrics, picture.width, picture.height)
    : fitPreviewView(plateSize, picture);
  const fitted = fitPreviewView(plateSize, picture).zoom;
  // What the wheel and a drag start from, read when they happen.
  const shownRef = useRef({ shown, fitted, picture });
  shownRef.current = { shown, fitted, picture };

  // A zoom on one plate means nothing on another, or on this one at another size.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each is a reason to fit again
  useEffect(() => {
    setView(null);
  }, [state.fileName, plateSize.width, plateSize.height]);

  // The room the window has is the app's window. The canvas is measured
  // with it, for where the window opens before it has been moved.
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const measure = () => {
      const next = appRoom();
      setRoom((last) =>
        last.width === next.width && last.height === next.height && last.top === next.top
          ? last
          : next,
      );
      const box = layer.getBoundingClientRect();
      setCanvasBox((last) =>
        last.x === box.left &&
        last.y === box.top &&
        last.width === box.width &&
        last.height === box.height
          ? last
          : { x: box.left, y: box.top, width: box.width, height: box.height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const waiting = state.drag !== null && plate.width * plate.height > LIVE_PREVIEW_CELLS;
  const ratio = window.devicePixelRatio || 1;
  // The full-size picture is drawn again at each doubling of the zoom, not each step.
  const detail = sourceZoom(plateSize.width, plateSize.height, plateSize.width * shown.zoom, ratio);
  // Redraw on anything that changes the picture, once per frame at most.
  // The draw reads the store as it is when the frame comes, so most of
  // what it depends on is listed only to say when to draw, not used.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (!prefs.showPreview) return;
    // Everything the full-size picture is drawn from. When none of it has
    // changed, a zoom, a pan or a resize only scales what is there.
    const from = [
      metrics,
      prefs.canvasView,
      state.plate,
      state.revision,
      state.drag,
      state.floating,
      state.shapeStyle,
      state.nib,
      state.brush,
      state.apply,
      lit,
      detail,
    ];
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const backingWidth = Math.max(1, Math.round(picture.width * ratio));
      const backingHeight = Math.max(1, Math.round(picture.height * ratio));
      if (canvas.width !== backingWidth) canvas.width = backingWidth;
      if (canvas.height !== backingHeight) canvas.height = backingHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      sourceRef.current ??= document.createElement("canvas");
      const last = drawnRef.current;
      const same = last !== null && from.every((each, index) => each === last[index]);
      // A large plate holds still through a drag, and catches up on release.
      const reuseSource = same || (waiting && last !== null);
      if (!reuseSource) drawnRef.current = from;

      const live = store.getState();
      const grid = store.shown();
      renderThumbnail(ctx, sourceRef.current, {
        plate: live.plate,
        grid,
        metrics,
        width: picture.width,
        height: picture.height,
        pixelRatio: ratio,
        smooth: live.prefs.previewSmooth,
        grayscale: live.prefs.canvasView === "grayscale",
        flipH: live.prefs.previewFlipH,
        flipV: live.prefs.previewFlipV,
        blinkLit: lit,
        view: shown,
        backdrop: backdropColor(
          live.prefs.backdrop,
          defaultHex(plateTheme(live.plate), "bg", live.plate.defaultColors),
        ),
        reuseSource,
        // What is on its way into the plate but not in it yet: the block a
        // move is holding, and the glyphs of a line or shape in flight.
        overlay: previewCells(
          { floating: live.floating, drag: live.drag },
          {
            paint: store.context(),
            cellFor: (x, y) => store.brushCell(store.cellAt(x, y)),
            under: (x, y) => getCell(grid, x, y),
            cleared: plateCellCleared(live.plate, live.plate.activeLayerId),
            shapeStyle: live.shapeStyle,
            nib: toolNib(live.tool, live.nib),
            nibSpan: store.brushSpan(),
            pasteMode: live.prefs.pasteMode,
            plain: live.prefs.canvasView === "plaintext",
          },
        ),
      });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [
    store,
    metrics,
    prefs.showPreview,
    prefs.previewSmooth,
    prefs.canvasView,
    prefs.previewFlipH,
    prefs.previewFlipV,
    prefs.backdrop,
    waiting,
    picture.width,
    picture.height,
    shown.zoom,
    shown.offsetX,
    shown.offsetY,
    detail,
    state.plate,
    state.revision,
    state.drag,
    state.floating,
    state.shapeStyle,
    state.nib,
    state.brush,
    state.apply,
    lit,
  ]);

  // Listened for by hand: React's wheel listener is passive, and a pinch
  // not turned down zooms the whole page in a browser.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the canvas comes and goes with the window
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { shown: from, fitted: fit, picture: box } = shownRef.current;
      const { previewFlipH: flipH, previewFlipV: flipV } = store.getState().prefs;
      if (event.ctrlKey || event.metaKey) {
        const bounds = canvas.getBoundingClientRect();
        const x = event.clientX - bounds.left;
        const y = event.clientY - bounds.top;
        const factor = 2 ** (-event.deltaY * ZOOM_SENSITIVITY);
        // The view is kept unmirrored, so a point on a flipped picture is turned back first.
        setView(
          zoomPreviewAt(
            from,
            from.zoom * factor,
            flipH ? box.width - x : x,
            flipV ? box.height - y : y,
            fit,
          ),
        );
        return;
      }
      // A mouse wheel gives only deltaY, so Shift turns it sideways.
      const sideways = event.shiftKey && event.deltaX === 0;
      const dx = sideways ? event.deltaY : event.deltaX;
      const dy = sideways ? 0 : event.deltaY;
      setView({
        ...from,
        offsetX: from.offsetX - (flipH ? -dx : dx),
        offsetY: from.offsetY - (flipV ? -dy : dy),
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [store, prefs.showPreview]);

  // Hiding the window closes its menu. Left open, it came back where it
  // had been when the window was next shown, and meanwhile its listener
  // below took the first Escape from the editor.
  useEffect(() => {
    if (!prefs.showPreview) setMenu(null);
  }, [prefs.showPreview]);

  // A press anywhere else, or Escape, closes the menu. Escape is caught on
  // the way down, so it shuts the menu rather than also reaching the
  // editor's own handler and clearing the selection behind it.
  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // The menu's own button toggles it, on its click.
      if (target?.closest?.(".preview-menu, .preview-menu-button")) return;
      setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      // Where the focus goes is the menu's own business, as it closes.
      setMenu(null);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [menu]);

  const tags = previewTags(prefs);

  /** Follow a press to its release, reporting how far it has moved. */
  const track = (
    event: React.PointerEvent<HTMLElement>,
    onMove: (dx: number, dy: number, at: PointerEvent) => void,
    onUp: () => void,
  ) => {
    event.preventDefault();
    const target = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    target.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      onMove(next.clientX - startX, next.clientY - startY, next);
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      onUp();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  };

  // Only the main button moves or resizes. Checked before the gesture is
  // set: set first, a right-press hid the edges with no drag to end it.
  const beginMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const start = rect;
    let at = start;
    setGesture({ kind: "move", rect: at });
    track(
      event,
      (dx, dy) => {
        at = placePreview({ x: start.x + dx, y: start.y + dy }, start, room);
        setGesture({ kind: "move", rect: at });
      },
      () => {
        setGesture(null);
        if (at !== start) store.movePreview(at.x, at.y);
      },
    );
  };

  const beginResize = (handle: PreviewHandle) => (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const start = rect;
    let at = start;
    setGesture({ kind: "resize", handle, rect: at });
    track(
      event,
      (dx, dy, pointer) => {
        at = resizePreview(start, handle, dx, dy, room, pointer.shiftKey ? aspect : null);
        setGesture({ kind: "resize", handle, rect: at });
      },
      () => {
        setGesture(null);
        if (at !== start) store.movePreview(at.x, at.y, at);
      },
    );
  };

  // A plain drag pans: there is no tool in hand here. The middle button too, as on the canvas.
  const beginPan = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    const from = shown;
    const { previewFlipH: flipH, previewFlipV: flipV } = prefs;
    setPanning(true);
    track(
      event,
      (dx, dy) => {
        // A press that does not travel is not a move, and leaves a fitted picture fitted.
        if (dx === 0 && dy === 0) return;
        setView({
          ...from,
          offsetX: from.offsetX + (flipH ? -dx : dx),
          offsetY: from.offsetY + (flipV ? -dy : dy),
        });
      },
      () => {
        setPanning(false);
      },
    );
  };

  const fit = () => {
    setView(null);
  };

  return (
    <div className="preview-layer" ref={layerRef}>
      {prefs.showPreview
        ? createPortal(
            <section
              className="preview-window"
              aria-label="Preview"
              style={{
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
                zIndex: windowZ(state.previewBehind, state.frontWindow === "preview"),
              }}
              onPointerDownCapture={() => {
                store.raisePreview();
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenu({ x: event.clientX, y: event.clientY, byKeyboard: false });
              }}
            >
              <div className="panel-title preview-title">
                <div className="panel-grip" onPointerDown={beginMove}>
                  <span>
                    Preview
                    {tags ? <span className="preview-tags">{tags}</span> : null}
                  </span>
                  <span className="title-grip" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  className="panel-dock"
                  aria-label="Fit to window"
                  title="Fit the canvas to the window"
                  disabled={view === null}
                  onClick={fit}
                >
                  {FIT_ICON}
                </button>
                {/*
                 * The same menu the window gives on a right-click, for anyone
                 * who would not think to right-click a title bar.
                 */}
                <button
                  type="button"
                  className="panel-dock preview-menu-button"
                  aria-label="Preview options"
                  title="Preview options"
                  aria-haspopup="menu"
                  aria-expanded={menu !== null}
                  onClick={(event) => {
                    if (menu) {
                      setMenu(null);
                      return;
                    }
                    const button = event.currentTarget.getBoundingClientRect();
                    // A click from Enter or Space has no count, and is the keyboard's.
                    setMenu({ x: button.left, y: button.bottom, byKeyboard: event.detail === 0 });
                  }}
                >
                  {MENU_ICON}
                </button>
                <button
                  type="button"
                  className="panel-dock"
                  aria-label="Close"
                  title="Close the preview window"
                  onClick={() => {
                    store.togglePreview();
                  }}
                >
                  {CLOSE_ICON}
                </button>
              </div>
              <div className="well preview-well">
                <canvas
                  ref={canvasRef}
                  className="preview-picture"
                  role="img"
                  aria-label="Preview"
                  data-panning={panning ? "" : undefined}
                  style={{ width: picture.width, height: picture.height }}
                  onPointerDown={beginPan}
                  onDoubleClick={fit}
                />
              </div>
              {/*
               * Every edge and corner, inside the frame, so none of them
               * reaches the title bar's buttons. Out of the way while the
               * window is being carried.
               */}
              {gesture?.kind === "move"
                ? null
                : PREVIEW_HANDLES.map((handle) => (
                    <div
                      key={handle}
                      className={`window-edge window-edge-${handle}`}
                      onPointerDown={beginResize(handle)}
                    />
                  ))}
            </section>,
            document.body,
          )
        : null}
      {menu && prefs.showPreview ? (
        <PreviewMenu
          x={menu.x}
          y={menu.y}
          byKeyboard={menu.byKeyboard}
          fitted={view === null}
          smooth={prefs.previewSmooth}
          flipH={prefs.previewFlipH}
          flipV={prefs.previewFlipV}
          onFit={fit}
          onSmooth={() => {
            store.togglePreviewSmooth();
          }}
          onFlip={(axis) => {
            store.togglePreviewFlip(axis);
          }}
          onClose={() => {
            setMenu(null);
          }}
        />
      ) : null}
    </div>
  );
}

interface PreviewMenuProps {
  x: number;
  y: number;
  /** Whether the keyboard opened it, so its first item starts with the focus. */
  byKeyboard: boolean;
  /** Whether the picture is fitted already, when Fit to Window has nothing to do. */
  fitted: boolean;
  smooth: boolean;
  flipH: boolean;
  flipV: boolean;
  onFit: () => void;
  onSmooth: () => void;
  onFlip: (axis: "h" | "v") => void;
  onClose: () => void;
}

/** The window's menu, from a right-click or its button, in the menu bar's own dress. */
function PreviewMenu({
  x,
  y,
  byKeyboard,
  fitted,
  smooth,
  flipH,
  flipV,
  onFit,
  onSmooth,
  onFlip,
  onClose,
}: PreviewMenuProps): React.ReactElement {
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: x, top: y });
  // Taken while rendering, before the menu takes the focus.
  const [opener] = useState(() => document.activeElement);

  // Closed with the focus in it -- an item chosen, or Escape -- the focus
  // goes back to the button the keyboard opened it from, and otherwise to
  // the canvas, rather than falling to the body as the menu goes. A layout
  // effect, so the menu is still in the page to be asked.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    return () => {
      if (menu?.contains(document.activeElement)) focusAfterMenu(opener, byKeyboard);
    };
  }, [opener, byKeyboard]);

  // Kept on screen, and given the focus so the keyboard can reach it: on
  // its first item when the keyboard opened it, and on the menu itself
  // when the pointer did, so nothing is lit until something is chosen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    setPlace({
      left: Math.max(0, Math.min(x, window.innerWidth - menu.offsetWidth)),
      top: Math.max(0, Math.min(y, window.innerHeight - menu.offsetHeight)),
    });
    if (byKeyboard) menu.querySelector<HTMLElement>("button")?.focus();
    else menu.focus();
  }, [x, y, byKeyboard]);

  const choose = (run: () => void) => () => {
    onClose();
    run();
  };

  // Out in the body, and fixed, so the window's frame does not clip it.
  return createPortal(
    <div
      ref={menuRef}
      className="menu preview-menu"
      role="menu"
      aria-label="Preview"
      tabIndex={-1}
      style={{ position: "fixed", ...place }}
      onKeyDown={menuArrows}
    >
      <button
        type="button"
        className="menu-item"
        role="menuitem"
        disabled={fitted}
        onClick={choose(onFit)}
      >
        <span>Fit to Window</span>
      </button>
      <div className="menu-separator" />
      <button
        type="button"
        className="menu-item"
        role="menuitemcheckbox"
        aria-checked={smooth}
        data-checked={smooth}
        onClick={choose(onSmooth)}
      >
        <span>Smooth Scaling</span>
      </button>
      <div className="menu-separator" />
      <button
        type="button"
        className="menu-item"
        role="menuitemcheckbox"
        aria-checked={flipH}
        data-checked={flipH}
        onClick={choose(() => {
          onFlip("h");
        })}
      >
        <span>Flip Horizontal</span>
      </button>
      <button
        type="button"
        className="menu-item"
        role="menuitemcheckbox"
        aria-checked={flipV}
        data-checked={flipV}
        onClick={choose(() => {
          onFlip("v");
        })}
      >
        <span>Flip Vertical</span>
      </button>
    </div>,
    document.body,
  );
}
