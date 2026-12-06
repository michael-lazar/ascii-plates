import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import {
  CROP_HANDLES,
  type CropView,
  cropCanvas,
  cropChangesCanvas,
  cropCursor,
  cropGripAt,
  cropHandlePoints,
  cropPad,
  cropView,
  fullFrame,
  moveCropFrame,
  resizeCropFrame,
  restingCrop,
} from "@/core/crop";
import { createPlate, MAX_WIDTH, type Plate } from "@/core/plate";

/** A cell ten wide and twenty deep, with the grid at the origin. */
const VIEW: CropView = { cellWidth: 10, cellHeight: 20, offsetX: 0, offsetY: 0 };

/** Eight columns by four rows, which is 80 by 80 pixels in that view. */
const FRAME = fullFrame(8, 4);

describe("cropView", () => {
  it("takes the cell size at the zoom it is drawn at", () => {
    const view = cropView({ cellWidth: 8, cellHeight: 16 }, { zoom: 2, offsetX: 5, offsetY: 7 });
    expect(view).toEqual({ cellWidth: 16, cellHeight: 32, offsetX: 5, offsetY: 7 });
  });
});

describe("cropGripAt", () => {
  it("finds every handle where it is drawn", () => {
    const points = cropHandlePoints(FRAME, VIEW);
    for (const handle of CROP_HANDLES) {
      const point = points[handle];
      expect(cropGripAt(FRAME, point.x, point.y, VIEW)).toBe(handle);
    }
  });

  it("reaches a little way around a handle", () => {
    // Three pixels off the top-left corner is still the top-left corner:
    // the mark is a target to be hit with a mouse.
    expect(cropGripAt(FRAME, 3, 3, VIEW)).toBe("nw");
  });

  it("is the frame itself once past a handle's reach", () => {
    expect(cropGripAt(FRAME, 0, 15, VIEW)).toBe("move");
    expect(cropGripAt(FRAME, 40, 40, VIEW)).toBe("move");
  });

  it("is nothing out beyond the frame", () => {
    expect(cropGripAt(FRAME, 120, 40, VIEW)).toBeNull();
    expect(cropGripAt(FRAME, -20, -20, VIEW)).toBeNull();
  });

  it("lets a corner win where the handles overlap", () => {
    // One cell across, so every handle is within reach of every other. The
    // corner is the one that moves both edges, so it is the one offered.
    const tiny = { x: 0, y: 0, width: 1, height: 1 };
    expect(cropGripAt(tiny, 3, 0, VIEW)).toBe("nw");
  });

  it("follows the viewport the frame is drawn in", () => {
    const panned: CropView = { ...VIEW, offsetX: 100, offsetY: 50 };
    expect(cropGripAt(FRAME, 100, 50, panned)).toBe("nw");
    expect(cropGripAt(FRAME, 0, 0, panned)).toBeNull();
  });
});

describe("moveCropFrame", () => {
  it("moves one edge, and leaves the other three", () => {
    expect(moveCropFrame(FRAME, "e", -3, 0)).toEqual({ x: 0, y: 0, width: 5, height: 4 });
    expect(moveCropFrame(FRAME, "w", 2, 0)).toEqual({ x: 2, y: 0, width: 6, height: 4 });
    expect(moveCropFrame(FRAME, "s", -1, -1)).toEqual({ x: 0, y: 0, width: 8, height: 3 });
    expect(moveCropFrame(FRAME, "n", 9, 1)).toEqual({ x: 0, y: 1, width: 8, height: 3 });
  });

  it("moves both edges that meet at a corner", () => {
    expect(moveCropFrame(FRAME, "se", -2, -1)).toEqual({ x: 0, y: 0, width: 6, height: 3 });
    expect(moveCropFrame(FRAME, "nw", 1, 1)).toEqual({ x: 1, y: 1, width: 7, height: 3 });
  });

  it("lets the frame out past the canvas, which is where the room comes from", () => {
    expect(moveCropFrame(FRAME, "w", -2, 0)).toEqual({ x: -2, y: 0, width: 10, height: 4 });
    expect(moveCropFrame(FRAME, "se", 4, 2)).toEqual({ x: 0, y: 0, width: 12, height: 6 });
  });

  it("flips an edge dragged past its opposite rather than collapsing it", () => {
    expect(moveCropFrame(FRAME, "w", 10, 0)).toEqual({ x: 8, y: 0, width: 2, height: 4 });
  });

  it("keeps at least one cell, and no more than the plate may hold", () => {
    expect(moveCropFrame(FRAME, "e", -8, 0).width).toBe(1);
    expect(moveCropFrame(FRAME, "e", 2000, 0).width).toBe(1000);
  });

  it("leaves the opposite edge where it is when the edge in hand meets the limit", () => {
    const widest = { x: 0, y: 0, width: 1000, height: 10 };
    expect(moveCropFrame(widest, "w", -5, 0)).toEqual(widest);
    expect(moveCropFrame(widest, "w", 5, 0)).toEqual({ x: 5, y: 0, width: 995, height: 10 });
    // Flipped past the other edge, it is still the dragged edge that gives.
    expect(moveCropFrame(widest, "e", -2005, 0)).toEqual({
      x: -1000,
      y: 0,
      width: 1000,
      height: 10,
    });
    const fullest = { x: 0, y: 0, width: 1000, height: 1000 };
    expect(moveCropFrame(fullest, "n", 0, -5)).toEqual(fullest);
    expect(moveCropFrame(fullest, "nw", -5, -5)).toEqual(fullest);
  });

  it("gives up rows rather than hold more cells than a canvas may", () => {
    const wide = moveCropFrame(FRAME, "e", 2000, 0);
    expect(moveCropFrame(wide, "s", 0, 3000)).toMatchObject({ width: 1000, height: 1000 });
  });

  it("shrinks both sides together when the proportion is held", () => {
    const square = { x: 0, y: 0, width: 10, height: 10 };
    const held = moveCropFrame(square, "se", 2000, 2000, true);
    expect(held.width).toBe(held.height);
    expect(held.width * held.height).toBeLessThanOrEqual(1_000_000);
  });

  it("carries the whole frame when it is the frame that is held", () => {
    expect(moveCropFrame(FRAME, "move", 2, -1)).toEqual({ x: 2, y: -1, width: 8, height: 4 });
  });

  it("holds the frame's proportion on a corner when asked", () => {
    // Two wide to one deep, so two columns out is one row down with it.
    expect(moveCropFrame(FRAME, "se", 2, 0, true)).toEqual({
      x: 0,
      y: 0,
      width: 10,
      height: 5,
    });
  });

  it("holds the corner opposite the one in hand while it does", () => {
    const held = moveCropFrame(FRAME, "nw", -2, 0, true);
    expect(held.x + held.width).toBe(8);
    expect(held.y + held.height).toBe(4);
  });

  it("leaves an edge alone when the proportion is asked for", () => {
    // Shift squares a shape off; on an edge there is no second axis to
    // square against, and a frame that grew in a direction nothing was
    // dragged would read as a bug.
    expect(moveCropFrame(FRAME, "e", 2, 0, true)).toEqual({ x: 0, y: 0, width: 10, height: 4 });
  });
});

