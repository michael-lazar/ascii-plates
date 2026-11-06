import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { getTheme } from "@/core/themes";
import { centerViewport, fitZoom, measureCell, pixelToCell } from "@/render/metrics";
import { drawDragPreview } from "@/render/preview";
import { type Canvas2D, CHROME, renderScene } from "@/render/renderer";
import {
  cancelDrag,
  type PointerInfo,
  pointerDown,
  pointerMove,
  pointerUp,
} from "@/state/interactions";
import { useEditor, useStore } from "@/ui/hooks";

/** Wheel delta that corresponds to one doubling of zoom. */
const ZOOM_SENSITIVITY = 0.0025;

export function CanvasView(): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const spaceRef = useRef(false);
  const sizeRef = useRef({ width: 0, height: 0 });
  /** Always the current draw function, so the resize observer never goes stale. */
  const drawRef = useRef<() => void>(() => {});

  const { plate, viewport, prefs, selection, cursor, drag } = state;

  /** Translate a pointer event into the information gestures need. */
  const describe = useCallback(
    (event: React.PointerEvent | PointerEvent): PointerInfo => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const metrics = measureCell(prefs.font, canvas.getContext("2d"));
      return {
        cell: pixelToCell(px, py, metrics, viewport),
        px,
        py,
        button: event.button,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        accelKey: event.metaKey || event.ctrlKey,
        spaceKey: spaceRef.current,
      };
    },
    [prefs.font, viewport],
  );

  // Keep the backing store matched to the element and the device pixel ratio.
  useLayoutEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = container.clientWidth;
      const height = container.clientHeight;
      sizeRef.current = { width, height };
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      drawRef.current();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    return () => {
      observer.disconnect();
    };
  }, []);

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = window.devicePixelRatio || 1;
    const { width, height } = sizeRef.current;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const metrics = measureCell(prefs.font, ctx);
    const theme = getTheme(plate.themeId);
    const guide = prefs.showGuides && !plate.border.enabled ? store.borderRect() : null;

    renderScene(
      ctx as unknown as Canvas2D,
      {
        grid: store.composited(),
        theme,
        metrics,
        viewport,
        selection,
        cursor: state.tool === "type" ? cursor : null,
        guideRect: guide,
        showGrid: prefs.showGrid,
        showCanvasEdge: true,
        backdrop: CHROME.backdrop,
      },
      width,
      height,
    );
    drawDragPreview(ctx as unknown as Canvas2D, drag, metrics, viewport);
  };

  // Redraw after every render. Renders only happen when state changes, and
  // tracking dependencies by hand would miss in-place writes to layer grids,
  // which leave the plate reference untouched.
  useLayoutEffect(() => {
    drawRef.current = draw;
    draw();
  });

  const fitToWindow = useCallback(
    (maxZoom: number) => {
      const { width, height } = sizeRef.current;
      if (width === 0) return;
      const metrics = measureCell(prefs.font, canvasRef.current?.getContext("2d") ?? null);
      const zoom = Math.min(maxZoom, fitZoom(plate.width, plate.height, metrics, width, height));
      store.setViewport(centerViewport(plate.width, plate.height, metrics, zoom, width, height));
    },
    [plate.width, plate.height, prefs.font, store],
  );

  // Fit the plate into view the first time, and whenever a new one is opened.
  const fittedFor = useRef("");
  useLayoutEffect(() => {
    const key = `${plate.width}x${plate.height}`;
    if (fittedFor.current === key || sizeRef.current.width === 0) return;
    fittedFor.current = key;
    // Cap the automatic fit, so a tiny plate does not open enormous.
    fitToWindow(2);
  }, [plate.width, plate.height, fitToWindow]);

  // An explicit Fit to Window is not capped.
  const lastFitRequest = useRef(state.fitRequest);
  useLayoutEffect(() => {
    if (state.fitRequest === lastFitRequest.current) return;
    lastFitRequest.current = state.fitRequest;
    fitToWindow(Number.POSITIVE_INFINITY);
  }, [state.fitRequest, fitToWindow]);

  // Track the space bar for pan-anywhere, and release drags outside the canvas.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space" && !isTextEntry(event.target)) spaceRef.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") spaceRef.current = false;
    };
    const blur = () => {
      spaceRef.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2 && event.ctrlKey) return; // leave the context menu alone
    event.currentTarget.setPointerCapture(event.pointerId);
    containerRef.current?.focus();
    pointerDown(store, describe(event));
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointerMove(store, describe(event));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    pointerUp(store, describe(event));
  };

  /**
   * Trackpad pinch arrives as a wheel event with ctrlKey set; a plain wheel
   * scrolls. Either way the gesture should feel continuous.
   */
  const handleWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;

    if (event.ctrlKey || event.metaKey) {
      const factor = 2 ** (-event.deltaY * ZOOM_SENSITIVITY * 4);
      store.zoomAround(store.getState().viewport.zoom * factor, px, py);
      return;
    }
    store.panBy(-event.deltaX, -event.deltaY);
  };

  return (
    <div
      ref={containerRef}
      className="canvas-area"
      // The canvas is an editing surface: it has to take focus to receive
      // typing, so it belongs in the tab order despite not being a control.
      // biome-ignore lint/a11y/noNoninteractiveTabindex: see above
      tabIndex={0}
      role="application"
      aria-label="Plate canvas"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          cancelDrag(store);
        }}
        onPointerLeave={() => {
          store.setHover(null);
        }}
        onWheel={handleWheel}
        onContextMenu={(event) => {
          event.preventDefault();
        }}
      />
    </div>
  );
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}
