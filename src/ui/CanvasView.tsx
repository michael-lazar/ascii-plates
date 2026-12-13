import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { borderInterior } from "@/core/border";
import { defaultHex } from "@/core/colors";
import { cropCursor, cropGripAt, cropView } from "@/core/crop";
import { cellWidth, getCell } from "@/core/grid";
import { SINGLE_CELL } from "@/core/nib";
import { bareLattice, canPaint, canPlace, EMPTY_PHASE, type FillPlan } from "@/core/paint";
import { activeLayer, plateTheme } from "@/core/plate";
import { referenceRect } from "@/core/reference";
import { BLINK_HALF_MS, blinkLit, onBlink } from "@/render/blink";
import {
  cellToPixel,
  centerViewport,
  clampViewport,
  fitZoom,
  measureCell,
  pixelToCell,
  revealViewport,
} from "@/render/metrics";
import {
  drawCropFrame,
  drawDragPreview,
  drawFillPreview,
  drawFloating,
  drawHighlight,
  drawReferenceFrame,
  drawSplines,
  drawToolCursor,
  type PreviewContext,
  previewCells,
  type ToolCursor,
} from "@/render/preview";
import {
  backdropColor,
  type Canvas2D,
  cursorBlinks,
  type RenderScene,
  renderScene,
  visibleRange,
} from "@/render/renderer";
import {
  drawRuler,
  type RulerAxis,
  type RulerChrome,
  type RulerContext,
  rulerChrome,
  rulerTicks,
} from "@/render/rulers";
import {
  cancelDrag,
  commitCrop,
  grabsSelection,
  PICKS_WITH_ALT,
  type PointerInfo,
  pointerDown,
  pointerMove,
  pointerUp,
  splineDoubleClick,
} from "@/state/interactions";
import { type ToolId, toolNib, usesNib } from "@/state/types";
import { setCanvasHitTest } from "@/ui/charDrag";
import { CANVAS_ENTRY_ATTR, controlTakesKey, isTextEntry } from "@/ui/dom";
import { useBlinkAllowed, useBlinking, useCanvasHasKeys, useEditor, useStore } from "@/ui/hooks";
import { PreviewWindow } from "@/ui/PreviewWindow";
import { useReferenceImage } from "@/ui/reference";
import { TouchGestures } from "@/ui/touchGestures";

/** Wheel delta that corresponds to one doubling of zoom. */
const ZOOM_SENSITIVITY = 0.0025;

/**
 * Tools that outline the cell under the pointer, and show what would land
 * in it.
 *
 * The ones that act on the cell under the pointer, and act on it the
 * moment you press. Select and lasso draw their own rectangle as you drag,
 * the crop tool holds one whether you are dragging or not, and Type
 * already has a text cursor -- so a box would only add noise.
 *
 * The box and the ellipse are left out for a different reason: the cell
 * under the pointer is not one of the cells they write. The ellipse's is
 * the centre, which is the one place on the shape that is certainly
 * empty, and the box's is a corner that only becomes a corner once the
 * drag has begun. A glyph shown there is a promise about a cell nothing
 * is going to be written to -- and once the drag is under way, both
 * shapes preview every cell they will set down, which is a better answer
 * than one cell outlined under the hand.
 *
 * Fill is left out because it acts on more than the cell under the
 * pointer: it outlines the whole region it would reach instead.
 */
const OUTLINED_TOOLS = new Set<ToolId>(["brush", "line", "erase", "dropper"]);

/** One full dash period of the selection's marching ants, in pixels. */
const ANT_PERIOD = 8;
/**
 * How fast the ants crawl, in pixels per second. They step a whole pixel
 * at a time: a fractional phase leaves the dash ends between pixels, and
 * the antialiasing shimmers as it moves.
 */
const ANT_SPEED = 16;

/** The bit `buttons` sets while a pen's eraser end is on the surface. */
const PEN_ERASER = 32;

/**
 * Which button a press is, as the gestures count them.
 *
 * A pen turned over to its eraser end is the right button, so it erases
 * the way a right-drag does. Browsers report it as button 5, or with some
 * pens only by the eraser bit in `buttons`; either way, taken as the left
 * button it drew with the end meant for rubbing out.
 */
function gestureButton(event: React.MouseEvent | MouseEvent): number {
  if (event.button === 5 || (event.buttons & PEN_ERASER) !== 0) return 2;
  return event.button;
}