/** A plate with its frame on, at this margin, with or without a rule. */
function framed(width: number, height: number, rule = true): Plate {
  const plate = createPlate(width, height);
  plate.frame = {
    ...plate.frame,
    enabled: true,
    border: rule ? "single" : BORDER_NONE_ID,
    inset: { x: 2, y: 1 },
  };
  return plate;
}

/** The same plate with its frame off. */
function unframed(width: number, height: number): Plate {
  const plate = framed(width, height);
  plate.frame.enabled = false;
  return plate;
}

describe("cropPad", () => {
  it("is the margin and the line, with a rule drawn", () => {
    expect(cropPad(framed(20, 10))).toEqual({ x: 3, y: 2 });
  });

  it("is the margin alone with no rule, whose line is the art's", () => {
    expect(cropPad(framed(20, 10, false))).toEqual({ x: 2, y: 1 });
  });

  it("is nothing with the frame off", () => {
    expect(cropPad(unframed(20, 10))).toEqual({ x: 0, y: 0 });
  });

  it("is nothing when the frame leaves the canvas no inside", () => {
    expect(cropPad(framed(6, 4))).toEqual({ x: 0, y: 0 });
  });
});

describe("restingCrop", () => {
  it("is the frame's inside", () => {
    expect(restingCrop(framed(20, 10))).toEqual({ x: 3, y: 2, width: 14, height: 6 });
  });

  it("is the whole canvas with the frame off", () => {
    expect(restingCrop(unframed(20, 10))).toEqual(fullFrame(20, 10));
  });
});

describe("cropCanvas", () => {
  it("lays the frame's room round the area", () => {
    expect(cropCanvas({ x: 1, y: 1, width: 4, height: 2 }, { x: 3, y: 2 })).toEqual({
      x: -2,
      y: -1,
      width: 10,
      height: 6,
    });
  });
});

describe("cropChangesCanvas", () => {
  it("is false for a frame sitting exactly on the canvas", () => {
    expect(cropChangesCanvas(fullFrame(8, 4), unframed(8, 4))).toBe(false);
  });

  it("is true for one that has been moved, trimmed or let out", () => {
    const plate = unframed(8, 4);
    expect(cropChangesCanvas({ x: 1, y: 0, width: 8, height: 4 }, plate)).toBe(true);
    expect(cropChangesCanvas({ x: 0, y: 0, width: 7, height: 4 }, plate)).toBe(true);
    expect(cropChangesCanvas({ x: 0, y: 0, width: 8, height: 9 }, plate)).toBe(true);
  });

  it("measures a framed plate from the frame's inside", () => {
    const plate = framed(20, 10);
    expect(cropChangesCanvas(restingCrop(plate), plate)).toBe(false);
    expect(cropChangesCanvas(fullFrame(20, 10), plate)).toBe(true);
  });
});

describe("the canvas limits", () => {
  it("leave room for the frame round the area", () => {
    const pad = { x: 3, y: 2 };
    expect(resizeCropFrame(fullFrame(8, 4), MAX_WIDTH + 10, 4, pad).width).toBe(MAX_WIDTH - 6);
    expect(moveCropFrame(fullFrame(8, 4), "e", MAX_WIDTH, 0, false, pad).width).toBe(MAX_WIDTH - 6);
  });
});

describe("cropCursor", () => {
  it("names the axes a grip would move", () => {
    expect(cropCursor("nw")).toBe("nwse-resize");
    expect(cropCursor("se")).toBe("nwse-resize");
    expect(cropCursor("ne")).toBe("nesw-resize");
    expect(cropCursor("n")).toBe("ns-resize");
    expect(cropCursor("w")).toBe("ew-resize");
    expect(cropCursor("move")).toBe("move");
    // Out past the frame, where a press no longer does anything.
    expect(cropCursor(null)).toBe("default");
  });
});
