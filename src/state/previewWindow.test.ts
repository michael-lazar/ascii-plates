import { describe, expect, it } from "vitest";
import { defaultPreferences, loadPreferences, savePreferences } from "@/state/persistence";
import {
  clampPreviewHeight,
  clampPreviewWidth,
  DEFAULT_PREVIEW_WIDTH,
  fitPreview,
  fitPreviewView,
  MAX_PREVIEW_SIDE,
  MAX_PREVIEW_ZOOM,
  MIN_PREVIEW_HEIGHT,
  MIN_PREVIEW_WIDTH,
  nearestCorner,
  PREVIEW_FIT_MARGIN,
  PREVIEW_FRAME,
  PREVIEW_MARGIN,
  PREVIEW_TITLE,
  pictureSize,
  placePreview,
  previewHeight,
  resizePreview,
  settlePreview,
  zoomPreviewAt,
} from "@/state/previewWindow";
import { EditorStore } from "@/state/store";

const ROOM = { width: 800, height: 600 };

function fakeStorage(): Storage {
  const storage = new Map<string, string>();
  return {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } as unknown as Storage;
}

describe("previewHeight", () => {
  it("follows the plate's shape, plus the frame, the margin and the title", () => {
    const around = PREVIEW_FRAME * 2 + PREVIEW_FIT_MARGIN * 2;
    expect(previewHeight(200 + around, 0.5)).toBe(100 + around + PREVIEW_TITLE);
  });
});

describe("pictureSize", () => {
  it("is the window less its frame and title", () => {
    expect(pictureSize({ width: 200, height: 150 })).toEqual({
      width: 200 - PREVIEW_FRAME * 2,
      height: 150 - PREVIEW_FRAME * 2 - PREVIEW_TITLE,
    });
  });
});

describe("fitPreview", () => {
  it("is the size asked for when there is room", () => {
    expect(fitPreview({ width: 240, height: 180 }, 0.5, ROOM)).toEqual({ width: 240, height: 180 });
  });

  it("takes the plate's shape when no height was given", () => {
    expect(fitPreview({ width: 240, height: null }, 0.5, ROOM).height).toBe(
      previewHeight(240, 0.5),
    );
  });

  it("gives way to a canvas smaller than it, one side at a time", () => {
    const room = { width: 200, height: 600 };
    expect(fitPreview({ width: 240, height: 180 }, 0.5, room)).toEqual({
      width: 200 - PREVIEW_MARGIN * 2,
      height: 180,
    });
  });
});

describe("placePreview", () => {
  const size = { width: 100, height: 80 };

  it("keeps its distance from both edges of its corner", () => {
    const place = { corner: "top-left" as const, offsetX: 30, offsetY: 40 };
    expect(placePreview(place, size, ROOM)).toEqual({ x: 30, y: 40, ...size });
    const bottomRight = { corner: "bottom-right" as const, offsetX: 30, offsetY: 40 };
    expect(placePreview(bottomRight, size, ROOM)).toEqual({
      x: 800 - 100 - 30,
      y: 600 - 80 - 40,
      ...size,
    });
  });

  it("moves with its corner when the canvas changes size", () => {
    const place = { corner: "bottom-right" as const, offsetX: 30, offsetY: 40 };
    const bigger = { width: 1000, height: 700 };
    expect(placePreview(place, size, bigger)).toMatchObject({
      x: 1000 - 100 - 30,
      y: 700 - 80 - 40,
    });
  });

  it("stays on a canvas too small for the distance it was put at", () => {
    const place = { corner: "top-left" as const, offsetX: 500, offsetY: 500 };
    expect(placePreview(place, size, { width: 300, height: 200 })).toMatchObject({
      x: 200,
      y: 120,
    });
  });
});

describe("nearestCorner", () => {
  const size = { width: 100, height: 80 };

  it("settles by where the window's middle is", () => {
    expect(nearestCorner(10, 10, size, ROOM)).toBe("top-left");
    expect(nearestCorner(600, 10, size, ROOM)).toBe("top-right");
    expect(nearestCorner(10, 500, size, ROOM)).toBe("bottom-left");
    expect(nearestCorner(600, 500, size, ROOM)).toBe("bottom-right");
  });

  it("goes by the middle, not the top left", () => {
    // Its top left is in the left half; most of it is in the right.
    expect(nearestCorner(380, 10, size, ROOM)).toBe("top-right");
  });
});

describe("settlePreview", () => {
  it("measures from the nearest corner, and puts the window back where it was let go", () => {
    const rect = { x: 600, y: 450, width: 100, height: 80 };
    const place = settlePreview(rect, ROOM);
    expect(place).toEqual({ corner: "bottom-right", offsetX: 100, offsetY: 70 });
    expect(placePreview(place, rect, ROOM)).toEqual(rect);
  });
});

