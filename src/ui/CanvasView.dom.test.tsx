import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CROP_HANDLE_SIZE } from "@/core/crop";
import { rectSelection } from "@/core/selection";
import { shapeRect } from "@/core/shapes";
import { canvasContexts } from "@/test/setup";
import { drawAnywhere, layerCharAt, store as rawStore, renderUI } from "@/test/utils";
import { CanvasView } from "@/ui/CanvasView";
import { beginCharDrag } from "@/ui/charDrag";

/**
 * Cell geometry under the stub context: the reference glyph measures
 * 0.6em, so a 16px font with line height 1.2 gives 9.6 x 19.2 pixel cells.
 */
const CELL_WIDTH = 9.6;
const CELL_HEIGHT = 19.2;

/** Pixel coordinates at the middle of a cell, at zoom 1 with no offset. */
function at(x: number, y: number): { clientX: number; clientY: number } {
  return { clientX: (x + 0.5) * CELL_WIDTH, clientY: (y + 0.5) * CELL_HEIGHT };
}

function canvas(): HTMLCanvasElement {
  return document.querySelector("canvas") as HTMLCanvasElement;
}

/** Render, then pin the viewport so pixel maths is predictable. */
function setup() {
  const result = renderUI(<CanvasView />);
  act(() => {
    // Pin the viewport so pixel maths is predictable, and let these tests
    // reach the whole plate -- confinement has its own tests.
    rawStore.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 });
    drawAnywhere();
  });
  return result;
}

