/**
 * The preview window: the plate as it would export, small, pinned in a
 * corner of the canvas.
 *
 * It follows the drawing as it happens -- a stroke shows before it is let
 * go, and so does the line or shape a drag is describing -- because a
 * preview that only caught up on release would be telling you about the
 * plate you had a moment ago. Except on a large plate, where drawing the
 * whole picture costs more than a step of the stroke it is following: there
 * it holds still while a drag is in hand and catches up on release.
 *
 * It lies over the canvas in a layer of its own that lets the pointer
 * through everywhere but the window, so the canvas keeps all of its own
 * handling and knows nothing about it.
 *
 * Dragging the title moves it anywhere; letting go settles it into the
 * nearest corner, and a drop mark shows which one while it is in hand.
 * The two edges facing into the canvas resize it, and light with the same
 * mark when the pointer is on one. Right-click for the corners, the
 * scaling, and Hide.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getCell } from "@/core/grid";
import { plateTheme } from "@/core/plate";
import { measureCell } from "@/render/metrics";
import { drawDragGlyphs, drawFloating, type PreviewContext } from "@/render/preview";
import { renderThumbnail } from "@/render/thumbnail";
import {
  cornerOffset,
  fitPreview,
  innerEdges,
  nearestCorner,
  PREVIEW_FRAME,
  PREVIEW_TITLE,
  type ResizeAxis,
  resizedWidth,
  type Size,
} from "@/state/previewWindow";
import { PREVIEW_CORNERS, type PreviewCorner, toolNib } from "@/state/types";
import { focusAfterMenu } from "@/ui/dom";
import { useBlinking, useBlinkLit, useEditor, useStore } from "@/ui/hooks";
import { CLOSE_ICON, MENU_ICON } from "@/ui/icons";
import { menuArrows } from "@/ui/roving";

/**
 * The most cells the window follows a drag across. Past this a full draw
 * takes a few hundred milliseconds, on every step of a stroke.
 */
export const LIVE_PREVIEW_CELLS = 100_000;

const CORNER_LABELS: Record<PreviewCorner, string> = {
  "top-left": "Top Left",
  "top-right": "Top Right",
  "bottom-left": "Bottom Left",
  "bottom-right": "Bottom Right",
};

/**
 * What the title says after "Preview" while the picture is mirrored:
 * " · Flipped", one word for either flip, since which way it was turned
 * is plain from the picture. Empty when neither. The view is not said
 * here: the preview follows the canvas, and the status bar says it.
 */
function previewTags(prefs: { previewFlipH: boolean; previewFlipV: boolean }): string {
  return prefs.previewFlipH || prefs.previewFlipV ? " · Flipped" : "";
}

