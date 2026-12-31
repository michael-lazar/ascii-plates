import { describe, expect, it } from "vitest";
import { BUILT_IN_DEFAULTS, cloneDefaults } from "@/core/plate";
import {
  defaultPreferences,
  loadLibrary,
  loadPreferences,
  savePreferences,
} from "@/state/persistence";
import { EditorStore } from "@/state/store";

function fakeStorage(): Storage {
  const storage = new Map<string, string>();
  return {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } as unknown as Storage;
}

describe("what a launch starts over", () => {
  it("does not keep the session's panels, windows, switches or paste mode", () => {
    const storage = fakeStorage();
    const store = new EditorStore({ storage });
    store.movePanel("document", 100, 100);
    store.toggleLookup();
    store.togglePreview();
    store.toggleSplines();
    store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
    store.toggleReference();
    store.setPasteMode("under");
    store.setCanvasView("plaintext");
    store.togglePreviewFlip("h");
    store.togglePreviewFlip("v");
    // Something that is kept, so the window's part is written at all.
    store.toggleGrid();

    const loaded = loadPreferences(storage);
    const fresh = defaultPreferences();

    expect(loaded.showGrid).toBe(true);
    expect(loaded.panels).toEqual(fresh.panels);
    expect(loaded.showLookup).toBe(false);
    expect(loaded.lookupPosition).toBeNull();
    expect(loaded.showPreview).toBe(false);
    expect(loaded.showSplines).toBe(true);
    expect(loaded.showReference).toBe(false);
    expect(loaded.pasteMode).toBe("transparent");
    expect(loaded.canvasView).toBe("color");
    expect(loaded.previewFlipH).toBe(false);
    expect(loaded.previewFlipV).toBe(false);
  });

  it("keeps them for as long as the window is open", () => {
    const store = new EditorStore({ storage: fakeStorage() });
    store.toggleLookup();
    store.setPasteMode("over");

    expect(store.getState().prefs.showLookup).toBe(true);
    expect(store.getState().prefs.pasteMode).toBe("over");
  });

  it("ignores them in preferences saved before they stopped being kept", () => {
    const storage = fakeStorage();
    storage.setItem(
      "ascii-plates.window.v1",
      JSON.stringify({ showLookup: true, pasteMode: "under", showGrid: true }),
    );

    const loaded = loadPreferences(storage);

    expect(loaded.showLookup).toBe(false);
    expect(loaded.pasteMode).toBe("transparent");
    expect(loaded.showGrid).toBe(true);
  });
});

describe("the guides' division", () => {
  it("starts at thirds, and is kept across a launch", () => {
    const storage = fakeStorage();
    const store = new EditorStore({ storage });
    expect(store.getState().prefs.guideDivisions).toBe(3);

    store.setGuideDivisions(5);
    expect(store.getState().prefs.showGuides).toBe(true);
    expect(loadPreferences(storage).guideDivisions).toBe(5);
  });

  it("falls back to thirds for a count it does not draw", () => {
    const storage = fakeStorage();
    storage.setItem("ascii-plates.window.v1", JSON.stringify({ guideDivisions: 7 }));
    expect(loadPreferences(storage).guideDivisions).toBe(3);
  });
});

describe("the backdrop", () => {
  it("matches the canvas unless it is fixed", () => {
    expect(defaultPreferences().backdrop).toBe("paper");
    const storage = fakeStorage();
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ backdrop: "dark" }));
    expect(loadPreferences(storage).backdrop).toBe("dark");
  });

  it("keeps Adapt to color theme", () => {
    const storage = fakeStorage();
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ backdrop: "paper" }));
    expect(loadPreferences(storage).backdrop).toBe("paper");
  });

  it("reads the old name of Adapt to color theme, and the dropped Match appearance, as it", () => {
    const storage = fakeStorage();
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ backdrop: "canvas" }));
    expect(loadPreferences(storage).backdrop).toBe("paper");
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ backdrop: "appearance" }));
    expect(loadPreferences(storage).backdrop).toBe("paper");
  });
});

describe("whether a pen has been seen", () => {
  it("starts unseen, and reads the old Pan with one finger as seen only when it was on", () => {
    expect(defaultPreferences().penSeen).toBe(false);
    const storage = fakeStorage();
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ penOnly: true }));
    expect(loadPreferences(storage).penSeen).toBe(true);
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ penOnly: false }));
    expect(loadPreferences(storage).penSeen).toBe(false);
  });
});

describe("the appearance", () => {
  it("follows the system unless it is fixed, and is shared by every window", () => {
    expect(defaultPreferences().appearance).toBe("system");
    const storage = fakeStorage();
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ appearance: "dark" }));
    expect(loadPreferences(storage).appearance).toBe("dark");
    storage.setItem("ascii-plates.library.v1", JSON.stringify({ appearance: "dim" }));
    expect(loadPreferences(storage).appearance).toBe("system");
  });
});

describe("the defaults for a new document", () => {
  it("start as the app came", () => {
    expect(defaultPreferences().newDocument).toEqual(BUILT_IN_DEFAULTS);
  });

  it("are shared by every window, with the rest of the library", () => {
    const storage = fakeStorage();
    const newDocument = { ...cloneDefaults(BUILT_IN_DEFAULTS), width: 64, height: 24 };
    newDocument.frame.border = "double";
    savePreferences({ ...defaultPreferences(), newDocument }, storage, ["newDocument"]);

    expect(loadLibrary(storage)?.newDocument).toEqual(newDocument);
    expect(loadPreferences(storage).newDocument).toEqual(newDocument);
  });

  it("are read the way a file is: clamped, and filled in where missing", () => {
    const storage = fakeStorage();
    storage.setItem(
      "ascii-plates.library.v1",
      JSON.stringify({
        newDocument: {
          width: 99_999,
          height: "tall",
          font: { size: 500 },
          frame: { masked: true },
        },
      }),
    );

    const { newDocument } = loadPreferences(storage);

    expect(newDocument.width).toBe(1000);
    expect(newDocument.height).toBe(BUILT_IN_DEFAULTS.height);
    expect(newDocument.font.size).toBe(96);
    expect(newDocument.font.family).toBe(BUILT_IN_DEFAULTS.font.family);
    expect(newDocument.themeId).toBe(BUILT_IN_DEFAULTS.themeId);
    expect(newDocument.frame).toEqual({ ...BUILT_IN_DEFAULTS.frame, masked: true });
  });
});