describe("CanvasView", () => {
  beforeEach(() => {
    canvasContexts.length = 0;
  });

  it("exposes the canvas as a labelled editing surface", () => {
    setup();

    const area = screen.getByRole("application", { name: "Canvas" });
    expect(area).toBeInTheDocument();
    // Its entry field is the stop for Tab; the area takes a press and
    // hands it on, and is not a stop of its own.
    expect(screen.getByLabelText("Canvas", { selector: "input" })).toHaveAttribute("tabindex", "0");
    expect(area).toHaveAttribute("tabindex", "-1");
  });

  it("rings the canvas when Tab reaches it, and not when it is clicked", () => {
    setup();
    const area = screen.getByRole("application", { name: "Canvas" });
    const entry = screen.getByLabelText("Canvas", { selector: "input" });

    // Tab: a key, and then the focus arriving at the entry field.
    fireEvent.keyDown(window, { key: "Tab" });
    act(() => {
      entry.focus();
    });
    expect(area).toHaveAttribute("data-keyboard-focus");

    fireEvent.pointerDown(area);
    expect(area).not.toHaveAttribute("data-keyboard-focus");

    // A press lands the focus on the area, which passes it on, unringed.
    act(() => {
      entry.blur();
      area.focus();
    });
    expect(entry).toHaveFocus();
    expect(area).not.toHaveAttribute("data-keyboard-focus");
  });

  it("resizes its backing store when the pixel ratio changes under it", () => {
    const { store } = setup();
    const before = canvas().width;
    const ratio = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");

    // The display changed density -- an external monitor unplugged -- and
    // nothing resized the element, so only a redraw notices.
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 2 });
    try {
      act(() => {
        store.setCursor(1, 1);
      });
      expect(canvas().width).toBe(before * 2);
    } finally {
      if (ratio) Object.defineProperty(window, "devicePixelRatio", ratio);
      else Reflect.deleteProperty(window, "devicePixelRatio");
    }
  });

  it("draws the plate on mount", () => {
    setup();

    // Every getContext hands out a fresh stub, and measuring takes some.
    const drew = canvasContexts.some((context) =>
      context.recordedCalls.some((call) => call.name === "fillRect"),
    );
    expect(drew).toBe(true);
  });

  it("draws the border glyphs the plate carries", () => {
    // Left to the font, the rules are set as text.
    act(() => {
      rawStore.setFont({ blocks: "font" });
      rawStore.setFrameEnabled(true);
    });
    setup();

    const drawn = canvasContexts.flatMap((context) => context.fillTexts.map((f) => f.text));
    // With its frame on, the default plate has a single-line border.
    expect(drawn).toContain("─");
    expect(drawn).toContain("│");
  });

  describe("the crop frame", () => {
    it("draws a handle at each corner and edge", () => {
      const { store } = setup();

      act(() => {
        store.setTool("crop");
      });

      const handles = canvasContexts.flatMap((context) =>
        context.recordedCalls.filter(
          (call) =>
            call.name === "strokeRect" &&
            call.args[2] === CROP_HANDLE_SIZE &&
            call.args[3] === CROP_HANDLE_SIZE,
        ),
      );
      expect(handles).toHaveLength(8);
    });

    it("washes what the crop cuts away on whole pixels, out to the paper's edge", () => {
      const { store } = setup();
      act(() => {
        // Off, so the area may go smaller than the frame would hold.
        store.setFrameEnabled(false);
        store.setTool("crop");
        store.setCropSize(7, 5);
      });

      // The plate is 50 by 16 cells of 9.6 by 19.2, so its paper ends at
      // 480 and, snapped, 307; the frame at 67.2 and 96, snapped to 67.
      // Unsnapped, the bottom band stopped at 307.2 and the side band
      // began at 67.2, a fraction off the cells drawn beside it.
      const fills = canvasContexts
        .at(-1)!
        .recordedCalls.filter((c) => c.name === "fillRect")
        .map((c) => c.args);
      expect(fills).toContainEqual([0, 96, 480, 211]);
      expect(fills).toContainEqual([67, 0, 413, 96]);
    });

    it("outlines where the frame's inside will fall", () => {
      const { store } = setup();
      act(() => {
        store.setFrameEnabled(true);
        store.setTool("crop");
      });

      // 50 by 16 cells of 9.6 by 19.2, with a margin of 4 by 2 and no
      // rule: the inside starts at 38.4 down and across, 42 by 12 cells.
      const outlines = canvasContexts
        .at(-1)!
        .recordedCalls.filter((c) => c.name === "strokeRect")
        .map((c) => c.args);
      expect(outlines).toContainEqual([38.5, 38.5, 403, 230]);
      // The margin round it is left clear: no band above the inside,
      // the canvas's width and the margin's two rows deep.
      const fills = canvasContexts
        .at(-1)!
        .recordedCalls.filter((c) => c.name === "fillRect")
        .map((c) => c.args);
      expect(fills).not.toContainEqual([0, 0, 480, 38]);

      act(() => {
        store.setFrameEnabled(false);
      });
      const unframed = canvasContexts
        .at(-1)!
        .recordedCalls.filter((c) => c.name === "strokeRect")
        .map((c) => c.args);
      expect(unframed).not.toContainEqual([38.5, 38.5, 403, 230]);
    });

    it("tags the crop area with its size", () => {
      const { store } = setup();
      act(() => {
        store.setTool("crop");
      });

      const { width, height } = store.getState().plate;
      const texts = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(texts).toContain(`${width}×${height}`);
    });

    it("says what the pointer would take hold of", () => {
      const { store } = setup();
      act(() => {
        store.setTool("crop");
      });

      // The frame starts around the whole canvas, so its top-left handle
      // is at the viewport's own origin.
      fireEvent.pointerMove(canvas(), { clientX: 0, clientY: 0 });
      expect(canvas().style.cursor).toBe("nwse-resize");

      fireEvent.pointerMove(canvas(), at(4, 4));
      expect(canvas().style.cursor).toBe("move");
    });

    it("applies the frame on a double-click inside it", () => {
      const { store } = setup();
      act(() => {
        store.setTool("crop");
        store.set({ crop: { x: 1, y: 1, width: 4, height: 3 } });
      });

      fireEvent.doubleClick(canvas(), at(2, 2));

      expect(store.getState().plate.width).toBe(4);
      expect(store.getState().plate.height).toBe(3);
    });

    it("leaves the canvas alone on a double-click outside it", () => {
      const { store } = setup();
      const before = store.getState().plate.width;
      act(() => {
        store.setTool("crop");
        store.set({ crop: { x: 0, y: 0, width: 2, height: 2 } });
      });

      fireEvent.doubleClick(canvas(), at(6, 6));

      expect(store.getState().plate.width).toBe(before);
    });
  });

  it("redraws when the plate changes", () => {
    const { store } = setup();
    const drawn = () => canvasContexts.flatMap((context) => context.fillTexts.map((f) => f.text));
    expect(drawn()).not.toContain("X");

    store.setCursor(5, 5);
    store.typeText("XYZ");

    // Looked for on every canvas: the plate is not always the last drawn.
    expect(drawn()).toContain("X");
  });

  it("places the cursor where the canvas was clicked", () => {
    const { store } = setup();

    fireEvent.pointerDown(canvas(), { ...at(6, 3), button: 0, pointerId: 1 });

    expect(store.getState().cursor).toMatchObject({ x: 6, y: 3 });
  });

  it("clamps a click past the plate edge back into it", () => {
    const { store } = setup();

    fireEvent.pointerDown(canvas(), { ...at(999, 999), button: 0, pointerId: 1 });

    const { plate, cursor } = store.getState();
    expect(cursor).toMatchObject({ x: plate.width - 1, y: plate.height - 1 });
  });

  it("tracks the hovered cell and clears it on leave", () => {
    const { store } = setup();

    fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });
    expect(store.getState().hover).toMatchObject({ x: 4, y: 2 });

    fireEvent.pointerLeave(canvas(), { pointerId: 1 });
    expect(store.getState().hover).toBeNull();
  });

  it("paints a stroke with the brush tool", () => {
    const { store } = setup();
    store.setTool("brush");
    store.setBrushChar("#");

    fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...at(2, 1), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...at(3, 1), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(3, 1), button: 0, pointerId: 1 });

    expect(layerCharAt(1, 1)).toBe("#");
    expect(layerCharAt(2, 1)).toBe("#");
    expect(layerCharAt(3, 1)).toBe("#");
  });

  it("makes a stroke one undo step", () => {
    const { store } = setup();
    store.setTool("brush");
    store.setBrushChar("#");

    fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...at(2, 1), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(2, 1), button: 0, pointerId: 1 });

    store.undo();

    expect(layerCharAt(1, 1)).toBe("");
    expect(layerCharAt(2, 1)).toBe("");
  });

  it("drags out a selection with the select tool", () => {
    const { store } = setup();
    store.setTool("select");

    fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...at(4, 3), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(4, 3), button: 0, pointerId: 1 });

    const selection = store.getState().selection;
    expect(selection).not.toBeNull();
    expect(selection!.bounds).toMatchObject({ x: 1, y: 1, width: 4, height: 3 });
  });

  it("shows the move pointer over a selection it could drag", () => {
    const { store } = setup();
    store.setTool("select");

    fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { ...at(4, 3), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(4, 3), button: 0, pointerId: 1 });
    expect(canvas().style.cursor).toBe("move");

    fireEvent.pointerMove(canvas(), at(6, 6));
    expect(canvas().style.cursor).toBe("");

    // Shift adds to the selection rather than taking hold of it.
    fireEvent.pointerMove(canvas(), { ...at(2, 2), shiftKey: true });
    expect(canvas().style.cursor).toBe("");

    fireEvent.pointerMove(canvas(), at(2, 2));
    expect(canvas().style.cursor).toBe("move");
  });

  it("abandons a drag when the pointer is cancelled", () => {
    const { store } = setup();
    store.setTool("select");

    fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
    fireEvent.pointerCancel(canvas(), { pointerId: 1 });

    expect(store.getState().drag).toBeNull();
  });

  it("picks up a cell with the dropper", () => {
    const { store } = setup();
    store.setCursor(5, 1);
    store.setBrushChar("Z");
    store.typeText("Z");
    store.setBrushChar("");
    store.setTool("dropper");

    fireEvent.pointerDown(canvas(), { ...at(5, 1), button: 0, pointerId: 1 });

    expect(store.getState().brush.char).toBe("Z");
  });

  it("pans on a middle-button drag whatever the tool", () => {
    const { store } = setup();
    store.setTool("brush");

    fireEvent.pointerDown(canvas(), { clientX: 100, clientY: 100, button: 1, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 140, clientY: 130, button: 1, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { clientX: 140, clientY: 130, button: 1, pointerId: 1 });

    const { viewport } = store.getState();
    expect(viewport.offsetX).toBeCloseTo(40);
    expect(viewport.offsetY).toBeCloseTo(30);
    // Panning must not have painted anything.
    expect(layerCharAt(10, 5)).toBe("");
  });

  it("ignores the wheel while the middle button pans", () => {
    const { store } = setup();
    act(() => {
      store.setViewport({ zoom: 1, offsetX: 100, offsetY: 100 });
    });

    fireEvent.pointerDown(canvas(), { clientX: 100, clientY: 100, button: 1, pointerId: 1 });
    fireEvent.wheel(canvas(), { deltaX: 15, deltaY: 25, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas(), { clientX: 100, clientY: 100, button: 1, pointerId: 1 });

    expect(store.getState().viewport.offsetX).toBeCloseTo(100);
    expect(store.getState().viewport.offsetY).toBeCloseTo(100);
  });

  it("pans while the space bar is held", () => {
    const { store } = setup();
    store.setTool("brush");

    fireEvent.keyDown(window, { code: "Space" });
    fireEvent.pointerDown(canvas(), { clientX: 50, clientY: 50, button: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 70, clientY: 50, button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { clientX: 70, clientY: 50, button: 0, pointerId: 1 });
    fireEvent.keyUp(window, { code: "Space" });

    expect(store.getState().viewport.offsetX).toBeCloseTo(20);
  });

  it("ignores the space bar while a text field has focus", () => {
    const { store } = setup();
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    store.setTool("brush");
    store.setBrushChar("#");

    fireEvent.keyDown(field, { code: "Space" });
    fireEvent.pointerDown(canvas(), { ...at(2, 2), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(2, 2), button: 0, pointerId: 1 });

    // The space went to the field, so the canvas painted rather than panned.
    expect(layerCharAt(2, 2)).toBe("#");
    field.remove();
  });

  it("scrolls the view on a plain wheel", () => {
    const { store } = setup();
    // Started clear of the edge, so keeping the plate in view stays out of it.
    act(() => {
      store.setViewport({ zoom: 1, offsetX: 100, offsetY: 100 });
    });

    fireEvent.wheel(canvas(), { deltaX: 15, deltaY: 25, clientX: 100, clientY: 100 });

    expect(store.getState().viewport.offsetX).toBeCloseTo(85);
    expect(store.getState().viewport.offsetY).toBeCloseTo(75);
  });

  it("stops scrolling with half the view still on the plate", () => {
    const { store } = setup();

    for (let i = 0; i < 50; i++) {
      fireEvent.wheel(canvas(), { deltaX: 0, deltaY: -1000, clientX: 100, clientY: 100 });
    }

    // The 600px view keeps its top half on the plate.
    expect(store.getState().viewport.offsetY).toBe(300);
  });

  it("zooms about the pointer on a pinch", () => {
    const { store } = setup();

    fireEvent.wheel(canvas(), { deltaY: -100, ctrlKey: true, clientX: 100, clientY: 100 });

    expect(store.getState().viewport.zoom).toBeGreaterThan(1);
  });

  it("keeps the wheel from the browser, which would zoom the page or go Back", () => {
    setup();

    // fireEvent returns false when the event was cancelled.
    expect(fireEvent.wheel(canvas(), { deltaY: -100, ctrlKey: true })).toBe(false);
    expect(fireEvent.wheel(canvas(), { deltaX: 40 })).toBe(false);
  });

  describe("the tool cursor", () => {
    /**
     * Inverted fills, the last of which is the tool cursor's own.
     *
     * The cursor is dotted: each dot a pixel square, all of them filled as
     * one path, so one outline is one `fill`.
     */
    function outlines() {
      return canvasContexts
        .at(-1)!
        .recordedCalls.filter((call) => call.name === "fill" && call.mode === "difference");
    }

    /** The dots of the cursor's own outline, as the pixel each one fills. */
    function outlineDots(): Array<[number, number]> {
      const calls = canvasContexts.at(-1)!.recordedCalls;
      const end = calls.findLastIndex((call) => call.name === "fill" && call.mode === "difference");
      if (end < 0) return [];
      const start = calls
        .slice(0, end)
        .map((call) => call.name)
        .lastIndexOf("beginPath");
      return calls
        .slice(start + 1, end)
        .filter((call) => call.name === "moveTo")
        .map((call) => call.args as [number, number]);
    }

    /** The pixels the outline runs along: its outermost dots on each side. */
    function outlineBox() {
      const dots = outlineDots();
      const xs = dots.map(([x]) => x);
      const ys = dots.map(([, y]) => y);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
    }

    it("outlines the hovered cell for the brush", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const box = outlineBox();
      expect(box.left).toBe(Math.round(4 * CELL_WIDTH));
      expect(box.top).toBe(Math.round(2 * CELL_HEIGHT));
      // One cell is four edges, and no more: every dot is on one of them.
      for (const [x, y] of outlineDots()) {
        const onSide = x === box.left || x === box.left + box.width;
        const onRule = y === box.top || y === box.top + box.height;
        expect(onSide || onRule).toBe(true);
      }
    });

    it("shows the Dropper's outline while Alt is held", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });
      const brush = outlineBox().width;
      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1, altKey: true });
      const dropper = outlineBox().width;

      // The nib is five cells across; the Dropper reads the one cell.
      expect(brush).toBeGreaterThan(dropper * 3);
      expect(dropper).toBeLessThanOrEqual(Math.round(CELL_WIDTH));
    });

    it("dots every other pixel, unbroken across the joins between cells", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // The top edge runs across five cells. The dots are placed by
      // pixel rather than by cell, so where one cell ends and the next
      // begins the pattern carries on rather than doubling up or gapping.
      const box = outlineBox();
      const top = outlineDots()
        .filter(([, y]) => y === box.top)
        .map(([x]) => x)
        .sort((a, b) => a - b);
      for (let i = 1; i < top.length; i++) expect(top[i]! - top[i - 1]!).toBe(2);
      expect(top[0]!).toBeLessThanOrEqual(box.left + 1);
      expect(top.at(-1)!).toBeGreaterThanOrEqual(box.left + box.width - 1);
    });

    it("draws the box as the inverse of whatever is under it", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // One box, not a pale one and a dark one in the hope that one lands.
      const context = canvasContexts.at(-1)!;
      expect(outlines().at(-1)!.mode).toBe("difference");
      // And the mode is put back, or everything after it would invert too.
      expect(
        (context as unknown as { globalCompositeOperation: string }).globalCompositeOperation,
      ).toBe("source-over");
    });

    it("outlines the whole nib, not just the cell under the pointer", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const box = outlineBox();
      // Five cells across and three down, centred on the pointer. The dots
      // run along the pixel just inside the cells' edges.
      expect(box.left).toBe(Math.round(2 * CELL_WIDTH));
      expect(box.top).toBe(Math.round(1 * CELL_HEIGHT));
      expect(box.width).toBe(Math.round(7 * CELL_WIDTH) - Math.round(2 * CELL_WIDTH) - 1);
      expect(box.height).toBe(Math.round(3 * CELL_HEIGHT) - 1);
    });

    it("traces the nib's shape, so a cross is not outlined as a square", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "cross", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // A plus reaches the whole block each way, but its top edge is only
      // the middle cell's: the block's corners are cut away.
      const box = outlineBox();
      const top = outlineDots().filter(([, y]) => y === box.top);
      for (const [x] of top) {
        expect(x).toBeGreaterThanOrEqual(Math.round(4 * CELL_WIDTH));
        expect(x).toBeLessThan(Math.round(5 * CELL_WIDTH));
      }
      expect(box.width).toBe(Math.round(7 * CELL_WIDTH) - Math.round(2 * CELL_WIDTH) - 1);
      expect(box.height).toBe(Math.round(3 * CELL_HEIGHT) - 1);
    });

    it("ghosts only the cells a cross nib would write", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "cross", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "#")).toHaveLength(7);
    });

    it("ghosts every cell the nib would write", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "#")).toHaveLength(15);
    });

    it("widens the outline for a double-width brush", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("漢");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      expect(outlineBox().width).toBeGreaterThan(CELL_WIDTH * 1.5);
    });

    it("keeps the outline mid-stroke over the second column of a wide glyph", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("漢");

      fireEvent.pointerDown(canvas(), { ...at(4, 2), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(5, 2), buttons: 1, pointerId: 1 });

      // The stroke lays wide glyphs every second column from 4, so the
      // pointer at 5 rests in the one at 4, and that is what is outlined.
      const box = outlineBox();
      expect(box.left).toBe(Math.round(4 * CELL_WIDTH));
      expect(box.width).toBe(Math.round(6 * CELL_WIDTH) - Math.round(4 * CELL_WIDTH) - 1);
    });

    it("keeps a wider emoji nib's outline mid-stroke over a second column", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("漢");
      store.setNib({ shape: "square", size: 2 });

      fireEvent.pointerDown(canvas(), { ...at(4, 2), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(5, 2), buttons: 1, pointerId: 1 });

      // Two by two glyphs, on the stroke's lattice from column 4.
      const box = outlineBox();
      expect(box.left).toBe(Math.round(4 * CELL_WIDTH));
      expect(box.width).toBe(Math.round(8 * CELL_WIDTH) - Math.round(4 * CELL_WIDTH) - 1);
      expect(box.height).toBe(Math.round(4 * CELL_HEIGHT) - Math.round(2 * CELL_HEIGHT) - 1);
    });

    it("shows the character the brush would leave", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // An outline alone does not say what lands there.
      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn).toContain("#");
    });

    it("shows no character for erase, which writes nothing", () => {
      const { store } = setup();
      store.setTool("erase");
      store.setBrushChar("#");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      expect(canvasContexts.at(-1)!.fillTexts.map((f) => f.text)).not.toContain("#");
    });

    it("draws no outline for the Type tool, which has a text cursor", () => {
      setup();

      const before = outlines().length;
      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      expect(outlines().length).toBe(before);
    });

    it("draws no outline for the shape tools, whose cell is not theirs", () => {
      const { store } = setup();
      store.setBrushChar("#");

      store.setTool("box");
      const beforeBox = outlines().length;
      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });
      expect(outlines().length).toBe(beforeBox);

      // The centre of an ellipse is the one cell on it that is certainly
      // empty, so it least of all should be shown holding a glyph.
      store.setTool("ellipse");
      const beforeEllipse = outlines().length;
      fireEvent.pointerMove(canvas(), { ...at(7, 5), pointerId: 1 });
      expect(outlines().length).toBe(beforeEllipse);
    });

    it("draws no outline for the selection tools", () => {
      const { store } = setup();
      store.setTool("select");
      const before = outlines().length;

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      expect(outlines().length).toBe(before);
    });

    it("draws no outline where the tool cannot write", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setSelection(rectSelection({ x: 8, y: 4, width: 4, height: 3 }, 50, 16));
      const before = outlines().length;

      // Outside the selection, which every paint is clipped to.
      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });

      expect(outlines().length).toBe(before);
    });

    it("still outlines inside the selection", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setSelection(rectSelection({ x: 8, y: 4, width: 4, height: 3 }, 50, 16));
      const before = outlines().length;

      fireEvent.pointerMove(canvas(), { ...at(10, 5), pointerId: 1 });

      expect(outlines().length).toBeGreaterThan(before);
    });

    it("outlines over the border, which is drawable now", () => {
      const { store } = setup();
      store.setFrameEnabled(true);
      store.setBorderStyle("single");
      store.setTool("brush");
      store.setBrushChar("#");
      const before = outlines().length;

      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });

      expect(outlines().length).toBeGreaterThan(before);
    });

    it("still outlines for the dropper, which only samples", () => {
      const { store } = setup();
      store.setFrameEnabled(true);
      store.setBorderStyle("single");
      store.setTool("dropper");
      const before = outlines().length;

      // Sampling the border's own glyph is a reasonable thing to want.
      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });

      expect(outlines().length).toBeGreaterThan(before);
    });

    it("outlines the cell Fill would match, not the brush", () => {
      const { store } = setup();
      store.setTool("fill");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // The one cell the fill starts from, whatever the nib, and the
      // brush's glyph is not shown in it: it is not what lands there alone.
      const box = outlineBox();
      expect(box.left).toBe(Math.round(4 * CELL_WIDTH));
      expect(box.top).toBe(Math.round(2 * CELL_HEIGHT));
      expect(box.width).toBeLessThanOrEqual(Math.round(CELL_WIDTH));
      expect(canvasContexts.at(-1)!.fillTexts.map((f) => f.text)).not.toContain("#");
    });

    it("draws no Fill outline outside the selection, where a fill does nothing", () => {
      const { store } = setup();
      store.setTool("fill");
      store.setSelection(rectSelection({ x: 8, y: 4, width: 4, height: 3 }, 50, 16));
      const before = outlines().length;

      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });
      expect(outlines().length).toBe(before);

      fireEvent.pointerMove(canvas(), { ...at(10, 5), pointerId: 1 });
      expect(outlines().length).toBeGreaterThan(before);
    });

    it("drops the outline when the pointer leaves the canvas", () => {
      const { store } = setup();
      store.setTool("brush");
      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });
      const hovering = outlines().length;

      fireEvent.pointerLeave(canvas(), { pointerId: 1 });

      expect(outlines().length).toBeLessThan(hovering);
    });
  });

  describe("the line preview", () => {
    it("shows the real characters along the path, not a wash", () => {
      const { store } = setup();
      store.setTool("line");
      store.setBrushChar("@");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(5, 3), button: 0, pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      // One per cell the stroke would actually land on.
      expect(drawn.filter((t) => t === "@").length).toBeGreaterThanOrEqual(4);
    });

    it("traces the path with a dashed run", () => {
      const { store } = setup();
      store.setTool("line");
      store.setBrushChar("@");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(8, 2), button: 0, pointerId: 1 });

      const calls = canvasContexts.at(-1)!.recordedCalls;
      const dashed = calls.filter(
        (c) => c.name === "setLineDash" && Array.isArray(c.args[0]) && c.args[0].length > 0,
      );
      expect(dashed.length).toBeGreaterThan(0);
      expect(calls.some((c) => c.name === "lineTo")).toBe(true);
    });

    it("washes the cells an erasing line would clear", () => {
      const { store } = setup();
      store.setTool("line");
      store.setBrushChar("@");

      // The right button erases.
      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 2, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(5, 1), button: 2, pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn).not.toContain("@");
    });
  });

  describe("the shape preview", () => {
    function calls() {
      return canvasContexts.at(-1)!.recordedCalls;
    }

    it("shows the characters a box would leave, before it is released", () => {
      const { store } = setup();
      store.setTool("box");
      store.setShapeStyle("outline");
      store.setBrushChar("@");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      // The perimeter of a 6x4 box, sixteen cells, and nothing else: a
      // shape tool draws no ghost of its own under the pointer.
      expect(drawn.filter((t) => t === "@").length).toBe(16);
      expect(layerCharAt(1, 1)).toBe("");
    });

    it("outlines the box it is describing with the line tool's dashes", () => {
      const { store } = setup();
      store.setTool("box");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });

      const dashed = calls().filter(
        (c) => c.name === "setLineDash" && Array.isArray(c.args[0]) && c.args[0].length > 0,
      );
      expect(dashed.length).toBeGreaterThan(0);
    });

    // The guide is the last rectangle stroked; the shape tools put no
    // cursor outline under the pointer for it to be confused with. Its
    // edges are snapped to the pixel grid, since a hairline drawn between
    // two pixels covers neither.
    function guide(): { left: number; top: number; right: number; bottom: number } {
      const [x, y, width, height] = calls()
        .filter((c) => c.name === "strokeRect")
        .at(-1)!.args as number[];
      return { left: x!, top: y!, right: x! + width!, bottom: y! + height! };
    }
    const hairline = (value: number) => Math.round(value) + 0.5;

    it("dashes a box round the outside of its cells", () => {
      const { store } = setup();
      store.setTool("box");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });

      // Six cells by four, from the outer edge of (1, 1).
      const { left, top, right, bottom } = guide();
      expect(left).toBe(hairline(1 * CELL_WIDTH));
      expect(top).toBe(hairline(1 * CELL_HEIGHT));
      expect(right - left).toBe(Math.round(6 * CELL_WIDTH));
      expect(bottom - top).toBe(Math.round(4 * CELL_HEIGHT));
    });

    it("traces an ellipse's curve through the middles of its cells", () => {
      const { store } = setup();
      store.setTool("ellipse");

      // Centred on (8, 6), its curve passing through (12, 8).
      fireEvent.pointerDown(canvas(), { ...at(8, 6), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(12, 8), button: 0, pointerId: 1 });

      const box = shapeRect(
        "ellipse",
        { x: 8, y: 6 },
        { x: 12, y: 8 },
        false,
        CELL_WIDTH / CELL_HEIGHT,
      );
      const xs = calls()
        .filter((c) => c.name === "lineTo" || c.name === "moveTo")
        .map((c) => c.args[0] as number);
      // Half a cell in from either side: through the outermost glyphs.
      expect(Math.min(...xs)).toBeCloseTo((box.x + 0.5) * CELL_WIDTH);
      expect(Math.max(...xs)).toBeCloseTo((box.x + box.width - 0.5) * CELL_WIDTH);
      // A curve, not a box, and no size on it.
      expect(calls().filter((c) => c.name === "strokeRect")).toEqual([]);
      expect(canvasContexts.at(-1)!.fillTexts.map((f) => f.text)).not.toContain(
        `${box.width}×${box.height}`,
      );
    });

    it("tags a box with its size as it is dragged", () => {
      const { store } = setup();
      store.setTool("box");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });
      const texts = () => canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(texts()).toContain("6×4");
    });

    it("tags a marquee and a lasso with their size as they are dragged", () => {
      const { store } = setup();
      const texts = () => canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      store.setTool("select");

      fireEvent.pointerDown(canvas(), { ...at(2, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(7, 4), button: 0, pointerId: 1 });
      expect(texts()).toContain("6×4");
      fireEvent.pointerUp(canvas(), { ...at(7, 4), button: 0, pointerId: 1 });

      store.setTool("lasso");
      // Clear of the selection, where a press would take hold of it.
      fireEvent.pointerDown(canvas(), { ...at(10, 8), button: 0, pointerId: 2 });
      fireEvent.pointerMove(canvas(), { ...at(12, 8), button: 0, pointerId: 2 });
      fireEvent.pointerMove(canvas(), { ...at(12, 12), button: 0, pointerId: 2 });
      expect(texts()).toContain("3×5");
      // The marquee's selection stands until the lasso replaces it, but
      // the gesture outranks it, so only the lasso's size is up.
      expect(texts()).not.toContain("6×4");
    });

    it("drops the selection's tag once the marquee is let go", () => {
      const { store } = setup();
      const texts = () => canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      store.setTool("select");

      fireEvent.pointerDown(canvas(), { ...at(2, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(7, 4), button: 0, pointerId: 1 });
      fireEvent.pointerUp(canvas(), { ...at(7, 4), button: 0, pointerId: 1 });

      expect(store.getState().selection).not.toBeNull();
      expect(texts()).not.toContain("6×4");
    });

    it("squares a shift-drag against the real shape of a cell", () => {
      const { store } = setup();
      store.setTool("box");
      store.setBrushChar("@");
      store.setShapeStyle("fill");

      // Eight columns across is four cell heights, because a cell here is
      // 9.6 by 19.2 -- so the square is four rows tall, not eight.
      const shift = { button: 0, pointerId: 1, shiftKey: true };
      fireEvent.pointerDown(canvas(), { ...at(1, 1), ...shift });
      fireEvent.pointerMove(canvas(), { ...at(8, 2), ...shift });
      fireEvent.pointerUp(canvas(), { ...at(8, 2), ...shift });

      expect(layerCharAt(8, 4)).toBe("@");
      expect(layerCharAt(8, 5)).toBe("");
      expect(layerCharAt(9, 4)).toBe("");
    });

    it("keeps growing after the pointer leaves the plate", () => {
      const { store } = setup();
      store.setTool("box");
      store.setBrushChar("@");
      store.setShapeStyle("fill");

      // Released far past the bottom-right corner of a 50x16 plate.
      fireEvent.pointerDown(canvas(), { ...at(2, 2), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(200, 90), button: 0, pointerId: 1 });
      fireEvent.pointerUp(canvas(), { ...at(200, 90), button: 0, pointerId: 1 });

      expect(layerCharAt(49, 15)).toBe("@");
    });

    it("washes the cells an erasing shape would clear", () => {
      const { store } = setup();
      store.setTool("box");
      store.setBrushChar("@");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 2, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 2, pointerId: 1 });

      expect(canvasContexts.at(-1)!.fillTexts.map((f) => f.text)).not.toContain("@");
    });

    it("follows the style the toolbar is set to", () => {
      const { store } = setup();
      store.setTool("box");
      store.setBrushChar("@");
      store.setShapeStyle("fill");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });

      // Every cell of the 6x4 box rather than only its perimeter.
      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "@").length).toBe(24);
    });
  });

  describe("the text cursor without the keys", () => {
    /**
     * The dots drawn inside the cursor's cell since the last `clear`: the
     * outline is dotted, and a block or an underline is one rectangle.
     */
    function cursorDots(x: number, y: number): number {
      return canvasContexts
        .at(-1)!
        .recordedCalls.filter((call) => call.name === "moveTo")
        .map((call) => call.args as [number, number])
        .filter(
          ([px, py]) =>
            px >= x * CELL_WIDTH - 1 &&
            px <= (x + 1) * CELL_WIDTH + 1 &&
            py >= y * CELL_HEIGHT - 1 &&
            py <= (y + 1) * CELL_HEIGHT + 1,
        ).length;
    }

    function clear(): void {
      canvasContexts.at(-1)!.recordedCalls.length = 0;
    }

    function setupWithField() {
      const result = renderUI(
        <>
          <CanvasView />
          <input aria-label="Elsewhere" />
        </>,
      );
      act(() => {
        rawStore.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 });
        rawStore.setCursorStyle("block");
        rawStore.setCursor(2, 1);
      });
      return result;
    }

    it("is solid while typing would land on the canvas, wherever the focus is", () => {
      setupWithField();

      // On nothing at all, as when the window opens: the keys are still
      // the canvas's.
      expect(document.activeElement).toBe(document.body);
      expect(cursorDots(2, 1)).toBe(0);
    });

    it("is a hollow outline while a field has the keys, and solid again after", () => {
      setupWithField();
      const field = screen.getByLabelText("Elsewhere");

      clear();
      act(() => {
        field.focus();
      });
      expect(cursorDots(2, 1)).toBeGreaterThan(0);

      clear();
      act(() => {
        field.blur();
      });
      expect(cursorDots(2, 1)).toBe(0);
    });

    it("is a hollow outline while another window has the keys", () => {
      setupWithField();
      const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);

      clear();
      fireEvent.blur(window);
      expect(cursorDots(2, 1)).toBeGreaterThan(0);

      hasFocus.mockRestore();
      clear();
      fireEvent.focus(window);
      expect(cursorDots(2, 1)).toBe(0);
    });

    it("is a hollow outline behind a dialog", () => {
      setupWithField();
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      const button = document.createElement("button");
      backdrop.append(button);
      document.body.append(backdrop);

      clear();
      act(() => {
        button.focus();
      });
      expect(cursorDots(2, 1)).toBeGreaterThan(0);

      backdrop.remove();
    });
  });

  describe("fingers", () => {
    /** A finger at a cell, as a touch screen sends it. */
    function finger(id: number, x: number, y: number) {
      return { ...at(x, y), button: 0, pointerId: id, pointerType: "touch" };
    }

    it("paints with a tap", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");

      fireEvent.pointerDown(canvas(), finger(1, 2, 1));
      fireEvent.pointerUp(canvas(), finger(1, 2, 1));

      expect(layerCharAt(2, 1)).toBe("#");
    });

    it("zooms with a pinch and draws nothing", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      const zoom = store.getState().viewport.zoom;

      fireEvent.pointerDown(canvas(), finger(1, 10, 3));
      fireEvent.pointerDown(canvas(), finger(2, 14, 3));
      fireEvent.pointerMove(canvas(), finger(1, 6, 3));
      fireEvent.pointerMove(canvas(), finger(2, 18, 3));
      fireEvent.pointerUp(canvas(), finger(1, 6, 3));
      fireEvent.pointerUp(canvas(), finger(2, 18, 3));

      expect(store.getState().viewport.zoom).toBeGreaterThan(zoom);
      for (const x of [6, 10, 14, 18]) expect(layerCharAt(x, 3)).toBe("");
    });

    it("undoes with a tap of two fingers", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("Q");

      fireEvent.pointerDown(canvas(), finger(1, 10, 3));
      fireEvent.pointerDown(canvas(), finger(2, 14, 3));
      fireEvent.pointerUp(canvas(), finger(1, 10, 3));
      fireEvent.pointerUp(canvas(), finger(2, 14, 3));

      expect(layerCharAt(1, 1)).toBe("");
    });

    it("ends a path with a double tap", () => {
      const { store } = setup();
      store.setTool("spline");

      for (const [x, y] of [
        [2, 2],
        [8, 4],
        [8, 4],
      ] as const) {
        fireEvent.pointerDown(canvas(), finger(1, x, y));
        fireEvent.pointerUp(canvas(), finger(1, x, y));
      }

      expect(store.getState().draft).toBeNull();
    });

    it("reads a latched on-screen Shift as the key, for one stroke", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      fireEvent.pointerDown(canvas(), finger(1, 1, 1));
      fireEvent.pointerUp(canvas(), finger(1, 1, 1));

      // Shift carries the next stroke on from where the last ended.
      store.setHeldKey("shift", "latched");
      fireEvent.pointerDown(canvas(), finger(1, 5, 1));
      fireEvent.pointerUp(canvas(), finger(1, 5, 1));

      for (const x of [1, 2, 3, 4, 5]) expect(layerCharAt(x, 1)).toBe("#");
      expect(store.getState().heldKeys.shift).toBeNull();
    });

    it("gives a pen nothing to handwrite into but with the Text tool", () => {
      const { store } = setup();
      const entry = screen.getByRole("textbox", { name: "Canvas" }) as HTMLInputElement;
      const pen = { ...at(1, 1), button: 0, pointerId: 5, pointerType: "pen" };
      store.setTool("brush");
      fireEvent.pointerDown(canvas(), pen);
      fireEvent.pointerUp(canvas(), pen);
      expect(entry.readOnly).toBe(true);
      expect(entry).toHaveFocus();

      act(() => {
        store.setTool("type");
      });
      expect(entry.readOnly).toBe(false);
      fireEvent.pointerDown(canvas(), pen);
      fireEvent.pointerUp(canvas(), pen);
      expect(entry.readOnly).toBe(false);
    });

    it("gives a held Space no field to type into, so the pointer is not hidden", () => {
      const { store } = setup();
      const entry = screen.getByRole("textbox", { name: "Canvas" }) as HTMLInputElement;
      const mouse = { ...at(1, 1), button: 0, pointerId: 1 };
      store.setTool("brush");

      fireEvent.keyDown(window, { code: "Space", key: " " });
      expect(entry.readOnly).toBe(true);
      // Still while the drag that pans begins.
      fireEvent.pointerDown(canvas(), mouse);
      fireEvent.pointerUp(canvas(), mouse);
      expect(entry.readOnly).toBe(true);
      fireEvent.keyUp(window, { code: "Space", key: " " });
      expect(entry.readOnly).toBe(false);

      // The Text tool types a space into it.
      act(() => {
        store.setTool("type");
      });
      fireEvent.keyDown(window, { code: "Space", key: " " });
      expect(entry.readOnly).toBe(false);
      fireEvent.keyUp(window, { code: "Space", key: " " });
    });

    it("erases with a pen's eraser end, as the right button does", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      const tip = { button: 0, buttons: 1, pointerId: 5, pointerType: "pen" };
      fireEvent.pointerDown(canvas(), { ...at(1, 1), ...tip });
      fireEvent.pointerMove(canvas(), { ...at(5, 1), ...tip });
      fireEvent.pointerUp(canvas(), { ...at(5, 1), ...tip });

      // Reported as button 5, or by the eraser bit alone.
      const eraser = { button: 5, buttons: 32, pointerId: 5, pointerType: "pen" };
      fireEvent.pointerDown(canvas(), { ...at(1, 1), ...eraser });
      fireEvent.pointerUp(canvas(), { ...at(1, 1), ...eraser });
      const bit = { button: 0, buttons: 32, pointerId: 5, pointerType: "pen" };
      fireEvent.pointerDown(canvas(), { ...at(3, 1), ...bit });
      fireEvent.pointerMove(canvas(), { ...at(4, 1), ...bit });
      fireEvent.pointerUp(canvas(), { ...at(4, 1), ...bit });

      expect([1, 2, 3, 4, 5].map((x) => layerCharAt(x, 1))).toEqual(["", "#", "", "", "#"]);
    });

    it("leaves drawing to a pen once one has touched the canvas", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      expect(store.getState().prefs.penSeen).toBe(false);

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 5, pointerType: "pen" });
      fireEvent.pointerUp(canvas(), { ...at(1, 1), button: 0, pointerId: 5, pointerType: "pen" });
      expect(store.getState().prefs.penSeen).toBe(true);
      expect(layerCharAt(1, 1)).toBe("#");

      const { offsetX } = store.getState().viewport;
      fireEvent.pointerDown(canvas(), finger(1, 4, 2));
      fireEvent.pointerMove(canvas(), finger(1, 9, 2));
      fireEvent.pointerUp(canvas(), finger(1, 9, 2));
      for (const x of [4, 9]) expect(layerCharAt(x, 2)).toBe("");
      expect(store.getState().viewport.offsetX).not.toBe(offsetX);
    });
  });

  it("draws the selection's ants over a block being moved", () => {
    const { store } = setup();
    store.setTool("brush");
    store.setBrushChar("#");
    fireEvent.pointerDown(canvas(), { ...at(4, 2), button: 0, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { ...at(4, 2), button: 0, pointerId: 1 });
    store.setTool("select");
    const selection = rectSelection({ x: 4, y: 2, width: 2, height: 1 }, 50, 16)!;
    act(() => {
      store.setSelection(selection);
      store.liftSelection(selection);
    });

    // The block's cells cover the ants' left and top edges, which run just
    // inside them, so the ants go down again after the block.
    const calls = canvasContexts.at(-1)!.recordedCalls;
    const texts = canvasContexts.at(-1)!.fillTexts;
    expect(texts.at(-1)?.text).toBe("#");
    const ants = calls.findLastIndex(
      (call) => call.name === "setLineDash" && (call.args[0] as number[]).length > 0,
    );
    const block = calls.findLastIndex((call) => call.name === "fillText");
    expect(ants).toBeGreaterThan(block);
  });

  describe("a character dragged out of a list", () => {
    /** A cell of a list, as the Characters panel and Character Lookup draw them. */
    function setupWithCell(char: string) {
      const result = renderUI(
        <>
          <CanvasView />
          <button type="button" onPointerDown={(event) => beginCharDrag(event, char, rawStore)}>
            {char}
          </button>
        </>,
      );
      act(() => {
        rawStore.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 });
        drawAnywhere();
      });
      // jsdom lays nothing out: the canvas is under every point.
      document.elementFromPoint = () => canvas();
      return { ...result, cell: screen.getByRole("button", { name: char }) };
    }

    const mouse = { button: 0, pointerId: 7, pointerType: "mouse" };

    afterEach(() => {
      Reflect.deleteProperty(document, "elementFromPoint");
    });

    it("shows it on the cell under the pointer, and drops it there in the brush's colours", () => {
      const { store, cell } = setupWithCell("@");
      store.setBrushChar("#");
      store.setBrushColor("fg", 3);

      fireEvent.pointerDown(cell, { ...mouse, clientX: 1000, clientY: 1000 });
      fireEvent.pointerMove(document, { ...mouse, ...at(4, 2) });
      expect(store.getState().charDrag).toEqual({ char: "@", cell: { x: 4, y: 2 } });
      expect(layerCharAt(4, 2)).toBe("");

      fireEvent.pointerUp(document, { ...mouse, ...at(4, 2) });
      expect(layerCharAt(4, 2)).toBe("@");
      expect(store.cellAt(4, 2).fg).toBe(3);
      expect(store.getState().charDrag).toBeNull();
      expect(store.getState().brush.char).toBe("@");
      expect(store.getState().prefs.recentChars[0]).toBe("@");

      store.undo();
      expect(layerCharAt(4, 2)).toBe("");
    });

    it("previews the character carried, not the brush's, under a brush with a wide nib", () => {
      const { store, cell } = setupWithCell("@");
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ shape: "square", size: 3 });

      fireEvent.pointerDown(cell, { ...mouse, clientX: 1000, clientY: 1000 });
      fireEvent.pointerMove(document, { ...mouse, ...at(4, 2) });
      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "@")).toHaveLength(1);
      expect(drawn).not.toContain("#");
      fireEvent.pointerUp(document, { ...mouse, ...at(4, 2) });
    });

    it("drops nothing when let go off the canvas", () => {
      const { store, cell } = setupWithCell("@");
      store.setBrushChar("#");
      fireEvent.pointerDown(cell, { ...mouse, clientX: 1000, clientY: 1000 });
      fireEvent.pointerMove(document, { ...mouse, ...at(4, 2) });
      document.elementFromPoint = () => cell;
      fireEvent.pointerMove(document, { ...mouse, clientX: 1000, clientY: 1000 });
      expect(store.getState().charDrag).toEqual({ char: "@", cell: null });
      fireEvent.pointerUp(document, { ...mouse, clientX: 1000, clientY: 1000 });
      expect(layerCharAt(4, 2)).toBe("");
      expect(store.getState().charDrag).toBeNull();
      expect(store.getState().brush.char).toBe("#");
    });

    it("is a click until the pointer travels", () => {
      const { store, cell } = setupWithCell("@");
      fireEvent.pointerDown(cell, { ...mouse, clientX: 1000, clientY: 1000 });
      fireEvent.pointerMove(document, { ...mouse, clientX: 1002, clientY: 1001 });
      expect(store.getState().charDrag).toBeNull();
      fireEvent.pointerUp(document, { ...mouse, clientX: 1002, clientY: 1001 });
      expect(store.getState().charDrag).toBeNull();
    });
  });

  describe("the system character palette", () => {
    function entry(): HTMLInputElement {
      return document.querySelector("[data-canvas-entry]") as HTMLInputElement;
    }

    it("takes the focus when the canvas is pressed", () => {
      setup();

      fireEvent.pointerDown(canvas(), { ...at(3, 2), button: 0, pointerId: 1 });

      // macOS inserts an emoji into whatever is focused, and a canvas is
      // not something anything can be inserted into.
      expect(document.activeElement).toBe(entry());
    });

    it("asks for the on-screen keyboard only for the Text tool", () => {
      const { store } = setup();

      // A focused field raises a touch screen's keyboard, and the brush
      // has no use for one.
      act(() => store.setTool("brush"));
      expect(entry()).toHaveAttribute("inputmode", "none");
      act(() => store.setTool("type"));
      expect(entry()).toHaveAttribute("inputmode", "text");
    });

    it("writes what is inserted into it onto the plate", () => {
      const { store } = setup();
      store.setCursor(4, 1);

      // What Emoji & Symbols does: an insertion, with no key press.
      fireEvent.input(entry(), { target: { value: "🌊" } });

      expect(layerCharAt(4, 1)).toBe("🌊");
    });

    it("waits for an input method to finish before writing", () => {
      const { store } = setup();
      store.setTool("type");
      store.setCursor(2, 1);

      // A dead key, Option+E then E: the accent first, then the letter.
      fireEvent.compositionStart(entry());
      fireEvent.input(entry(), { target: { value: "´" } });
      expect(layerCharAt(2, 1)).not.toBe("´");
      // Enter or an arrow while composing is the input method's.
      fireEvent.keyDown(window, { key: "Enter", isComposing: true });
      expect(store.getState().cursor).toEqual({ x: 2, y: 1 });

      fireEvent.input(entry(), { target: { value: "é" } });
      fireEvent.compositionEnd(entry());

      expect(layerCharAt(2, 1)).toBe("é");
      expect(entry().value).toBe("");
    });

    it("empties itself, so the next insertion is not a repeat", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      fireEvent.input(entry(), { target: { value: "★" } });

      expect(entry().value).toBe("");
    });
  });

  it("suppresses the context menu so right-drag can erase", () => {
    setup();

    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    canvas().dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});