export function CanvasView(): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const entryRef = useRef<HTMLInputElement>(null);
  /** Whether an input method is composing in the entry field. */
  const composingRef = useRef(false);
  /** Hand what the entry field holds to the plate, and empty it. */
  const takeEntry = (field: HTMLInputElement) => {
    const text = field.value;
    field.value = "";
    if (text !== "") store.insertText(text);
  };
  // Whether the keyboard brought the focus here, which is when it is ringed.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  // Whether typing would land here. The cursor is solid and blinks only
  // then; behind a dialog, a field or a window that has the keys it is a
  // still outline, the way a terminal draws its cursor when it is not the
  // one being typed in.
  const hasKeys = useCanvasHasKeys();
  // Whether the last thing done was a key rather than a press, which is
  // what tells Tab arriving from a click handing the focus back.
  const byKeyRef = useRef(false);
  useEffect(() => {
    const key = () => {
      byKeyRef.current = true;
    };
    const press = () => {
      byKeyRef.current = false;
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", press, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", press, true);
    };
  }, []);
  const spaceRef = useRef(false);
  /** Whether the last press on the canvas was a pen's. */
  const byPenRef = useRef(false);
  /**
   * Read-only but for the Text tool under an Apple Pencil, or while Space
   * is held. iPadOS turns a pencil over a focused field into Scribble,
   * handwriting into the field, and the stroke meant for the plate is
   * taken as writing. macOS hides the pointer at every key typed into a
   * field until the mouse moves, and a held Space repeats, so the pointer
   * flickered all through a pan. The first press still hides it, since
   * the system decides before this sees the key. Keys still arrive at a
   * read-only field; only insertions do not.
   */
  const setEntryReadOnly = useCallback(() => {
    const entry = entryRef.current;
    if (!entry) return;
    entry.readOnly = (byPenRef.current || spaceRef.current) && store.getState().tool !== "type";
  }, [store]);
  /** Whether Alt is held, under which the painting tools pick up a cell. */
  const altRef = useRef(false);
  const antPhaseRef = useRef(0);
  const cursorOnRef = useRef(true);
  /** Whether blinking cells are lit, by the shared clock. */
  const blinkLitRef = useRef(true);
  const sizeRef = useRef({ width: 0, height: 0 });
  /** Always the current draw function, so the resize observer never goes stale. */
  const drawRef = useRef<() => void>(() => {});
  const topRulerRef = useRef<HTMLCanvasElement>(null);
  const leftRulerRef = useRef<HTMLCanvasElement>(null);
  /**
   * The rulers' contexts, asked for once. A canvas hands back the same
   * context every time in a browser, but the test stub hands out a new
   * one per call, and the plate's has to stay the latest one there.
   */
  const rulerContexts = useRef(new Map<HTMLCanvasElement, CanvasRenderingContext2D>());
  /** The rulers' colours and type, read off the stylesheet the first time they draw. */
  const rulerChromeRef = useRef<RulerChrome | null>(null);
  /**
   * Where the pointer is over the canvas, in canvas pixels, for the
   * rulers' markers. Kept out of the store: it changes on every pixel of
   * movement, and nothing but the rulers wants it at that grain.
   */
  const pointerRef = useRef<{ px: number; py: number } | null>(null);
  /** Always the current rulers draw, for the pointer handlers. */
  const drawRulersRef = useRef<() => void>(() => {});
  const { plate, viewport, prefs, selection, cursor, drag, hover } = state;
  /** The active layer's stencil, while it is doing anything. */
  const layer = activeLayer(plate);
  const activeMask = layer.mask && layer.maskEnabled ? layer.mask : null;
  /** The picture being traced from, once it has decoded. */
  const referenceImage = useReferenceImage(store, plate.reference?.src ?? null);

  /** Translate a pointer event into the information gestures need. */
  const describe = useCallback(
    (event: React.MouseEvent | MouseEvent): PointerInfo => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const metrics = measureCell(plate.font, canvas.getContext("2d"));
      // The on-screen keys count as the keyboard's, down or latched.
      const held = store.heldModifiers();
      return {
        cell: pixelToCell(px, py, metrics, viewport),
        px,
        py,
        button: gestureButton(event),
        shiftKey: event.shiftKey || held.shift,
        altKey: event.altKey || held.alt,
        accelKey: event.metaKey || event.ctrlKey || held.accel,
        spaceKey: spaceRef.current,
        metrics,
      };
    },
    [plate.font, viewport],
  );

  // Where a character dragged out of a list would land: the plate cell
  // under the point, when it is the canvas there and not a window over it.
  useEffect(() => {
    setCanvasHitTest((clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas || document.elementFromPoint(clientX, clientY) !== canvas) return null;
      const { cell } = describe({ clientX, clientY, button: 0 } as MouseEvent);
      const { width, height } = store.getState().plate;
      return cell.x >= 0 && cell.y >= 0 && cell.x < width && cell.y < height ? cell : null;
    });
    return () => {
      setCanvasHitTest(null);
    };
  }, [describe, store]);

  /**
   * Match the backing store to the element and the device pixel ratio.
   *
   * Returns true when it had to change something. Setting a canvas's
   * width or height wipes it, so this is only done when the numbers
   * disagree, and whoever called then redraws.
   */
  const syncBacking = (): boolean => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return false;
    const ratio = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;
    sizeRef.current = { width, height };
    const backingWidth = Math.max(1, Math.round(width * ratio));
    const backingHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width === backingWidth && canvas.height === backingHeight) return false;
    canvas.width = backingWidth;
    canvas.height = backingHeight;
    return true;
  };
  const syncRef = useRef(syncBacking);
  syncRef.current = syncBacking;

  /*
   * Keep some of the plate in view. Panning, zooming and the view changing
   * size can each carry it off, so all of them come through here rather
   * than the store, which does not know how big the view is until it is
   * told here.
   */
  const keepInView = () => {
    const { width, height } = sizeRef.current;
    if (width === 0) return;
    const { plate, viewport } = store.getState();
    const metrics = measureCell(plate.font, canvasRef.current?.getContext("2d") ?? null);
    store.setViewMetrics(width, height, metrics.cellWidth, metrics.cellHeight);
    const next = clampViewport(viewport, plate.width, plate.height, metrics, width, height);
    if (next !== viewport) store.setViewport(next);
  };
  const keepInViewRef = useRef(keepInView);
  keepInViewRef.current = keepInView;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the view and the plate's size are what move it
  useLayoutEffect(() => {
    keepInViewRef.current();
  }, [viewport, plate.width, plate.height, plate.font]);

  /*
   * Resize the backing store when the element changes size, and when the
   * display does.
   *
   * The second is the one that used to be missed. A ResizeObserver says
   * nothing when the window moves to a screen of a different density --
   * an external monitor unplugged, a lid shut with one attached -- because
   * the element is the same size in CSS pixels. The ratio changes under
   * the canvas, every draw then paints at the new ratio into a store
   * sized for the old one, and the plate comes out small in the top-left
   * corner with the stale picture still around it. `draw` checks the
   * store on every pass now, so that could never last past the next
   * redraw; this listener makes the redraw happen at once rather than on
   * the next pointer move.
   */
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const resize = () => {
      syncRef.current();
      keepInViewRef.current();
      drawRef.current();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // A media query that matches the current ratio exactly stops matching
    // the moment the ratio changes, which is the only notification the
    // platform gives. Re-armed after each change for the new ratio.
    let media: MediaQueryList | null = null;
    const arm = () => {
      media?.removeEventListener("change", onRatioChange);
      media = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      media.addEventListener("change", onRatioChange);
    };
    const onRatioChange = () => {
      arm();
      resize();
    };
    arm();

    resize();
    return () => {
      observer.disconnect();
      media?.removeEventListener("change", onRatioChange);
    };
  }, []);

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Never draw into a store sized for another ratio; see the effect above.
    syncBacking();
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = sizeRef.current;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const metrics = measureCell(plate.font, ctx);
    const theme = plateTheme(plate);
    const frame = plate.frame.enabled ? store.borderRect() : null;
    // The thirds are of where the art goes: inside the border, rule or no
    // rule, or the whole sheet when there is no frame or no room for one.
    // The lines run on out to the middle of the border's cells, so they
    // meet its rule, or to the canvas edge when there is no frame.
    const inside = frame ? borderInterior(frame) : null;
    const sheet = { x: 0, y: 0, width: plate.width, height: plate.height };
    const thirds = !prefs.showGuides
      ? null
      : frame && inside && inside.width > 0 && inside.height > 0
        ? {
            area: inside,
            reach: {
              x: frame.x + 0.5,
              y: frame.y + 0.5,
              width: frame.width - 1,
              height: frame.height - 1,
            },
          }
        : { area: sheet, reach: sheet };
    // In Plaintext, the plain grid: the scene and the preview under a gesture
    // both draw from it, so a write lands as Plaintext would show it.
    const composited = store.shown();
    const paint = store.context();
    // A character carried out of a list stands in for the brush's own,
    // which is what the drop will write.
    const carried = state.charDrag?.cell ? state.charDrag.char : null;
    const cellFor = (x: number, y: number) => {
      if (carried === null) return store.brushCell(store.cellAt(x, y));
      return { ...store.brushCell(store.cellAt(x, y), "paint"), char: carried };
    };
    // The scene as drawn, which is what a preview cell with a transparent
    // slot would end up showing through to.
    const under = (x: number, y: number) => getCell(composited, x, y);
    const plain = prefs.canvasView === "plaintext";
    const plan = fillPlan();
    const tool = plan ? null : (charDragCursor() ?? toolCursor());

    const backdrop = backdropColor(defaultHex(theme, "bg", plate.defaultColors), prefs.backdrop);
    const scene: RenderScene = {
      grid: composited,
      theme,
      defaultColors: plate.defaultColors,
      paper: plate.backgroundVisible,
      checker: true,
      metrics,
      viewport,
      // A held block is outlined from its own shape, which runs on past
      // the plate's edges where the block hangs over them. The selection
      // is cut to the plate, so the ants would stop at the edge, or go
      // altogether with the block carried wholly off it.
      selection: state.floating ? state.floating.shape : selection,
      selectionAt: state.floating?.at,
      antPhase: antPhaseRef.current,
      cursor: state.tool === "type" || state.cursorShown ? cursor : null,
      cursorStyle: hasKeys ? prefs.cursorStyle : "outline",
      cursorVisible: cursorOnRef.current,
      blinkLit: blinkLitRef.current,
      thirds,
      showGrid: prefs.showGrid,
      showCanvasEdge: true,
      backdrop,
      // The crop area is the canvas there is about to be, so it is drawn
      // as one: see `RenderScene.sheet`.
      sheet: state.crop,
      pixelRatio: ratio,
      maskWash: prefs.showMask ? activeMask : null,
      grayscale: prefs.canvasView === "grayscale",
      // Hidden means hidden under every tool, its own included -- the
      // tool turns the switch back on when it is picked up.
      reference:
        prefs.showReference && plate.reference && referenceImage
          ? {
              image: referenceImage,
              rect: referenceRect(plate.reference),
              opacity: plate.reference.opacity,
            }
          : null,
    };
    const preview: PreviewContext = {
      theme,
      defaultColors: plate.defaultColors,
      metrics,
      viewport,
      pixelRatio: ratio,
      backdrop,
      paint,
      cellFor,
      under,
      shapeStyle: state.shapeStyle,
      // Measured for the glyph the write will lay, as the write is: an
      // emoji nib is counted in whole emoji.
      nib: toolNib(state.tool, state.nib),
      nibSpan: store.brushSpan(),
      pasteMode: prefs.pasteMode,
      visible: visibleRange(scene, width, height),
      grayscale: prefs.canvasView === "grayscale",
      plain,
    };
    // Everything on its way into the plate, drawn by the scene in place of
    // the cells it covers, so none of what it covers shows past it.
    renderScene(
      ctx as unknown as Canvas2D,
      {
        ...scene,
        overlay: previewCells({ floating: state.floating, drag, plan, cursor: tool }, preview),
      },
      width,
      height,
    );
    /*
     * The guides, over the art and under everything a gesture is doing.
     *
     * Hidden means hidden, under every tool including their own: a switch
     * that one tool quietly ignored would be a switch you could not trust.
     * Picking the Spline tool up turns them back on, so the only way to
     * be holding it with nothing on screen is to have just said so.
     */
    if (prefs.showSplines) {
      drawSplines(
        ctx as unknown as Canvas2D,
        {
          splines: plate.splines,
          draft: state.draft,
          activeId: state.activeSpline?.id ?? null,
          activePoint: state.activeSpline?.point ?? null,
          editing: state.tool === "spline",
          pointer: state.splinePointer,
        },
        preview,
      );
    }
    // The part of a held block the scene cannot draw: whatever hangs off
    // the plate, and the wash on blanks that will clear what they cover.
    if (state.floating) drawFloating(ctx as unknown as Canvas2D, state.floating, preview);
    drawDragPreview(ctx as unknown as Canvas2D, drag, preview);
    // The crop frame is drawn from the state rather than from a drag,
    // because it stands between gestures: that is the whole of what makes
    // it a frame rather than a rectangle you get one attempt at.
    if (state.crop) drawCropFrame(ctx as unknown as Canvas2D, state.crop, preview);
    // The picture's handles, while the tool that moves it is in hand.
    if (state.tool === "reference" && prefs.showReference && plate.reference) {
      drawReferenceFrame(ctx as unknown as Canvas2D, referenceRect(plate.reference), preview);
    }
    if (state.highlight) drawHighlight(ctx as unknown as Canvas2D, state.highlight.rect, preview);
    if (plan) drawFillPreview(ctx as unknown as Canvas2D, plan, preview);
    else drawToolCursor(ctx as unknown as Canvas2D, tool, preview);
    drawRulers();
  };

  /**
   * Draw both rulers.
   *
   * Separate from the plate's draw so a pointer move can repaint the
   * markers alone. Each ruler is lined up with the plate canvas by where
   * the two actually sit on screen, rather than by the frame's layout,
   * so the sunken edge between them is accounted for whatever it is.
   */
  const drawRulers = () => {
    const plateCanvas = canvasRef.current;
    if (!plateCanvas) return;
    const ratio = window.devicePixelRatio || 1;
    const at = plateCanvas.getBoundingClientRect();
    const pointer = pointerRef.current;
    rulerChromeRef.current ??= rulerChrome(getComputedStyle(document.documentElement));
    const chrome = rulerChromeRef.current;

    const rulers: Array<[HTMLCanvasElement | null, RulerAxis]> = [
      [topRulerRef.current, "horizontal"],
      [leftRulerRef.current, "vertical"],
    ];
    for (const [ruler, axis] of rulers) {
      if (!ruler) continue;
      let ctx = rulerContexts.current.get(ruler);
      if (!ctx) {
        const fresh = ruler.getContext("2d");
        if (!fresh) continue;
        ctx = fresh;
        rulerContexts.current.set(ruler, ctx);
      }
      // Measured here rather than on the plate's canvas, so a pointer move
      // never asks the plate for a context it is not about to draw into.
      const metrics = measureCell(plate.font, ctx);
      const width = ruler.clientWidth;
      const height = ruler.clientHeight;
      const backingWidth = Math.max(1, Math.round(width * ratio));
      const backingHeight = Math.max(1, Math.round(height * ratio));
      if (ruler.width !== backingWidth) ruler.width = backingWidth;
      if (ruler.height !== backingHeight) ruler.height = backingHeight;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      const rect = ruler.getBoundingClientRect();
      const horizontal = axis === "horizontal";
      const shift = horizontal ? at.left - rect.left : at.top - rect.top;
      const origin = shift + (horizontal ? viewport.offsetX : viewport.offsetY);
      const cellPx = (horizontal ? metrics.cellWidth : metrics.cellHeight) * viewport.zoom;
      const count = horizontal ? plate.width : plate.height;
      const length = horizontal ? width : height;
      const marker = pointer ? shift + (horizontal ? pointer.px : pointer.py) : null;
      drawRuler(
        ctx as unknown as RulerContext,
        axis,
        rulerTicks(origin, cellPx, count, length, axis),
        length,
        marker,
        chrome,
      );
    }
  };

  /**
   * The cell a painting tool would act on, or null when there is nothing
   * to outline. Erase and the dropper act on whatever glyph is already
   * there, so they take their width from the plate rather than the brush.
   */
  const toolCursor = (): ToolCursor | null => {
    // With Alt held a painting tool picks up the cell, so it shows what
    // the Dropper shows rather than a brush it is not about to use.
    const tool = picking() ? "dropper" : state.tool;
    if (!hover || !OUTLINED_TOOLS.has(tool)) return null;
    // Erase and the dropper act on whatever is already there, and a drag
    // on the right button erases whatever the tool normally does; none of
    // them write the brush, so none of them should advertise it.
    const erasingDrag =
      (drag?.kind === "paint" || drag?.kind === "line" || drag?.kind === "shape") && drag.erasing;
    const reads = tool === "erase" || tool === "dropper" || erasingDrag;
    const cell = reads ? null : store.brushCell(store.cellAt(hover.x, hover.y));

    // The dropper only samples, so it works anywhere -- including over the
    // border. Everything else writes, and an outline over a cell that
    // refuses the write promises something that will not happen.
    const writes = tool !== "dropper";
    if (writes) {
      const paint = store.context();
      const allowed = cell
        ? canPlace(paint, hover.x, hover.y, cell)
        : canPaint(paint, hover.x, hover.y);
      if (!allowed) return null;
    }

    const span = reads
      ? cellWidth(getCell(store.composited(), hover.x, hover.y).char)
      : cellWidth(cell!.char);
    const nib = usesNib(tool, state.shapeStyle) ? toolNib(tool, state.nib) : SINGLE_CELL;
    // Erase and the dropper do not write the brush, so they are not
    // counted in its glyphs either.
    const nibSpan = reads ? 1 : store.brushSpan();
    // Mid-stroke the mark lands on the stroke's lattice, not on a fresh
    // one taken from the block under the pointer.
    const phase = drag?.kind === "paint" ? bareLattice(drag.phase) : EMPTY_PHASE;
    // A wide glyph only starts on every second column of that lattice, and
    // an emoji nib's glyphs are all on the pointer's own, so over the tail
    // of one it lays nothing and would outline nothing. Outline the glyphs
    // the pointer is resting in instead.
    const offLattice =
      nibSpan === 2 && phase.anchor !== null && Math.abs(hover.x - phase.anchor) % 2 !== 0;
    const x = offLattice ? hover.x - 1 : hover.x;
    return { x, y: hover.y, span: Math.max(1, span), cell, nib, nibSpan, phase };
  };

  /**
   * A character dragged out of a list, shown where it would drop as a
   * one-cell brush of it would show: written in the brush's colours, and
   * outlined. Over a cell that would refuse it, nothing.
   */
  const charDragCursor = (): ToolCursor | null => {
    const at = state.charDrag?.cell;
    if (!state.charDrag || !at) return null;
    const cell = {
      ...store.brushCell(store.cellAt(at.x, at.y), "paint"),
      char: state.charDrag.char,
    };
    if (!canPlace(store.context(), at.x, at.y, cell)) return null;
    const span = cellWidth(cell.char);
    return {
      x: at.x,
      y: at.y,
      span: Math.max(1, span),
      cell,
      nib: SINGLE_CELL,
      nibSpan: span === 2 ? 2 : 1,
      phase: EMPTY_PHASE,
    };
  };

  /** Whether a press now would pick up the cell rather than paint: Alt with a painting tool. */
  const picking = () => altRef.current && !drag && PICKS_WITH_ALT.has(state.tool);

  /**
   * What the fill being pressed would do, while the press is still in the
   * region it would reach. Nothing on a hover: the region is shown once
   * the button is down, and the fill lands on release.
   */
  const fillPlan = (): FillPlan | null => (drag?.kind === "fill" && drag.inside ? drag.plan : null);

  // Redraw after every render. Renders only happen when state changes, and
  // tracking dependencies by hand would miss in-place writes to layer grids,
  // which leave the plate reference untouched.
  useLayoutEffect(() => {
    drawRef.current = draw;
    drawRulersRef.current = drawRulers;
    draw();
  });

  // Crawl the selection's marching ants. Only while there is a selection to
  // crawl, and only when they have moved a pixel -- the whole scene redraws
  // each step, and nothing between the steps would look any different.
  const holding = state.floating !== null;
  useEffect(() => {
    if (!selection && !holding) {
      antPhaseRef.current = 0;
      return;
    }
    let frame = 0;
    const step = (now: number) => {
      const phase = Math.floor((now / 1000) * ANT_SPEED) % ANT_PERIOD;
      if (phase !== antPhaseRef.current) {
        antPhaseRef.current = phase;
        drawRef.current();
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [selection, holding]);

  // Turn the blinking cells with the shared clock, so they keep step with
  // the preview window and every other view of the plate. Only while
  // something on the plate blinks; otherwise the clock is not running.
  const blinking = useBlinking();
  useEffect(() => {
    if (!blinking) {
      blinkLitRef.current = true;
      drawRef.current();
      return;
    }
    blinkLitRef.current = blinkLit(Date.now());
    drawRef.current();
    const stop = onBlink((lit) => {
      blinkLitRef.current = lit;
      drawRef.current();
    });
    return () => {
      stop();
      blinkLitRef.current = true;
    };
  }, [blinking]);

  // Blink the cursor while the canvas has the keys, unless its style
  // holds steady, and restart the cycle
  // lit whenever it moves so typing never leaves it dark at the moment you
  // look for it. The cursor position is a trigger for restarting the
  // blink, not a value read in the effect. Its own timer rather than the
  // shared clock, at the same rate: see `blink.ts`.
  const blinkAllowed = useBlinkAllowed();
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (state.tool !== "type" || !cursorBlinks(prefs.cursorStyle) || !blinkAllowed || !hasKeys) {
      // Lit, and drawn so if it stopped dark.
      if (!cursorOnRef.current) {
        cursorOnRef.current = true;
        drawRef.current();
      }
      return;
    }
    cursorOnRef.current = true;
    drawRef.current();
    const timer = setInterval(() => {
      cursorOnRef.current = !cursorOnRef.current;
      drawRef.current();
    }, BLINK_HALF_MS);
    return () => {
      clearInterval(timer);
    };
  }, [state.tool, prefs.cursorStyle, blinkAllowed, hasKeys, cursor.x, cursor.y]);

  const fitToWindow = useCallback(
    (maxZoom: number) => {
      const { width, height } = sizeRef.current;
      if (width === 0) return;
      const metrics = measureCell(plate.font, canvasRef.current?.getContext("2d") ?? null);
      const zoom = Math.min(maxZoom, fitZoom(plate.width, plate.height, metrics, width, height));
      store.setViewport(centerViewport(plate.width, plate.height, metrics, zoom, width, height));
    },
    [plate.width, plate.height, plate.font, store],
  );

  // Fit the plate into view the first time, and whenever a new one is opened.
  const fittedFor = useRef("");
  const heldView = useRef(0);
  useLayoutEffect(() => {
    const key = `${plate.width}x${plate.height}`;
    if (sizeRef.current.width === 0) return;
    // A view put back as it was before a reload stands: the plate that
    // came back with it is not fitted over it.
    const request = state.viewRequest;
    if (request.kind === "hold" && request.id !== heldView.current) {
      heldView.current = request.id;
      fittedFor.current = key;
      return;
    }
    if (fittedFor.current === key) return;
    fittedFor.current = key;
    // Cap the automatic fit, so a tiny plate does not open enormous.
    fitToWindow(2);
  }, [plate.width, plate.height, fitToWindow, state.viewRequest]);

  /*
   * An asked-for fit, which is not capped the way the opening one is, or
   * cells to scroll into view. The viewport is read from the store rather
   * than this render, so a reveal that lands in the same frame as another
   * change of view starts from where that one left it.
   */
  const lastViewRequest = useRef(state.viewRequest.id);
  useLayoutEffect(() => {
    const request = state.viewRequest;
    if (request.id === lastViewRequest.current) return;
    lastViewRequest.current = request.id;
    if (request.kind === "hold") return;
    if (request.kind === "fit") {
      fitToWindow(Number.POSITIVE_INFINITY);
      return;
    }
    const { width, height } = sizeRef.current;
    if (width === 0) return;
    const metrics = measureCell(plate.font, canvasRef.current?.getContext("2d") ?? null);
    const viewport = store.getState().viewport;
    const next = revealViewport(viewport, metrics, request.rect, width, height);
    if (next !== viewport) store.setViewport(next);
  }, [state.viewRequest, fitToWindow, plate.font, store]);

  // The entry field sits on the text cursor's cell, unseen, because an
  // input method opens its list of candidates beside the field it is
  // typing into, and the place for that is where the character will land.
  useLayoutEffect(() => {
    const entry = entryRef.current;
    if (!entry) return;
    const metrics = measureCell(plate.font, canvasRef.current?.getContext("2d") ?? null);
    const at = cellToPixel(cursor.x, cursor.y, metrics, viewport);
    const height = Math.round(metrics.cellHeight * viewport.zoom);
    // Kept inside the view: a browser scrolls a focused field into sight,
    // and would scroll the canvas's container to reach one off its edge.
    const { width: viewWidth, height: viewHeight } = sizeRef.current;
    const x = Math.max(0, Math.min(Math.round(at.x), viewWidth - 1));
    const y = Math.max(0, Math.min(Math.round(at.y), viewHeight - height));
    entry.style.left = `${x}px`;
    entry.style.top = `${y}px`;
    entry.style.height = `${height}px`;
  }, [cursor.x, cursor.y, viewport, plate.font]);

  // The crop cursor is set on the element, so nothing else would take it
  // off again when the tool is put down.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (state.tool === "crop") return;
    // A guide is placed where the pointer is rather than in a cell, so the
    // pointer has to say exactly where that is.
    canvas.style.cursor = state.tool === "spline" ? "crosshair" : "";
  }, [state.tool]);

  // Track the space bar for pan-anywhere, and release drags outside the canvas.
  useEffect(() => {
    // Alt changes what the pointer shows, so a change of it redraws.
    const holdAlt = (held: boolean) => {
      if (altRef.current === held) return;
      altRef.current = held;
      drawRef.current();
    };
    const down = (event: KeyboardEvent) => {
      if (
        event.code === "Space" &&
        !isTextEntry(event.target) &&
        !controlTakesKey(event.target, event)
      ) {
        spaceRef.current = true;
        setEntryReadOnly();
      }
      holdAlt(event.altKey);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        spaceRef.current = false;
        setEntryReadOnly();
      }
      holdAlt(event.altKey);
    };
    const blur = () => {
      spaceRef.current = false;
      setEntryReadOnly();
      holdAlt(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [setEntryReadOnly]);

  /**
   * A double-click, or a finger's double tap: it ends the path being drawn
   * with the Spline tool, and applies the crop from inside its frame.
   */
  const doubleClickAt = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const live = store.getState();
    // Mid-path this ends the path, the gesture a pen tool has.
    if (live.tool === "spline") {
      splineDoubleClick(store);
      return;
    }
    // Double-clicking inside the frame applies it, which is how a
    // crop ends in every other editor and costs no reach for a key.
    if (live.tool !== "crop" || !live.crop) return;
    const info = describe(event);
    const view = cropView(info.metrics, live.viewport);
    if (cropGripAt(live.crop, info.px, info.py, view) === "move") commitCrop(store);
  };

  /** The latest of what the gestures call back into, which outlive a render. */
  const latestRef = useRef({ describe, doubleClickAt });
  latestRef.current = { describe, doubleClickAt };
  /** Whether the last press on the canvas was a finger's. */
  const byTouchRef = useRef(false);
  /*
   * Fingers go through here first, which sorts a stroke from a pinch, a
   * pan or a tap of two fingers, and hands the tools only what is theirs.
   * A pen and a mouse go straight to the tools.
   */
  const [gestures] = useState(
    () =>
      new TouchGestures<React.PointerEvent<HTMLCanvasElement>>({
        down: (event) => {
          pointerDown(store, latestRef.current.describe(event));
        },
        move: (event) => {
          pointerMove(store, latestRef.current.describe(event));
        },
        up: (event) => {
          pointerUp(store, latestRef.current.describe(event));
          store.releaseLatchedKeys();
        },
        cancel: () => {
          cancelDrag(store);
        },
        // What Alt-click does with a painting tool.
        pick: (event) => {
          const info = { ...latestRef.current.describe(event), altKey: true };
          pointerDown(store, info);
          pointerUp(store, info);
          store.releaseLatchedKeys();
        },
        doubleTap: (event) => {
          latestRef.current.doubleClickAt(event);
        },
        pan: (dx, dy) => {
          store.panBy(dx, dy);
        },
        zoom: (factor, clientX, clientY) => {
          const rect = canvasRef.current?.getBoundingClientRect();
          if (!rect) return;
          const zoom = store.getState().viewport.zoom * factor;
          store.zoomAround(zoom, clientX - rect.left, clientY - rect.top);
        },
        undo: () => {
          store.undo();
        },
        redo: () => {
          store.redo();
        },
        holdPicks: () => PICKS_WITH_ALT.has(store.getState().tool),
        fingersPan: () => store.getState().prefs.penOnly === true,
      }),
  );
  useEffect(() => () => gestures.reset(), [gestures]);

  // A pencil left the entry field read-only; the Text tool types into it.
  useEffect(() => {
    if (state.tool === "type" && entryRef.current) entryRef.current.readOnly = false;
  }, [state.tool]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2 && event.ctrlKey) return; // leave the context menu alone
    event.currentTarget.setPointerCapture(event.pointerId);
    // The entry field, not the container: it is what the system character
    // palette inserts into, and it has to hold the focus to receive that.
    byPenRef.current = event.pointerType === "pen";
    setEntryReadOnly();
    entryRef.current?.focus();
    byTouchRef.current = event.pointerType === "touch";
    if (event.pointerType === "touch") {
      gestures.down(event);
      return;
    }
    if (event.pointerType === "pen") store.noticePen();
    pointerDown(store, describe(event));
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    // Alt held down while the window was elsewhere says so here first.
    altRef.current = event.altKey;
    const info = describe(event);
    pointerRef.current = { px: info.px, py: info.py };
    drawRulersRef.current();
    if (event.pointerType === "touch") {
      gestures.move(event);
      return;
    }
    pointerMove(store, info);
    showPointerCursor(event.currentTarget, info);
  };

  /**
   * Say what the pointer would take hold of: the crop frame, the reference
   * image, or the selection.
   *
   * Set on the element rather than carried on the state: a hovered handle
   * put through the store would re-render the editor on every pixel of
   * mouse movement, and all that is wanted is a CSS property.
   */
  const showPointerCursor = (canvas: HTMLCanvasElement, info: PointerInfo) => {
    const live = store.getState();
    if (live.tool === "spline") return;
    if (live.tool === "select" || live.tool === "lasso") {
      // A block in hand is still in hand when the pointer outruns it.
      const moving = live.drag?.kind === "move" || (!live.drag && grabsSelection(live, info));
      canvas.style.cursor = moving ? "move" : "";
      return;
    }
    if (live.tool === "reference") {
      // The same handles as the crop frame, so the same cursors. Off the
      // picture there is nothing to take hold of, and the pointer says so
      // by being the plain one.
      const frame = live.prefs.showReference ? store.referenceFrame() : null;
      const grip =
        live.drag?.kind === "reference"
          ? live.drag.grip
          : frame
            ? cropGripAt(frame, info.px, info.py, cropView(info.metrics, live.viewport))
            : null;
      canvas.style.cursor = grip ? cropCursor(grip) : "";
      return;
    }
    if (live.tool !== "crop" || !live.crop) {
      canvas.style.cursor = "";
      return;
    }
    // Mid-drag the answer is whatever is in hand, which does not change
    // for having been dragged off the handle it started on.
    const grip =
      live.drag?.kind === "crop"
        ? live.drag.grip
        : cropGripAt(live.crop, info.px, info.py, cropView(info.metrics, live.viewport));
    canvas.style.cursor = cropCursor(grip);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (event.pointerType === "touch") {
      gestures.up(event);
      return;
    }
    const info = describe(event);
    pointerUp(store, info);
    store.releaseLatchedKeys();
    // A marquee just let go of ends with the pointer inside it.
    showPointerCursor(event.currentTarget, info);
  };

  /**
   * Trackpad pinch arrives as a wheel event with ctrlKey set; a plain wheel
   * scrolls. Either way the gesture should feel continuous.
   *
   * A two-finger swipe gives both axes at once and pans in both. A mouse
   * wheel gives only deltaY, so shift redirects it sideways -- the usual
   * way to scroll horizontally with one wheel.
   *
   * Every wheel event is the canvas's, so the browser is told to do
   * nothing with it: left alone, a pinch also zoomed the whole page and a
   * sideways swipe went Back. Electron turns both off for the desktop.
   *
   * A wheel held down to pan is easily tilted or rolled as it moves, so
   * the wheel does nothing while a pan drag is under way.
   */
  const handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    if (store.getState().drag?.kind === "pan") return;
    const rect = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;

    if (event.ctrlKey || event.metaKey) {
      const factor = 2 ** (-event.deltaY * ZOOM_SENSITIVITY * 4);
      store.zoomAround(store.getState().viewport.zoom * factor, px, py);
      return;
    }
    if (event.shiftKey && event.deltaX === 0) {
      store.panBy(-event.deltaY, 0);
      return;
    }
    store.panBy(-event.deltaX, -event.deltaY);
  };

  // The wheel is bound here rather than as a prop because React binds it
  // passive, and a passive listener cannot keep the browser from zooming
  // or navigating on the same gesture.
  const wheelRef = useRef(handleWheel);
  wheelRef.current = handleWheel;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      wheelRef.current(event);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    /*
     * The canvas, with the rulers set round its top and left. They are outside the sunken edge, in the frame, the way a
     * paint program's are, and come after the canvas in the document so
     * the plate's canvas is still the first one in it.
     */
    <div className="canvas-frame">
      <div
        ref={containerRef}
        className="canvas-area"
        data-tool={state.tool}
        data-panning={state.tool === "pan" || drag?.kind === "pan" ? "" : undefined}
        // Focusable, but not a stop for Tab: a press on the canvas lands
        // the focus here, as the browser's default for a press, and it is
        // passed on to the entry field, which is the stop. With the area a
        // stop too, Shift+Tab from the field came straight back to it.
        tabIndex={-1}
        role="application"
        aria-label="Canvas"
        data-keyboard-focus={keyboardFocus ? "" : undefined}
        onFocus={(event) => {
          if (event.target === event.currentTarget) {
            entryRef.current?.focus();
            return;
          }
          // Ringed, as any control is, when the keyboard brought it here.
          if (byKeyRef.current) setKeyboardFocus(true);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setKeyboardFocus(false);
          }
        }}
        onPointerDown={() => {
          setKeyboardFocus(false);
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={(event) => {
            if (event.pointerType === "touch") gestures.cancel(event);
            else cancelDrag(store);
          }}
          onDoubleClick={(event) => {
            // A finger's double tap was counted as it happened, and a
            // browser that sends its own dblclick as well would do it twice.
            if (byTouchRef.current) return;
            doubleClickAt(event);
          }}
          onPointerLeave={() => {
            pointerRef.current = null;
            drawRulersRef.current();
            store.setHover(null);
            // The path stops trailing something that is no longer there.
            store.setSplinePointer(null);
          }}
          onContextMenu={(event) => {
            event.preventDefault();
          }}
        />
        {/*
         * Where the system character palette puts what it inserts.
         *
         * macOS's Emoji & Symbols window does not send keystrokes. It sends
         * an insertion to whatever holds the focus, and a canvas is not
         * something anything can be inserted into, so picking an emoji did
         * nothing at all. This field is insertable-into: it takes the focus
         * the canvas would otherwise hold, and hands straight on to the
         * plate whatever turns up in it -- or, outside the Text tool, to the
         * brush. Every key the editor cares about is handled and prevented
         * before it can reach here, so what is left is exactly the
         * insertions.
         */}
        <input
          ref={entryRef}
          className="canvas-entry"
          {...{ [CANVAS_ENTRY_ATTR]: "" }}
          aria-label="Canvas"
          // The canvas's one stop for Tab, which goes on past it both ways.
          tabIndex={0}
          // On a touch screen, a focused field raises the on-screen
          // keyboard, and every press on the canvas focuses this one. Only
          // the Text tool wants it; the rest still take the focus, so a
          // hardware keyboard's keys and the character palette still land.
          inputMode={state.tool === "type" ? "text" : "none"}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onInput={(event) => {
            // Mid-composition the field holds a character still being
            // made -- a reading not yet converted, an accent waiting for
            // its letter -- which is left alone until it is finished.
            if ((event.nativeEvent as InputEvent).isComposing || composingRef.current) return;
            takeEntry(event.currentTarget);
          }}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false;
            takeEntry(event.currentTarget);
          }}
        />
      </div>
      <div className="ruler-corner" />
      <canvas ref={topRulerRef} className="ruler ruler-top" />
      <canvas ref={leftRulerRef} className="ruler ruler-left" />
      <PreviewWindow />
    </div>
  );
}
