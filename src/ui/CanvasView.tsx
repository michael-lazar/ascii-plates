import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { borderInterior } from "@/core/border";
import { defaultHex } from "@/core/colors";
import { cropCursor, cropGripAt, cropView } from "@/core/crop";
import { cellWidth, getCell } from "@/core/grid";
import { SINGLE_CELL } from "@/core/nib";
import { bareLattice, canPaint, canPlace, EMPTY_PHASE, type FillPlan } from "@/core/paint";
import { activeLayer, plateCellCleared, plateTheme } from "@/core/plate";
import { referenceRect } from "@/core/reference";
import {
  axisCells,
  describeRulerMark,
  edgePx,
  type MarkAxis,
  type RulerMark,
  type RulerView,
  rulerMarkAt,
  spanMiddle,
  spanWidth,
} from "@/core/rulerMarks";
import { selectAll } from "@/core/selection";
import { BLINK_HALF_MS, blinkLit, onBlink } from "@/render/blink";
import {
  type CellMetrics,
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
  drawRulerMarks,
  drawSplines,
  drawStampOutline,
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
  RULER_SIZE,
  type RulerAxis,
  type RulerChrome,
  type RulerContext,
  type RulerMarkView,
  rulerChrome,
  rulerTicks,
} from "@/render/rulers";
import {
  cancelDrag,
  canvasPointer,
  commitCrop,
  grabsSelection,
  holdShapeKeys,
  PICKS_WITH_ALT,
  type PointerInfo,
  pointerDown,
  pointerMove,
  pointerUp,
  splineDoubleClick,
} from "@/state/interactions";
import { beginRulerDrag, endRulerDrag, moveRulerDrag, type RulerDrag } from "@/state/rulerGesture";
import { type Floating, stampHold, type ToolId, toolNib, usesNib } from "@/state/types";
import { onAppearanceChange } from "@/ui/appearanceChange";
import { setCanvasHitTest } from "@/ui/charDrag";
import { CANVAS_ENTRY_ATTR, controlTakesKey, isTextEntry } from "@/ui/dom";
import { useBlinkAllowed, useBlinking, useCanvasHasKeys, useEditor, useStore } from "@/ui/hooks";
import { PreviewWindow } from "@/ui/PreviewWindow";
import { installCanvasPointers } from "@/ui/pointers";
import { RulerMenu } from "@/ui/RulerMenu";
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
 * under the pointer need not be one of the cells they write. It is a
 * corner that only becomes one once the drag has begun, and an ellipse
 * never covers its corners. A glyph shown there is a promise about a cell
 * nothing is going to be written to -- and once the drag is under way,
 * both shapes preview every cell they will set down, which is a better
 * answer than one cell outlined under the hand.
 *
 * Fill acts on more than the cell under the pointer, but that cell is
 * the one it matches, so it outlines the glyph there as the Dropper does.
 * The region itself is traced only while the button is held: drawn on
 * hover, it flickered over the art, and a finger has no hover.
 */
const OUTLINED_TOOLS = new Set<ToolId>(["brush", "line", "erase", "dropper", "fill", "stamp"]);

/** One full dash period of the selection's marching ants, in pixels. */
const ANT_PERIOD = 8;
/**
 * How fast the ants crawl, in pixels per second. They step a whole pixel
 * at a time: a fractional phase leaves the dash ends between pixels, and
 * the antialiasing shimmers as it moves.
 */
const ANT_SPEED = 16;

/**
 * What a ruler says in the status bar over its bare part.
 *
 * Only there, never as a tooltip: the pointer rests on a ruler to aim a
 * mark and drags along it to sweep a span, and a tooltip would pop up
 * mid-aim and cover the very ticks being read.
 */
const RULER_HINT = "Click to add a ruler mark.";
/** A mark or span as the status bar names one mid-sentence. */
const RULER_NOUN = { mark: "ruler mark", span: "span" } as const;

