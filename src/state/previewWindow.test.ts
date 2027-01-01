import { describe, expect, it } from "vitest";
import { defaultPreferences, loadPreferences, savePreferences } from "@/state/persistence";
import {
  clampPreviewHeight,
  clampPreviewWidth,
  DEFAULT_PREVIEW_WIDTH,
  firstPreviewPlace,
  fitPreview,
  fitPreviewView,
  MAX_PREVIEW_SIDE,
  MAX_PREVIEW_ZOOM,
  MIN_PREVIEW_HEIGHT,
  MIN_PREVIEW_WIDTH,
  PREVIEW_FRAME,
  PREVIEW_MARGIN,
  PREVIEW_TITLE,
  pictureSize,
  placePreview,
  previewHeight,
  resizePreview,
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
  it("follows the plate's shape, plus the frame and the title", () => {
    const width = 200 + PREVIEW_FRAME * 2;
    expect(previewHeight(width, 0.5)).toBe(100 + PREVIEW_FRAME * 2 + PREVIEW_TITLE);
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

  it("gives way to an app window smaller than it, one side at a time", () => {
    const room = { width: 200, height: 600 };
    expect(fitPreview({ width: 240, height: 180 }, 0.5, room)).toEqual({
      width: 200,
      height: 180,
    });
  });
});

describe("placePreview", () => {
  const size = { width: 100, height: 80 };

  it("sits where it was put", () => {
    expect(placePreview({ x: 30, y: 40 }, size, ROOM)).toEqual({ x: 30, y: 40, ...size });
  });

  it("sits on whole pixels, wherever the pointer put it", () => {
    expect(placePreview({ x: 30.4, y: 40.6 }, size, ROOM)).toMatchObject({ x: 30, y: 41 });
  });

  it("stays on screen across, as a floating panel does", () => {
    expect(placePreview({ x: 750, y: 40 }, size, ROOM).x).toBe(800 - 100);
    expect(placePreview({ x: -20, y: 40 }, size, ROOM).x).toBe(0);
  });

  it("may hang off the bottom, as far as its title bar", () => {
    expect(placePreview({ x: 30, y: 560 }, size, ROOM).y).toBe(560);
    expect(placePreview({ x: 30, y: 900 }, size, ROOM).y).toBe(600 - PREVIEW_TITLE);
    expect(placePreview({ x: 30, y: -10 }, size, ROOM).y).toBe(0);
  });

  it("stays below a title bar the page draws", () => {
    const room = { ...ROOM, top: 32 };
    expect(placePreview({ x: 30, y: 10 }, size, room).y).toBe(32);
    const start = { x: 30, y: 52, width: 200, height: 150 };
    expect(resizePreview(start, "n", 0, -500, room, null)).toMatchObject({ y: 32, height: 170 });
  });
});

describe("firstPreviewPlace", () => {
  it("opens in the canvas's bottom right, just inside its edge", () => {
    const canvas = { x: 40, y: 50, width: 600, height: 400 };
    expect(firstPreviewPlace({ width: 100, height: 80 }, canvas)).toEqual({
      x: 40 + 600 - 100 - PREVIEW_MARGIN,
      y: 50 + 400 - 80 - PREVIEW_MARGIN,
    });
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

  it("stays within the limits and the app window", () => {
    expect(resizePreview(start, "e", -500, 0, ROOM, null).width).toBe(MIN_PREVIEW_WIDTH);
    expect(resizePreview(start, "n", 0, 500, ROOM, null).height).toBe(MIN_PREVIEW_HEIGHT);
    // The right edge stops at the window's.
    expect(resizePreview(start, "e", 5000, 0, ROOM, null).width).toBe(800 - 300);
    expect(resizePreview(start, "w", -5000, 0, ROOM, null)).toMatchObject({ x: 0, width: 500 });
  });

  it("is not made shorter by the bottom edge of a window hanging off the bottom", () => {
    const hanging = { x: 300, y: 500, width: 200, height: 150 };
    expect(resizePreview(hanging, "s", 0, 5, ROOM, null).height).toBe(150);
    expect(resizePreview(hanging, "s", 0, -20, ROOM, null).height).toBe(130);
  });
});

describe("the picture's view", () => {
  const plate = { width: 400, height: 200 };

  it("fits the plate in the picture, centred", () => {
    expect(fitPreviewView(plate, { width: 200, height: 200 })).toEqual({
      zoom: 0.5,
      offsetX: 0,
      offsetY: 50,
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
  it("start shut, not yet moved, the plate's shape, smooth", () => {
    const prefs = defaultPreferences();
    expect(prefs.showPreview).toBe(false);
    expect(prefs.previewPosition).toBeNull();
    expect(prefs.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(prefs.previewHeight).toBeNull();
    expect(prefs.previewSmooth).toBe(true);
  });

  it("keep where the window was put, but start it shut", () => {
    const storage = fakeStorage();
    const store = new EditorStore({ storage });
    store.togglePreview();
    store.movePreview(40, 50, { width: 321, height: 222 });
    store.togglePreviewSmooth();

    const loaded = loadPreferences(storage);
    expect(loaded.showPreview).toBe(false);
    expect(loaded.previewPosition).toEqual({ x: 40, y: 50 });
    expect([loaded.previewWidth, loaded.previewHeight]).toEqual([321, 222]);
    expect(loaded.previewSmooth).toBe(false);
  });

  it("keep the size when the window is only moved", () => {
    const store = new EditorStore({ storage: null });
    store.movePreview(9, 9);
    const { prefs } = store.getState();
    expect(prefs.previewPosition).toEqual({ x: 9, y: 9 });
    expect(prefs.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(prefs.previewHeight).toBeNull();
  });

  it("fall back to the defaults when the file holds nonsense", () => {
    const storage = fakeStorage();
    savePreferences(
      {
        ...defaultPreferences(),
        previewPosition: { x: 4, y: Number.NaN },
        previewWidth: Number.NaN,
        previewHeight: "tall" as never,
      },
      storage,
    );
    const loaded = loadPreferences(storage);
    expect(loaded.previewPosition).toBeNull();
    expect(loaded.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(loaded.previewHeight).toBeNull();
  });

  it("read a window saved in a corner of the canvas, any shape or not, as not yet moved", () => {
    const storage = fakeStorage();
    const { previewPosition, previewHeight, ...older } = defaultPreferences();
    savePreferences(
      { ...older, previewCorner: "top-left", previewOffsetX: 40, previewWidth: 300 } as never,
      storage,
    );
    const loaded = loadPreferences(storage);
    expect(loaded.previewPosition).toBeNull();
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

describe("the preview's place in the stack", () => {
  it("opens in front, goes behind a pressed panel, and comes back when pressed", () => {
    const store = new EditorStore({ storage: null });
    store.togglePreview();
    expect(store.getState().previewBehind).toBe(false);
    expect(store.getState().frontWindow).toBe("preview");
    store.movePanel("layers", 10, 10);
    store.raisePanel("layers");
    expect(store.getState().previewBehind).toBe(true);
    store.raisePreview();
    expect(store.getState().previewBehind).toBe(false);
  });

  it("is in front of Character Lookup or behind it, by which was pressed last", () => {
    const store = new EditorStore({ storage: null });
    store.togglePreview();
    store.toggleLookup();
    expect(store.getState().frontWindow).toBe("lookup");
    store.raisePreview();
    expect(store.getState().frontWindow).toBe("preview");
  });
});