describe("resizePreview", () => {
  const start = { x: 300, y: 200, width: 200, height: 150 };

  it("moves only the edges held", () => {
    expect(resizePreview(start, "e", 40, 99, ROOM, null)).toEqual({ ...start, width: 240 });
    expect(resizePreview(start, "n", 99, -30, ROOM, null)).toEqual({
      ...start,
      y: 170,
      height: 180,
    });
    expect(resizePreview(start, "sw", -20, 10, ROOM, null)).toEqual({
      x: 280,
      y: 200,
      width: 220,
      height: 160,
    });
  });

  it("takes any shape", () => {
    const tall = resizePreview(start, "s", 0, 200, ROOM, null);
    expect(tall.width).toBe(200);
    expect(tall.height).toBe(350);
  });

  it("keeps the plate's shape when asked to", () => {
    const wider = resizePreview(start, "e", 100, 0, ROOM, 0.5);
    expect(wider.width).toBe(300);
    expect(wider.height).toBe(previewHeight(300, 0.5));
  });

  it("stays within the limits and the canvas", () => {
    expect(resizePreview(start, "e", -500, 0, ROOM, null).width).toBe(MIN_PREVIEW_WIDTH);
    expect(resizePreview(start, "n", 0, 500, ROOM, null).height).toBe(MIN_PREVIEW_HEIGHT);
    // The right edge stops at the canvas's.
    expect(resizePreview(start, "e", 5000, 0, ROOM, null).width).toBe(800 - 300);
    expect(resizePreview(start, "w", -5000, 0, ROOM, null)).toMatchObject({ x: 0, width: 500 });
  });
});

describe("the picture's view", () => {
  const plate = { width: 400, height: 200 };

  it("fits the plate in the picture, centred, with the margin round it", () => {
    const side = 200 + PREVIEW_FIT_MARGIN * 2;
    expect(fitPreviewView(plate, { width: side, height: side })).toEqual({
      zoom: 0.5,
      offsetX: PREVIEW_FIT_MARGIN,
      offsetY: 50 + PREVIEW_FIT_MARGIN,
    });
  });

  it("zooms about the pointer", () => {
    const view = { zoom: 1, offsetX: 0, offsetY: 0 };
    const zoomed = zoomPreviewAt(view, 2, 100, 50, 0.5);
    expect(zoomed).toEqual({ zoom: 2, offsetX: -100, offsetY: -50 });
  });

  it("zooms out to a quarter of the fit, and in as far as the canvas does", () => {
    const view = { zoom: 1, offsetX: 0, offsetY: 0 };
    expect(zoomPreviewAt(view, 0.001, 0, 0, 0.4).zoom).toBeCloseTo(0.1);
    expect(zoomPreviewAt(view, 1000, 0, 0, 0.4).zoom).toBe(MAX_PREVIEW_ZOOM);
  });
});

describe("the preview preferences", () => {
  it("start shut, in the bottom right, the plate's shape, smooth", () => {
    const prefs = defaultPreferences();
    expect(prefs.showPreview).toBe(false);
    expect(prefs.previewCorner).toBe("bottom-right");
    expect([prefs.previewOffsetX, prefs.previewOffsetY]).toEqual([PREVIEW_MARGIN, PREVIEW_MARGIN]);
    expect(prefs.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(prefs.previewHeight).toBeNull();
    expect(prefs.previewSmooth).toBe(true);
  });

  it("keep where the window was put, but start it shut", () => {
    const storage = fakeStorage();
    const store = new EditorStore({ storage });
    store.togglePreview();
    store.setPreviewPlace(
      { corner: "top-left", offsetX: 40, offsetY: 50 },
      { width: 321, height: 222 },
    );
    store.togglePreviewSmooth();

    const loaded = loadPreferences(storage);
    expect(loaded.showPreview).toBe(false);
    expect(loaded.previewCorner).toBe("top-left");
    expect([loaded.previewOffsetX, loaded.previewOffsetY]).toEqual([40, 50]);
    expect([loaded.previewWidth, loaded.previewHeight]).toEqual([321, 222]);
    expect(loaded.previewSmooth).toBe(false);
  });

  it("keep the size when the window is only moved", () => {
    const store = new EditorStore({ storage: null });
    store.setPreviewPlace({ corner: "top-right", offsetX: 9, offsetY: 9 });
    const { prefs } = store.getState();
    expect(prefs.previewCorner).toBe("top-right");
    expect(prefs.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(prefs.previewHeight).toBeNull();
  });

  it("fall back to the defaults when the file holds nonsense", () => {
    const storage = fakeStorage();
    savePreferences(
      {
        ...defaultPreferences(),
        previewCorner: "middle" as never,
        previewOffsetX: -4,
        previewOffsetY: Number.NaN,
        previewWidth: Number.NaN,
        previewHeight: "tall" as never,
      },
      storage,
    );
    const loaded = loadPreferences(storage);
    expect(loaded.previewCorner).toBe("bottom-right");
    expect([loaded.previewOffsetX, loaded.previewOffsetY]).toEqual([
      PREVIEW_MARGIN,
      PREVIEW_MARGIN,
    ]);
    expect(loaded.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(loaded.previewHeight).toBeNull();
  });

  it("read a window saved before it could be any shape as the plate's shape, in its corner", () => {
    const storage = fakeStorage();
    const { previewOffsetX, previewOffsetY, previewHeight, ...older } = defaultPreferences();
    savePreferences({ ...older, previewCorner: "top-left", previewWidth: 300 } as never, storage);
    const loaded = loadPreferences(storage);
    expect(loaded.previewCorner).toBe("top-left");
    expect([loaded.previewOffsetX, loaded.previewOffsetY]).toEqual([
      PREVIEW_MARGIN,
      PREVIEW_MARGIN,
    ]);
    expect(loaded.previewWidth).toBe(300);
    expect(loaded.previewHeight).toBeNull();
  });

  it("hold a stored size to the limits", () => {
    expect(clampPreviewWidth(10)).toBe(MIN_PREVIEW_WIDTH);
    expect(clampPreviewWidth(99999)).toBe(MAX_PREVIEW_SIDE);
    expect(clampPreviewHeight(10)).toBe(MIN_PREVIEW_HEIGHT);
    expect(clampPreviewHeight(99999)).toBe(MAX_PREVIEW_SIDE);
  });
});
