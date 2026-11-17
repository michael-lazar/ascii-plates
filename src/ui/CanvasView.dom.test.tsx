import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { CROP_HANDLE_SIZE } from "@/core/crop";
import { rectSelection } from "@/core/selection";
import { textToGrid } from "@/core/transfer";
import { canvasContexts } from "@/test/setup";
import { drawAnywhere, layerCharAt, store as rawStore, renderUI } from "@/test/utils";
import { CanvasView } from "@/ui/CanvasView";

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
    // The surface has to be focusable to receive typing.
    expect(area).toHaveAttribute("tabindex", "0");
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

    const context = canvasContexts[0];
    expect(context).toBeDefined();
    expect(context!.recordedCalls.some((call) => call.name === "fillRect")).toBe(true);
  });

  it("draws the border glyphs the plate carries", () => {
    setup();

    const drawn = canvasContexts.flatMap((context) => context.fillTexts.map((f) => f.text));
    // The default plate has a single-line border two cells in.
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
    const before = canvasContexts.at(-1)!.fillTexts.length;

    store.setCursor(5, 5);
    store.typeText("XYZ");

    const after = canvasContexts.at(-1)!.fillTexts;
    expect(after.length).toBeGreaterThanOrEqual(before);
    expect(after.map((f) => f.text)).toContain("X");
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

    fireEvent.wheel(canvas(), { deltaX: 15, deltaY: 25, clientX: 100, clientY: 100 });

    expect(store.getState().viewport.offsetX).toBeCloseTo(-15);
    expect(store.getState().viewport.offsetY).toBeCloseTo(-25);
  });

  it("zooms about the pointer on a pinch", () => {
    const { store } = setup();

    fireEvent.wheel(canvas(), { deltaY: -100, ctrlKey: true, clientX: 100, clientY: 100 });

    expect(store.getState().viewport.zoom).toBeGreaterThan(1);
  });

  describe("the tool cursor", () => {
    /**
     * Inverted strokes, the last of which is the tool cursor's own.
     *
     * The cursor traces the nib's silhouette edge by edge rather than
     * stroking a rectangle -- a round or cross nib has no rectangle to
     * stroke -- so one outline is one `stroke` of a whole path.
     */
    function outlines() {
      return canvasContexts
        .at(-1)!
        .recordedCalls.filter((call) => call.name === "stroke" && call.mode === "difference");
    }

    /** The segments of the cursor's own outline, as [x0, y0, x1, y1]. */
    function outlineSegments(): number[][] {
      const calls = canvasContexts.at(-1)!.recordedCalls;
      const end = calls.findLastIndex(
        (call) => call.name === "stroke" && call.mode === "difference",
      );
      if (end < 0) return [];
      const start = calls
        .slice(0, end)
        .map((call) => call.name)
        .lastIndexOf("beginPath");
      const segments: number[][] = [];
      for (let i = start + 1; i < end; i++) {
        if (calls[i]!.name !== "lineTo") continue;
        segments.push([...(calls[i - 1]!.args as number[]), ...(calls[i]!.args as number[])]);
      }
      return segments;
    }

    /**
     * The box the cursor's outline encloses, measured between its lines:
     * the uprights give the sides and the rules the top and bottom. Not
     * from the runs' ends, which reach past the line to the cell's edge.
     */
    function outlineBox() {
      const segments = outlineSegments();
      const xs = segments.filter((s) => s[0] === s[2]).map((s) => s[0]!);
      const ys = segments.filter((s) => s[1] === s[3]).map((s) => s[1]!);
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
      expect(box.left).toBeCloseTo(4 * CELL_WIDTH + 0.5, 0);
      expect(box.top).toBeCloseTo(2 * CELL_HEIGHT + 0.5, 0);
      // One cell is four edges, and no more: a square nib has no notches.
      expect(outlineSegments()).toHaveLength(4);
    });

    it("runs each edge to the cells' pixel edges, so joins leave no dent", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ width: 3, height: 3, shape: "square" });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // The top edge is three runs, one per cell, and each starts on the
      // whole pixel the last one ended on. A run stopped half a pixel short
      // left the pixels at the join half covered, a dent in the line.
      const rules = outlineSegments().filter((s) => s[1] === s[3]);
      const topY = Math.min(...rules.map((s) => s[1]!));
      const top = rules.filter((s) => s[1] === topY).sort((a, b) => a[0]! - b[0]!);
      expect(top).toHaveLength(3);
      for (let i = 1; i < top.length; i++) expect(top[i]![0]).toBe(top[i - 1]![2]);
      for (const run of top) {
        expect(Number.isInteger(run[0])).toBe(true);
        expect(Number.isInteger(run[2])).toBe(true);
      }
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
      store.setNib({ width: 3, height: 3, shape: "square" });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const box = outlineBox();
      // Three cells across and three down, starting one cell up and left.
      // The box is drawn a pixel inside so the stroke lands on the edge.
      expect(box.left).toBeCloseTo(3 * CELL_WIDTH + 0.5, 0);
      expect(box.top).toBeCloseTo(1 * CELL_HEIGHT + 0.5, 0);
      expect(box.width).toBe(Math.round(3 * CELL_WIDTH) - 1);
      expect(box.height).toBe(Math.round(3 * CELL_HEIGHT) - 1);
    });

    it("traces the nib's shape, so a cross is not outlined as a square", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ width: 3, height: 3, shape: "cross" });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      // A plus has twelve sides where the block it is cut from has four,
      // and it still reaches the full three cells each way.
      expect(outlineSegments()).toHaveLength(12);
      const box = outlineBox();
      expect(box.width).toBe(Math.round(3 * CELL_WIDTH) - 1);
      expect(box.height).toBe(Math.round(3 * CELL_HEIGHT) - 1);
    });

    it("ghosts only the cells a cross nib would write", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ width: 3, height: 3, shape: "cross" });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "#")).toHaveLength(5);
    });

    it("ghosts every cell the nib would write", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("#");
      store.setNib({ width: 3, height: 3, shape: "square" });

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "#")).toHaveLength(9);
    });

    it("widens the outline for a double-width brush", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setBrushChar("漢");

      fireEvent.pointerMove(canvas(), { ...at(4, 2), pointerId: 1 });

      expect(outlineBox().width).toBeGreaterThan(CELL_WIDTH * 1.5);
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
      store.setBorderStyle("single");
      store.setTool("brush");
      store.setBrushChar("#");
      const before = outlines().length;

      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });

      expect(outlines().length).toBeGreaterThan(before);
    });

    it("still outlines for the dropper, which only samples", () => {
      const { store } = setup();
      store.setBorderStyle("single");
      store.setTool("dropper");
      const before = outlines().length;

      // Sampling the border's own glyph is a reasonable thing to want.
      fireEvent.pointerMove(canvas(), { ...at(1, 1), pointerId: 1 });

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

    it("runs the box guide through the cell centres, not round the outside", () => {
      const { store } = setup();
      store.setTool("box");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(6, 4), button: 0, pointerId: 1 });

      // The shape's guide is the last rectangle stroked; the box tool puts
      // no cursor outline under the pointer for it to be confused with.
      const rects = calls().filter((c) => c.name === "strokeRect");
      const [x, y, width, height] = rects.at(-1)!.args as number[];
      // The corners sit on the middles of the first and last cells, a half
      // cell in from the bounding box on every side -- snapped to the pixel
      // grid, since a hairline drawn between two pixels covers neither.
      const hairline = (value: number) => Math.round(value) + 0.5;
      expect(x).toBe(hairline(1.5 * CELL_WIDTH));
      expect(y).toBe(hairline(1.5 * CELL_HEIGHT));
      expect(x! + width!).toBe(hairline(6.5 * CELL_WIDTH));
      expect(y! + height!).toBe(hairline(4.5 * CELL_HEIGHT));
    });

    it("traces an ellipse as a curve rather than as a rectangle", () => {
      const { store } = setup();
      store.setTool("ellipse");

      fireEvent.pointerDown(canvas(), { ...at(1, 1), button: 0, pointerId: 1 });
      fireEvent.pointerMove(canvas(), { ...at(9, 6), button: 0, pointerId: 1 });

      // A box strokes a rect; an ellipse walks a path round it.
      expect(calls().filter((c) => c.name === "lineTo").length).toBeGreaterThan(8);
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

  describe("the stamp preview", () => {
    /** Put a 2x2 block of one character on the clipboard. */
    function loadClipboard(store: ReturnType<typeof setup>["store"], char: string) {
      store.setClipboard(
        textToGrid(`${char}${char}\n${char}${char}`, COLOR_DEFAULT, COLOR_INHERIT),
      );
    }

    it("ghosts the clipboard under the pointer", () => {
      const { store } = setup();
      loadClipboard(store, "%");
      store.setTool("stamp");

      fireEvent.pointerMove(canvas(), { ...at(8, 5), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "%").length).toBe(4);
    });

    it("ghosts only the part that would actually land", () => {
      const { store } = setup();
      loadClipboard(store, "%");
      store.setTool("stamp");

      // Hung off the bottom-right corner of the plate: of the block's four
      // cells only the one still on the canvas is going to be written.
      fireEvent.pointerMove(canvas(), { ...at(49, 15), pointerId: 1 });

      const drawn = canvasContexts.at(-1)!.fillTexts.map((f) => f.text);
      expect(drawn.filter((t) => t === "%").length).toBe(1);
    });

    it("shows nothing when there is nothing on the clipboard", () => {
      const { store } = setup();
      store.setTool("stamp");
      const before = canvasContexts.at(-1)!.fillTexts.length;

      fireEvent.pointerMove(canvas(), { ...at(8, 5), pointerId: 1 });

      expect(canvasContexts.at(-1)!.fillTexts.length).toBe(before);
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

    it("writes what is inserted into it onto the plate", () => {
      const { store } = setup();
      store.setCursor(4, 1);

      // What Emoji & Symbols does: an insertion, with no key press.
      fireEvent.input(entry(), { target: { value: "🌊" } });

      expect(layerCharAt(4, 1)).toBe("🌊");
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
