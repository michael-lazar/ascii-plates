import { describe, expect, it } from "vitest";
import { defaultPreferences, loadPreferences, savePreferences } from "@/state/persistence";
import {
  clampPreviewWidth,
  cornerOffset,
  DEFAULT_PREVIEW_WIDTH,
  fitPreview,
  innerEdges,
  MAX_PREVIEW_WIDTH,
  MIN_PREVIEW_WIDTH,
  nearestCorner,
  PREVIEW_FRAME,
  PREVIEW_MARGIN,
  PREVIEW_TITLE,
  previewHeight,
  resizedWidth,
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

describe("fitPreview", () => {
  it("is the width asked for when there is room", () => {
    expect(fitPreview(240, 0.5, ROOM).width).toBe(240);
  });

  it("gives way to a canvas narrower than it", () => {
    const room = { width: 200, height: 600 };
    expect(fitPreview(240, 0.5, room).width).toBe(200 - PREVIEW_MARGIN * 2);
  });

  it("gives way to a canvas too short for its height", () => {
    // A tall plate: the height runs out long before the width does.
    const size = fitPreview(400, 3, { width: 800, height: 300 });
    expect(size.height).toBeLessThanOrEqual(300 - PREVIEW_MARGIN * 2);
    expect(size.width).toBeLessThan(400);
  });
});

describe("cornerOffset", () => {
  const size = { width: 100, height: 80 };

  it("keeps the margin from both edges of its corner", () => {
    expect(cornerOffset("top-left", size, ROOM)).toEqual({ x: PREVIEW_MARGIN, y: PREVIEW_MARGIN });
    expect(cornerOffset("bottom-right", size, ROOM)).toEqual({
      x: 800 - 100 - PREVIEW_MARGIN,
      y: 600 - 80 - PREVIEW_MARGIN,
    });
  });

  it("moves with the canvas when the canvas changes size", () => {
    const bigger = { width: 1000, height: 700 };
    expect(cornerOffset("bottom-right", size, bigger)).toEqual({
      x: 1000 - 100 - PREVIEW_MARGIN,
      y: 700 - 80 - PREVIEW_MARGIN,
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

describe("innerEdges", () => {
  it("are the edges facing into the canvas", () => {
    expect(innerEdges("bottom-right")).toEqual({ across: "left", down: "top" });
    expect(innerEdges("top-left")).toEqual({ across: "right", down: "bottom" });
    expect(innerEdges("bottom-left")).toEqual({ across: "right", down: "top" });
  });
});

describe("resizedWidth", () => {
  it("grows as an inner edge is pulled away from the pinned corner", () => {
    // Pinned bottom right, so the inner edge is on the left: pulling left grows it.
    expect(resizedWidth(200, -50, 0, "across", "bottom-right", 0.5)).toBe(250);
    expect(resizedWidth(200, 50, 0, "across", "bottom-left", 0.5)).toBe(250);
  });

  it("turns the top or bottom edge's travel into width through the plate's shape", () => {
    expect(resizedWidth(200, 0, -50, "down", "bottom-right", 0.5)).toBe(300);
    expect(resizedWidth(200, 0, 50, "down", "top-left", 0.5)).toBe(300);
  });

  it("follows whichever edge has gone further at the corner", () => {
    expect(resizedWidth(200, -10, -50, "both", "bottom-right", 0.5)).toBe(300);
    expect(resizedWidth(200, -80, -10, "both", "bottom-right", 0.5)).toBe(280);
  });

  it("stays within the limits", () => {
    expect(resizedWidth(200, 500, 0, "across", "bottom-right", 0.5)).toBe(MIN_PREVIEW_WIDTH);
    expect(resizedWidth(200, -5000, 0, "across", "bottom-right", 0.5)).toBe(MAX_PREVIEW_WIDTH);
  });
});

describe("the preview preferences", () => {
  it("start shut, in the bottom right, smooth", () => {
    const prefs = defaultPreferences();
    expect(prefs.showPreview).toBe(false);
    expect(prefs.previewCorner).toBe("bottom-right");
    expect(prefs.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
    expect(prefs.previewSmooth).toBe(true);
  });

  it("keep where the window was put, but start it shut", () => {
    const storage = fakeStorage();
    const store = new EditorStore({ storage });
    store.togglePreview();
    store.setPreviewCorner("top-left");
    store.setPreviewWidth(321);
    store.togglePreviewSmooth();

    const loaded = loadPreferences(storage);
    expect(loaded.showPreview).toBe(false);
    expect(loaded.previewCorner).toBe("top-left");
    expect(loaded.previewWidth).toBe(321);
    expect(loaded.previewSmooth).toBe(false);
  });

  it("fall back to the defaults when the file holds nonsense", () => {
    const storage = fakeStorage();
    savePreferences(
      {
        ...defaultPreferences(),
        previewCorner: "middle" as never,
        previewWidth: Number.NaN,
      },
      storage,
    );
    const loaded = loadPreferences(storage);
    expect(loaded.previewCorner).toBe("bottom-right");
    expect(loaded.previewWidth).toBe(DEFAULT_PREVIEW_WIDTH);
  });

  it("hold a stored width to the limits", () => {
    expect(clampPreviewWidth(10)).toBe(MIN_PREVIEW_WIDTH);
    expect(clampPreviewWidth(99999)).toBe(MAX_PREVIEW_WIDTH);
  });

  it("open the window when a corner is chosen", () => {
    const store = new EditorStore({ storage: null });
    store.setPreviewCorner("top-right");
    expect(store.getState().prefs.showPreview).toBe(true);
    expect(store.getState().prefs.previewCorner).toBe("top-right");
  });
});