/** The ruler that counts along an axis: the top one columns, the left one rows. */
const RULER_AXIS: Record<MarkAxis, RulerAxis> = { x: "horizontal", y: "vertical" };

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
  /** Whether Shift is held, under which the selection tools add. */
  const shiftRef = useRef(false);
  /** Where the pointer was last over the canvas, for the Spline's Alt pointer, which depends on what is under it. */
  const pointerAtRef = useRef<{ px: number; py: number; metrics: CellMetrics } | null>(null);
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
  // The rulers' colours are read once; a new appearance reads them again.
  useEffect(
    () =>
      onAppearanceChange(() => {
        rulerChromeRef.current = null;
        drawRulersRef.current();
      }),
    [],
  );
  /** A press on a ruler, while the button is down. */
  const rulerDragRef = useRef<RulerDrag | null>(null);
  /**
   * The mark or span under the pointer on a ruler, whose number is shown
   * on a tag. Kept out of the store, as the pointer is.
   */
  const rulerHoverRef = useRef<{ axis: MarkAxis; index: number } | null>(null);
  /** What the status bar said before the pointer came onto a ruler, to put back after. */
  const rulerMessageRef = useRef<string | null>(null);
  /** A ruler's menu, open at a point, about the mark or span right-clicked. */
  const [rulerMenu, setRulerMenu] = useState<{
    x: number;
    y: number;
    index: number | null;
  } | null>(null);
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
    [plate.font, viewport, store],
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
    // The guides divide where the art goes: inside the border, rule or no
    // rule, or the whole sheet when there is no frame or no room for one.
    // The lines run on out to the middle of the border's cells, so they
    // meet its rule, or to the canvas edge when there is no frame.
    const inside = frame ? borderInterior(frame) : null;
    const sheet = { x: 0, y: 0, width: plate.width, height: plate.height };
    const divisions = prefs.guideDivisions;
    const guides = !prefs.showGuides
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
            divisions,
          }
        : { area: sheet, reach: sheet, divisions };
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
    // The Stamp's block where a click would lay it, held like a block in
    // hand so it is drawn as one.
    const ghost = stampGhost();
    const held = state.floating ?? ghost;

    const backdrop = backdropColor(prefs.backdrop, defaultHex(theme, "bg", plate.defaultColors));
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
      guides,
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
      cleared: plateCellCleared(plate, paint.layerId),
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
        overlay: previewCells({ floating: held, drag, plan, cursor: tool }, preview),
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
          carried: drag?.kind === "spline" && drag.grip.kind === "curve" ? drag.id : null,
          pointer: state.splinePointer,
        },
        preview,
      );
    }
    // The ruler marks, over the splines: they are lines to line things up
    // against, and the splines are curves to draw along.
    if (prefs.showRulerMarks || state.rulerEdit) {
      drawRulerMarks(
        ctx as unknown as Canvas2D,
        {
          marks: store.shownRulerMarks(),
          active: state.rulerEdit?.active ?? null,
          selected: state.rulerEdit ? null : store.selectedRulerMark(),
          deleting: state.rulerEdit?.deleting ?? false,
          width: plate.width,
          height: plate.height,
          viewWidth: width,
          viewHeight: height,
        },
        preview,
      );
    }
    // The part of a held block the scene cannot draw: whatever hangs off
    // the plate, and the wash on blanks that will clear what they cover.
    if (held) drawFloating(ctx as unknown as Canvas2D, held, preview);
    drawDragPreview(ctx as unknown as Canvas2D, drag, preview);
    const stampBox =
      drag?.kind === "stampGrab"
        ? drag.rect
        : ghost
          ? { ...ghost.at, width: ghost.grid.width, height: ghost.grid.height }
          : null;
    if (stampBox) drawStampOutline(ctx as unknown as Canvas2D, stampBox, preview);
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
    const pointer = pointerRef.current;
    rulerChromeRef.current ??= rulerChrome(getComputedStyle(document.documentElement));
    const chrome = rulerChromeRef.current;
    const live = store.getState();
    const shown = live.prefs.showRulerMarks || live.rulerEdit !== null;
    const marks = shown ? store.shownRulerMarks() : [];
    const held = live.rulerEdit?.active ?? null;
    // The selection is shown when no drag is: a drag has its own in hand.
    const selected = live.rulerEdit ? null : store.selectedRulerMark();

    for (const axis of ["x", "y"] as const) {
      const ruler = axis === "x" ? topRulerRef.current : leftRulerRef.current;
      if (!ruler) continue;
      let ctx = rulerContexts.current.get(ruler);
      if (!ctx) {
        const fresh = ruler.getContext("2d");
        if (!fresh) continue;
        ctx = fresh;
        rulerContexts.current.set(ruler, ctx);
      }
      const width = ruler.clientWidth;
      const height = ruler.clientHeight;
      const backingWidth = Math.max(1, Math.round(width * ratio));
      const backingHeight = Math.max(1, Math.round(height * ratio));
      if (ruler.width !== backingWidth) ruler.width = backingWidth;
      if (ruler.height !== backingHeight) ruler.height = backingHeight;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      const { view, shift } = rulerGeometry(axis, ruler, ctx);
      const horizontal = axis === "x";
      const length = horizontal ? width : height;
      const marker = pointer ? shift + (horizontal ? pointer.px : pointer.py) : null;
      const hover = rulerHoverRef.current;
      const hot = (index: number) =>
        held !== null ? index === held : hover?.axis === axis && hover.index === index;
      const views: RulerMarkView[] = [];
      for (const [index, mark] of marks.entries()) {
        if (mark.axis !== axis) continue;
        const faded = index === held && live.rulerEdit?.deleting === true;
        const chosen = index === selected;
        if (mark.kind === "mark") {
          const at = edgePx(mark.at, view);
          views.push({
            kind: "mark",
            at,
            label: String(mark.at),
            hot: hot(index),
            selected: chosen,
            faded,
          });
          continue;
        }
        const middle = spanMiddle(mark);
        views.push({
          kind: "span",
          start: edgePx(mark.start, view),
          end: edgePx(mark.end, view),
          label: String(spanWidth(mark)),
          middle:
            middle.kind === "edge"
              ? { kind: "edge", at: edgePx(middle.at, view) }
              : { kind: "cell", from: edgePx(middle.at, view), to: edgePx(middle.at + 1, view) },
          hot: hot(index),
          selected: chosen,
          faded,
        });
      }
      drawRuler(
        ctx as unknown as RulerContext,
        RULER_AXIS[axis],
        rulerTicks(view.origin, view.cellPx, view.cells, length, RULER_AXIS[axis]),
        length,
        marker,
        chrome,
        views,
      );
    }
  };

  /**
   * Where a ruler's cells are, along it, and how far its own left or top
   * is from the plate canvas's. Lined up by where the two actually sit on
   * screen, so the sunken edge between them is accounted for.
   */
  const rulerGeometry = (
    axis: MarkAxis,
    ruler: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D | null,
  ): { view: RulerView; shift: number } => {
    const { plate, viewport } = store.getState();
    // Measured on the ruler rather than the plate's canvas, so a pointer
    // move never asks the plate for a context it is not about to draw into.
    const metrics = measureCell(plate.font, ctx);
    const at = canvasRef.current?.getBoundingClientRect();
    const rect = ruler.getBoundingClientRect();
    const horizontal = axis === "x";
    const shift = at ? (horizontal ? at.left - rect.left : at.top - rect.top) : 0;
    return {
      shift,
      view: {
        origin: shift + (horizontal ? viewport.offsetX : viewport.offsetY),
        cellPx: (horizontal ? metrics.cellWidth : metrics.cellHeight) * viewport.zoom,
        cells: axisCells(plate, axis),
      },
    };
  };

  /** A pointer event on a ruler, as distances along it and across it from its outer edge. */
  const rulerPoint = (event: React.PointerEvent<HTMLCanvasElement>, axis: MarkAxis) => {
    const ruler = event.currentTarget;
    const rect = ruler.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { view } = rulerGeometry(axis, ruler, rulerContexts.current.get(ruler) ?? null);
    return axis === "x" ? { along: x, across: y, view } : { along: y, across: x, view };
  };

  /** What the status bar says about the ruler under the pointer. */
  const sayOnRuler = (message: string) => {
    const now = store.getState().message;
    if (rulerMessageRef.current === null) rulerMessageRef.current = now;
    if (message !== now) store.setMessage(message);
  };

  /** The pointer's shape over a ruler: what a press there would take hold of. */
  const rulerCursor = (axis: MarkAxis, part: string | null, dragging: boolean): string => {
    if (part === "mark") return axis === "x" ? "ew-resize" : "ns-resize";
    if (part === "start" || part === "end") return axis === "x" ? "col-resize" : "row-resize";
    if (part === "body") return dragging ? "grabbing" : "grab";
    return "";
  };

  const handleRulerDown = (event: React.PointerEvent<HTMLCanvasElement>, axis: MarkAxis) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { along, across, view } = rulerPoint(event, axis);
    const live = store.getState();
    const drag = beginRulerDrag(live.plate.rulerMarks, axis, along, across, RULER_SIZE, view);
    // Hidden marks cannot be taken hold of; a press there adds a new one.
    if (!live.prefs.showRulerMarks) drag.hit = null;
    rulerDragRef.current = drag;
    rulerHoverRef.current = null;
    event.currentTarget.style.cursor = rulerCursor(axis, drag.hit?.part ?? null, true);
  };

  const handleRulerMove = (event: React.PointerEvent<HTMLCanvasElement>, axis: MarkAxis) => {
    const { along, across, view } = rulerPoint(event, axis);
    const drag = rulerDragRef.current;
    if (drag) {
      const edit = moveRulerDrag(drag, along, across, event.altKey, view);
      store.previewRulerMarks(edit);
      const held = edit && edit.active !== null ? edit.marks[edit.active] : null;
      if (edit?.deleting)
        sayOnRuler(drag.hit && held ? `Release to delete the ${RULER_NOUN[held.kind]}` : "");
      else if (held) sayOnRuler(describeRulerMark(held));
      return;
    }
    const live = store.getState();
    const hit = live.prefs.showRulerMarks
      ? rulerMarkAt(live.plate.rulerMarks, axis, along, view)
      : null;
    const was = rulerHoverRef.current;
    rulerHoverRef.current = hit ? { axis, index: hit.index } : null;
    event.currentTarget.style.cursor = rulerCursor(axis, hit?.part ?? null, false);
    const mark: RulerMark | undefined = hit ? live.plate.rulerMarks[hit.index] : undefined;
    sayOnRuler(mark ? describeRulerMark(mark) : RULER_HINT);
    if (was?.index !== rulerHoverRef.current?.index || was?.axis !== axis) drawRulersRef.current();
  };

  const handleRulerUp = (event: React.PointerEvent<HTMLCanvasElement>, axis: MarkAxis) => {
    const drag = rulerDragRef.current;
    if (!drag) return;
    rulerDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const { view } = rulerPoint(event, axis);
    const result = endRulerDrag(drag, store.getState().rulerEdit, view);
    if (result?.change)
      store.setRulerMarks(result.change.label, result.change.marks, result.selected);
    else {
      store.previewRulerMarks(null);
      if (result) store.selectRulerMark(result.selected);
    }
    handleRulerMove(event, axis);
  };

  const handleRulerLeave = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (rulerDragRef.current) return;
    event.currentTarget.style.cursor = "";
    rulerHoverRef.current = null;
    const before = rulerMessageRef.current;
    rulerMessageRef.current = null;
    if (before !== null) store.setMessage(before);
    drawRulersRef.current();
  };

  /** The props a ruler's canvas takes, for the axis it counts along. */
  const rulerProps = (axis: MarkAxis) => ({
    onPointerDown: (event: React.PointerEvent<HTMLCanvasElement>) => handleRulerDown(event, axis),
    onPointerMove: (event: React.PointerEvent<HTMLCanvasElement>) => handleRulerMove(event, axis),
    onPointerUp: (event: React.PointerEvent<HTMLCanvasElement>) => handleRulerUp(event, axis),
    onPointerCancel: () => {
      rulerDragRef.current = null;
      store.previewRulerMarks(null);
    },
    onPointerLeave: handleRulerLeave,
    onContextMenu: (event: React.MouseEvent<HTMLCanvasElement>) => {
      event.preventDefault();
      const ruler = event.currentTarget;
      const rect = ruler.getBoundingClientRect();
      const along = axis === "x" ? event.clientX - rect.left : event.clientY - rect.top;
      const { view } = rulerGeometry(axis, ruler, rulerContexts.current.get(ruler) ?? null);
      const live = store.getState();
      const hit = live.prefs.showRulerMarks
        ? rulerMarkAt(live.plate.rulerMarks, axis, along, view)
        : null;
      setRulerMenu({ x: event.clientX, y: event.clientY, index: hit?.index ?? null });
    },
  });

  /**
   * The cell a painting tool would act on, or null when there is nothing
   * to outline. Erase, the dropper and fill act on whatever glyph is
   * already there, so they take their width from the plate rather than
   * the brush.
   */
  const toolCursor = (): ToolCursor | null => {
    // With Alt held a painting tool picks up the cell, so it shows what
    // the Dropper shows rather than a brush it is not about to use. An
    // empty Stamp, or one about to pick up afresh, outlines the glyph a
    // click would take, as the Dropper does.
    const tool = picking() || stampPicking() ? "dropper" : state.tool;
    if (!hover || !OUTLINED_TOOLS.has(tool) || tool === "stamp") return null;
    // Erase and the dropper act on whatever is already there, and a drag
    // on the right button erases whatever the tool normally does; none of
    // them write the brush, so none of them should advertise it. Fill does
    // write it, but over a region, so one cell of it under the pointer
    // would say less than the glyph it is about to match.
    const erasingDrag =
      (drag?.kind === "paint" || drag?.kind === "line" || drag?.kind === "shape") && drag.erasing;
    const reads = tool === "erase" || tool === "dropper" || tool === "fill" || erasingDrag;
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

    const nib = usesNib(tool, state.shapeStyle) ? toolNib(tool, state.nib) : SINGLE_CELL;
    // The tools that read the cell take its width, not the brush's.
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
    // The dropper samples the glyph and fill matches it, so both go round
    // the whole of it rather than a brush-wide box.
    const wholeGlyph = tool === "dropper" || tool === "fill";
    return { x, y: hover.y, cell, nib, nibSpan, wholeGlyph, phase };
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
    return {
      x: at.x,
      y: at.y,
      cell,
      nib: SINGLE_CELL,
      nibSpan: cellWidth(cell.char),
      wholeGlyph: false,
      phase: EMPTY_PHASE,
    };
  };

  /**
   * Whether a press now would start picking up with the Stamp: it is
   * empty, or Alt is held, and nothing is in hand or under way.
   */
  const stampPicking = () =>
    state.tool === "stamp" &&
    !drag &&
    !state.floating &&
    (state.stamp === null || altRef.current || store.heldModifiers().alt);

  /**
   * The Stamp's loaded block under the pointer, held by its middle, as a
   * block in hand is drawn. Not while a press would pick up instead.
   */
  const stampGhost = (): Floating | null => {
    const { stamp } = state;
    if (state.tool !== "stamp" || !stamp || !hover || state.floating) return null;
    // Mid-stroke the blocks laid show for themselves, on their lattice.
    if (drag || altRef.current || store.heldModifiers().alt) return null;
    const hold = stampHold(stamp.width, stamp.height);
    const at = { x: hover.x - hold.x, y: hover.y - hold.y };
    return { grid: stamp, at, shape: selectAll(stamp.width, stamp.height), home: at, before: null };
  };

  /**
   * Put up the pointer for what a press would do with the keys held now:
   * the crosshair, the pipette, or the crosshair with a + or -. Marked on
   * the element, which the stylesheet turns into the picture, so a key
   * going down changes it without a render.
   */
  const showCanvasPointer = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const held = store.heldModifiers();
    const pointer = canvasPointer(
      store.getState(),
      { alt: altRef.current || held.alt, shift: shiftRef.current || held.shift },
      pointerAtRef.current,
    );
    if (pointer === "cross") delete canvas.dataset.pointer;
    else canvas.dataset.pointer = pointer;
  };
  const showCanvasPointerRef = useRef(showCanvasPointer);
  showCanvasPointerRef.current = showCanvasPointer;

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
    showCanvasPointer();
  });

  // The pointers are pictures drawn once, for the whole window.
  useEffect(() => {
    installCanvasPointers();
  }, []);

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
    canvas.style.cursor = "";
  }, [state.tool]);

  // Track the space bar for pan-anywhere, and release drags outside the canvas.
  useEffect(() => {
    // Alt changes what the pointer shows, so a change of it redraws.
    const holdAlt = (held: boolean) => {
      if (altRef.current === held) return;
      altRef.current = held;
      // The Stamp's switch shows the way Alt flips it.
      store.setAltDown(held);
      holdShapeKeys(store, { shift: shiftRef.current, alt: held });
      drawRef.current();
      showCanvasPointerRef.current();
    };
    // Shift changes the selection tools' pointer, and a shape being drawn.
    const holdShift = (held: boolean) => {
      if (shiftRef.current === held) return;
      shiftRef.current = held;
      holdShapeKeys(store, { shift: held, alt: altRef.current });
      showCanvasPointerRef.current();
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
      holdShift(event.shiftKey);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        spaceRef.current = false;
        setEntryReadOnly();
      }
      holdAlt(event.altKey);
      holdShift(event.shiftKey);
    };
    const blur = () => {
      spaceRef.current = false;
      setEntryReadOnly();
      holdAlt(false);
      holdShift(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [setEntryReadOnly, store]);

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
        fingersPan: () => store.getState().prefs.penSeen,
      }),
  );
  useEffect(() => () => gestures.reset(), [gestures]);

  // A pencil left the entry field read-only; the Text tool types into it.
  useEffect(() => {
    if (state.tool === "type" && entryRef.current) entryRef.current.readOnly = false;
  }, [state.tool]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2 && event.ctrlKey) return; // leave the context menu alone
    // A selected ruler mark holds Delete only until the canvas is used.
    store.selectRulerMark(null);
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
    shiftRef.current = event.shiftKey;
    const info = describe(event);
    pointerRef.current = { px: info.px, py: info.py };
    pointerAtRef.current = { px: info.px, py: info.py, metrics: info.metrics };
    drawRulersRef.current();
    if (event.pointerType === "touch") {
      gestures.move(event);
      return;
    }
    pointerMove(store, info);
    showPointerCursor(event.currentTarget, info);
    showCanvasPointer();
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
            pointerAtRef.current = null;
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
      <canvas ref={topRulerRef} className="ruler ruler-top" {...rulerProps("x")} />
      <canvas ref={leftRulerRef} className="ruler ruler-left" {...rulerProps("y")} />
      <PreviewWindow />
      {rulerMenu ? (
        <RulerMenu
          index={rulerMenu.index}
          at={rulerMenu}
          onClose={() => {
            setRulerMenu(null);
          }}
        />
      ) : null}
    </div>
  );
}