describe("the canvas pointer", () => {
  it("turns to the pipette while Alt is held with a painting tool, and back", () => {
    const { store } = setup();
    act(() => store.setTool("brush"));
    fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });
    expect(canvas().dataset.pointer).toBeUndefined();

    fireEvent.keyDown(window, { key: "Alt", altKey: true });
    expect(canvas().dataset.pointer).toBe("pick");
    fireEvent.keyUp(window, { key: "Alt", altKey: false });
    expect(canvas().dataset.pointer).toBeUndefined();
  });

  it("is the pipette with the Dropper", () => {
    const { store } = setup();
    act(() => store.setTool("dropper"));
    expect(canvas().dataset.pointer).toBe("pick");
  });

  it("shows + and - with the selection tools as Shift and Alt go down", () => {
    const { store } = setup();
    act(() => store.setTool("select"));
    fireEvent.keyDown(window, { key: "Shift", shiftKey: true });
    expect(canvas().dataset.pointer).toBe("add");
    fireEvent.keyUp(window, { key: "Shift", shiftKey: false });
    fireEvent.keyDown(window, { key: "Alt", altKey: true });
    expect(canvas().dataset.pointer).toBe("subtract");
    fireEvent.keyUp(window, { key: "Alt", altKey: false });
    expect(canvas().dataset.pointer).toBeUndefined();
  });

  it("leaves the Spline's pointer to the stylesheet", () => {
    const { store } = setup();
    act(() => store.setTool("spline"));
    expect(canvas().style.cursor).toBe("");
  });
});