/** A gesture on the window in progress: a move by the title, or a resize. */
type Gesture =
  | { kind: "move"; x: number; y: number }
  | { kind: "resize"; axis: ResizeAxis; width: number };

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
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const [gesture, setGesture] = useState<Gesture | null>(null);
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
  const aspect = (plate.height * metrics.cellHeight) / Math.max(1, plate.width * metrics.cellWidth);
  const wanted = gesture?.kind === "resize" ? gesture.width : prefs.previewWidth;
  const size = fitPreview(wanted, aspect, room);
  const picture = {
    width: Math.max(1, size.width - PREVIEW_FRAME * 2),
    height: Math.max(1, size.height - PREVIEW_FRAME * 2 - PREVIEW_TITLE),
  };

  // The room the window has is the canvas's, and changes with it.
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const measure = () => {
      setRoom((last) =>
        last.width === layer.clientWidth && last.height === layer.clientHeight
          ? last
          : { width: layer.clientWidth, height: layer.clientHeight },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    return () => {
      observer.disconnect();
    };
  }, []);

  const waiting = state.drag !== null && plate.width * plate.height > LIVE_PREVIEW_CELLS;
  // Redraw on anything that changes the picture, once per frame at most.
  // The draw reads the store as it is when the frame comes, so most of
  // what it depends on is listed only to say when to draw, not used.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (!prefs.showPreview || waiting) return;
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = window.devicePixelRatio || 1;
      const backingWidth = Math.max(1, Math.round(picture.width * ratio));
      const backingHeight = Math.max(1, Math.round(picture.height * ratio));
      if (canvas.width !== backingWidth) canvas.width = backingWidth;
      if (canvas.height !== backingHeight) canvas.height = backingHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      sourceRef.current ??= document.createElement("canvas");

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
        // What is on its way into the plate but not in it yet: the block a
        // move is holding, and the glyphs of a line or shape in flight.
        overlay: (sourceCtx, viewport) => {
          const context: PreviewContext = {
            theme: plateTheme(live.plate),
            defaultColors: live.plate.defaultColors,
            metrics,
            viewport,
            paint: store.context(),
            cellFor: (x, y) => store.brushCell(store.cellAt(x, y)),
            under: (x, y) => getCell(grid, x, y),
            shapeStyle: live.shapeStyle,
            nib: toolNib(live.tool, live.nib),
            nibSpan: store.brushSpan(),
            pasteMode: live.prefs.pasteMode,
            grayscale: live.prefs.canvasView === "grayscale",
            plain: live.prefs.canvasView === "plaintext",
          };
          if (live.floating) drawFloating(sourceCtx, live.floating, context);
          drawDragGlyphs(sourceCtx, live.drag, context);
        },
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
    waiting,
    picture.width,
    picture.height,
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

  const corner = prefs.previewCorner;
  const pinned = cornerOffset(corner, size, room);
  const tags = previewTags(prefs);

  /** Follow a press to its release, reporting how far it has moved. */
  const track = (
    event: React.PointerEvent<HTMLElement>,
    onMove: (dx: number, dy: number) => void,
    onUp: () => void,
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const target = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    target.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      onMove(next.clientX - startX, next.clientY - startY);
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

  // Only the main button moves or resizes. Checked here and not only in
  // track(): the gesture set first, a right-press hid the edges and left
  // the corner's outline standing with no drag to end it.
  const beginMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    let at = pinned;
    setGesture({ kind: "move", ...at });
    track(
      event,
      (dx, dy) => {
        at = {
          x: Math.max(0, Math.min(room.width - size.width, pinned.x + dx)),
          y: Math.max(0, Math.min(room.height - size.height, pinned.y + dy)),
        };
        setGesture({ kind: "move", ...at });
      },
      () => {
        setGesture(null);
        const settled = nearestCorner(at.x, at.y, size, room);
        if (settled !== corner) store.setPreviewCorner(settled);
      },
    );
  };

  const beginResize = (axis: ResizeAxis) => (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const start = size.width;
    let width = start;
    setGesture({ kind: "resize", axis, width });
    track(
      event,
      (dx, dy) => {
        width = resizedWidth(start, dx, dy, axis, corner, aspect);
        setGesture({ kind: "resize", axis, width });
      },
      () => {
        setGesture(null);
        // What was on screen, which the room may have held under what was asked.
        store.setPreviewWidth(fitPreview(width, aspect, room).width);
      },
    );
  };

  const at = gesture?.kind === "move" ? gesture : pinned;
  const target = gesture?.kind === "move" ? nearestCorner(gesture.x, gesture.y, size, room) : null;
  const targetAt = target ? cornerOffset(target, size, room) : null;
  const edges = innerEdges(corner);
  const held = gesture?.kind === "resize" ? gesture.axis : null;

  return (
    <div className="preview-layer" ref={layerRef}>
      {prefs.showPreview ? (
        <>
          {targetAt ? (
            <div
              className="preview-target"
              style={{ left: targetAt.x, top: targetAt.y, width: size.width, height: size.height }}
            />
          ) : null}
          <section
            className="preview-window"
            aria-label="Preview"
            style={{ left: at.x, top: at.y, width: size.width, height: size.height }}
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
                aria-label="Hide preview"
                title="Hide the preview"
                onClick={() => {
                  store.togglePreview();
                }}
              >
                {CLOSE_ICON}
              </button>
            </div>
            <canvas
              ref={canvasRef}
              className="preview-picture"
              role="img"
              aria-label="Preview"
              style={{ width: picture.width, height: picture.height }}
            />
            {/*
             * The two edges facing into the canvas, and the corner where
             * they meet. Inside the frame, so none of them reaches the
             * title bar's button whichever corner the window is in.
             */}
            {gesture?.kind === "move" ? null : (
              <>
                <div
                  className={`preview-edge preview-edge-${edges.across}`}
                  data-held={held === "across" || held === "both" ? "" : undefined}
                  onPointerDown={beginResize("across")}
                />
                <div
                  className={`preview-edge preview-edge-${edges.down}`}
                  data-held={held === "down" || held === "both" ? "" : undefined}
                  onPointerDown={beginResize("down")}
                />
                <div
                  className={`preview-edge preview-edge-corner preview-edge-${edges.down}-${edges.across}`}
                  data-held={held === "both" ? "" : undefined}
                  onPointerDown={beginResize("both")}
                />
              </>
            )}
          </section>
        </>
      ) : null}
      {menu && prefs.showPreview ? (
        <PreviewMenu
          x={menu.x}
          y={menu.y}
          byKeyboard={menu.byKeyboard}
          corner={corner}
          smooth={prefs.previewSmooth}
          flipH={prefs.previewFlipH}
          flipV={prefs.previewFlipV}
          onPin={(next) => {
            store.setPreviewCorner(next);
          }}
          onSmooth={() => {
            store.togglePreviewSmooth();
          }}
          onFlip={(axis) => {
            store.togglePreviewFlip(axis);
          }}
          onHide={() => {
            store.togglePreview();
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
  corner: PreviewCorner;
  smooth: boolean;
  flipH: boolean;
  flipV: boolean;
  onPin: (corner: PreviewCorner) => void;
  onSmooth: () => void;
  onFlip: (axis: "h" | "v") => void;
  onHide: () => void;
  onClose: () => void;
}

/** The window's menu, from a right-click or its button, in the menu bar's own dress. */
function PreviewMenu({
  x,
  y,
  byKeyboard,
  corner,
  smooth,
  flipH,
  flipV,
  onPin,
  onSmooth,
  onFlip,
  onHide,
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

  // Out in the body: the preview's layer is a stacking context of its
  // own, low in the window, and every floating panel covered a menu left
  // inside it.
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
      {PREVIEW_CORNERS.map((each) => (
        <button
          key={each}
          type="button"
          className="menu-item"
          role="menuitemradio"
          aria-checked={each === corner}
          data-checked={each === corner}
          onClick={choose(() => {
            onPin(each);
          })}
        >
          <span>{CORNER_LABELS[each]}</span>
        </button>
      ))}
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
      <div className="menu-separator" />
      <button type="button" className="menu-item" role="menuitem" onClick={choose(onHide)}>
        <span>Hide Preview</span>
      </button>
    </div>,
    document.body,
  );
}
