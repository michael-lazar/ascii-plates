import { describe, expect, it } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_DEFAULT, COLOR_INHERIT, directColor, directFromHex } from "@/core/colors";
import { ATTR_BOLD, ATTR_ITALIC, ATTR_UNDERLINE, EMPTY, getCell, WIDE_CONT } from "@/core/grid";
import { HOTKEY_SETS } from "@/core/hotkeys";
import {
  activeLayer,
  BUILT_IN_DEFAULTS,
  cloneDefaults,
  compositePlate,
  createPlate,
  MAX_SWATCHES,
  plateTheme,
} from "@/core/plate";
import { DEFAULT_REFERENCE_OPACITY } from "@/core/reference";
import { combineSelection, polygonSelection, rectSelection } from "@/core/selection";
import { DEFAULT_THEME_ID, getTheme, themeStatus, userThemeId } from "@/core/themes";
import { getAmbiguousWidth, setAmbiguousWidth } from "@/core/unicode";
import { loadPreferences, savePreferences } from "@/state/persistence";
import { EditorStore } from "@/state/store";
import { attrDef } from "@/state/types";

/** Save the document's colours as a new theme and move the document to it. */
function saveAs(store: EditorStore, name: string): string {
  return store.saveThemeAs(name, store.getState().plate, true);
}

function setup(width = 8, height = 4): EditorStore {
  const store = new EditorStore({ storage: null });
  store.newDocument(width, height);
  store.setBorderStyle(BORDER_NONE_ID);
  return store;
}

describe("the default font", () => {
  it("is named once the machine says what monospace is, along with an untouched plate", () => {
    const store = new EditorStore({ storage: null });
    expect(store.getState().plate.font.family).toBe("monospace");

    store.resolveDefaultFont("Menlo");

    expect(store.getState().defaultFont.family).toBe("Menlo");
    expect(store.getState().plate.font.family).toBe("Menlo");
    expect(store.getState().dirty).toBe(false);
    store.newDocument();
    expect(store.getState().plate.font.family).toBe("Menlo");
  });

  it("leaves a plate that names its own family alone", () => {
    const store = new EditorStore({ storage: null });
    store.setFont({ family: "Iosevka" });

    store.resolveDefaultFont("Menlo");

    expect(store.getState().plate.font.family).toBe("Iosevka");
  });

  it("names a generic font in a file opened afterwards", () => {
    const store = new EditorStore({ storage: null });
    store.resolveDefaultFont("Menlo");

    store.openPlate(createPlate(), "old.plate");

    expect(store.getState().plate.font.family).toBe("Menlo");
  });

  it("is not saved: every launch finds it out again", () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => {
        saved.set(key, value);
      },
    } as Storage;
    const first = new EditorStore({ storage });
    first.resolveDefaultFont("Menlo");
    first.toggleGrid();

    const next = new EditorStore({ storage });

    expect(next.getState().defaultFont.family).toBe("monospace");
  });
});

describe("the defaults in Settings", () => {
  function withDefaults(edit: (defaults: ReturnType<typeof cloneDefaults>) => void): EditorStore {
    const store = new EditorStore({ storage: null });
    const newDocument = cloneDefaults(BUILT_IN_DEFAULTS);
    edit(newDocument);
    store.applySettings({
      newDocument,
      cursorStyle: "block",
      animateBlink: false,
      appearance: "dark",
      backdrop: "dark",
      collapseSidebar: false,
    });
    return store;
  }

  it("are what New starts a plate with", () => {
    const store = withDefaults((d) => {
      d.width = 64;
      d.height = 24;
      d.font = { ...d.font, family: "Iosevka", size: 18 };
      d.themeId = "vga";
      d.frame = { enabled: true, border: "double", masked: true, inset: { x: 3, y: 1 } };
    });

    store.newDocument();

    const { plate } = store.getState();
    expect(plate).toMatchObject({ width: 64, height: 24, themeId: "vga" });
    expect(plate.font).toMatchObject({ family: "Iosevka", size: 18 });
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.defaultColors).toEqual(getTheme("vga").defaultColors);
    expect(plate.frame).toEqual({
      enabled: true,
      masked: true,
      border: "double",
      inset: { x: 3, y: 1 },
    });
  });

  it("never change a plate that is already open", () => {
    const store = new EditorStore({ storage: null });
    const before = store.getState().plate;
    const newDocument = { ...cloneDefaults(BUILT_IN_DEFAULTS), width: 64 };

    store.applySettings({
      newDocument,
      cursorStyle: "block",
      animateBlink: false,
      appearance: "dark",
      backdrop: "dark",
      collapseSidebar: false,
    });

    expect(store.getState().plate).toBe(before);
    expect(store.getState().prefs).toMatchObject({ cursorStyle: "block", animateBlink: false });
  });

  it("give way to a size asked for, as text imported as a plate is", () => {
    const store = withDefaults((d) => {
      d.width = 64;
    });

    expect(store.newPlate({ width: 12, height: 5 })).toMatchObject({ width: 12, height: 5 });
  });

  it("fall back to the default theme when theirs has been deleted", () => {
    const store = withDefaults((d) => {
      d.themeId = userThemeId("Gone");
    });

    store.newDocument();

    expect(store.getState().plate.themeId).toBe(DEFAULT_THEME_ID);
  });

  it("are what Reset in the Document panel goes back to", () => {
    const store = withDefaults((d) => {
      d.font = { ...d.font, family: "Iosevka", size: 20 };
    });
    store.setFont({ family: "Menlo", size: 12 });

    store.resetFont();

    expect(store.getState().plate.font).toMatchObject({ family: "Iosevka", size: 20 });
  });

  it("keep a family of their own when the machine names monospace", () => {
    const store = withDefaults((d) => {
      d.font = { ...d.font, family: "Iosevka" };
    });

    store.resolveDefaultFont("Menlo");

    expect(store.getState().defaultFont.family).toBe("Iosevka");
    // A file in the generic family is named for the machine's face, not the default's.
    store.openPlate(createPlate(), "old.plate");
    expect(store.getState().plate.font.family).toBe("Menlo");
  });
});

describe("settings being tried", () => {
  it("are shown and not saved, and go when the preview ends", () => {
    const storage = fakeStorageForPreview();
    const store = new EditorStore({ storage });
    const before = store.getState().prefs;

    store.previewSettings({ appearance: "dark", backdrop: "paper" });
    expect(store.getState().prefs).toMatchObject({ appearance: "dark", backdrop: "paper" });
    expect(loadPreferences(storage).appearance).toBe("system");

    store.endPreview();
    expect(store.getState().prefs).toBe(before);
  });

  it("stay on show over another change, which is saved without them", () => {
    const storage = fakeStorageForPreview();
    const store = new EditorStore({ storage });

    store.previewSettings({ appearance: "dark" });
    store.toggleBlinkAnimation();
    expect(store.getState().prefs).toMatchObject({ appearance: "dark", animateBlink: false });
    expect(loadPreferences(storage)).toMatchObject({ appearance: "system", animateBlink: false });
  });

  it("are kept by applying the settings", () => {
    const storage = fakeStorageForPreview();
    const store = new EditorStore({ storage });
    const prefs = store.getState().prefs;

    store.previewSettings({ appearance: "dark" });
    store.applySettings({ ...prefs, appearance: "dark" });
    store.endPreview();
    expect(store.getState().prefs.appearance).toBe("dark");
    expect(loadPreferences(storage).appearance).toBe("dark");
  });
});

function fakeStorageForPreview(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
  } as unknown as Storage;
}

describe("undo and redo", () => {
  function painted(): EditorStore {
    const store = setup();
    store.setCursor(0, 0);
    store.typeText("a");
    store.setTheme("vga");
    return store;
  }

  it("names the step each would take", () => {
    const store = painted();
    expect(store.undoLabel).toBe("Change theme");
    expect(store.redoLabel).toBeNull();

    store.undo();
    expect(store.undoLabel).toBe("Type text");
    expect(store.redoLabel).toBe("Change theme");
  });

  it("says in the footer what was undone and redone", () => {
    const store = painted();

    store.undo();
    expect(store.getState().message).toBe("Undo: Change theme");
    store.undo();
    expect(store.getState().message).toBe("Undo: Type text");
    store.redo();
    expect(store.getState().message).toBe("Redo: Type text");
  });

  it("says when there is nothing left", () => {
    const store = setup();
    store.undo();
    expect(store.getState().message).toBe("Nothing to undo");
    store.redo();
    expect(store.getState().message).toBe("Nothing to redo");
  });

  it("lets the message go once a new step is taken", () => {
    const store = painted();
    store.undo();
    store.setCursor(5, 0);
    expect(store.getState().message).toBe("Undo: Change theme");

    store.typeText("b");

    expect(store.getState().message).toBe("");
  });

  it("leaves a message that came after it alone", () => {
    const store = painted();
    store.undo();
    store.setMessage("Copied");

    store.typeText("b");

    expect(store.getState().message).toBe("Copied");
  });

  it("takes the cursor back to where typing began, and redo forward again", () => {
    const store = setup();
    store.setCursor(2, 1);
    store.typeText("ab");
    store.setCursor(7, 3);

    store.undo();
    expect(store.getState().cursor).toEqual({ x: 2, y: 1 });
    store.redo();
    expect(store.getState().cursor).toEqual({ x: 4, y: 1 });

    store.backspace();
    expect(store.getState().cursor).toEqual({ x: 3, y: 1 });
    store.undo();
    expect(store.getState().cursor).toEqual({ x: 4, y: 1 });
  });

  it("asks for the cells it put back to be shown, with the cursor", () => {
    const store = setup();
    store.setCursor(2, 1);
    store.typeText("ab");
    store.setCursor(0, 3);
    store.typeText("c");

    store.undo();
    expect(store.getState().viewRequest).toMatchObject({
      kind: "reveal",
      rect: { x: 0, y: 3, width: 1, height: 1 },
    });
    store.undo();
    expect(store.getState().viewRequest).toMatchObject({
      kind: "reveal",
      rect: { x: 2, y: 1, width: 2, height: 1 },
    });
  });

  it("leaves the cursor where it is when undoing a step not typed", () => {
    const store = painted();
    store.setCursor(5, 2);
    store.undo();
    expect(store.getState().cursor).toEqual({ x: 5, y: 2 });
  });

  it("goes with any other message when the message is dismissed", () => {
    const store = painted();
    store.undo();

    store.dismissMessage();

    expect(store.getState().message).toBe("");
  });

  it("leaves the eyes, locks and names alone, which are not on it", () => {
    const store = setup();
    const first = store.getState().plate.layers[0]!.id;
    store.addLayer();
    store.setLayerVisible(first, false);
    store.setLayerLocked(first, true);
    store.renameLayer(first, "Sky");
    store.setBackgroundVisible(false);
    const layers = () =>
      store.getState().plate.layers.map(({ name, visible, locked }) => ({ name, visible, locked }));

    store.undo();
    expect(store.undoLabel).toBeNull();
    expect(layers()).toEqual([{ name: "Sky", visible: false, locked: true }]);
    expect(store.getState().plate.backgroundVisible).toBe(false);
    store.setLayerVisible(first, true);
    store.redo();
    expect(layers()[0]).toEqual({ name: "Sky", visible: true, locked: true });
    expect(layers()).toHaveLength(2);
  });
});

describe("the composited plate", () => {
  it("is kept until something changes it", () => {
    const store = setup();
    const first = store.composited();
    expect(store.composited()).toBe(first);

    // Moving the pointer is not a change to the artwork.
    store.setHover({ x: 2, y: 2 });
    expect(store.composited()).toBe(first);

    store.typeGrapheme("x");
    expect(getCell(store.composited(), 0, 0).char).toBe("x");
  });

  it("is not carried from one document into the next", () => {
    const store = setup();
    store.typeGrapheme("x");
    const before = store.composited();

    // A fresh document starts its revision back at nought, which is the
    // case a cache keyed on the revision alone would get wrong.
    store.newDocument(8, 4);
    expect(store.composited()).not.toBe(before);
    expect(getCell(store.composited(), 0, 0).char).toBe(EMPTY);
  });

  it("comes out as a whole composite would, however strokes patch it", () => {
    // Wide glyphs, a second layer, and a frame that masks the art are the
    // cases where one cell's composite depends on its neighbours.
    const store = setup(14, 8);
    store.setBorderStyle("single");
    store.setFrameEnabled(true);
    store.setFrameMasked(true);
    store.addLayer();
    let seed = 7;
    const rnd = (n: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % n;
    };
    const glyphs = ["a", "#", "漢", "🙂", "", "b"];
    const layers = () => store.getState().plate.layers;

    for (let stroke = 0; stroke < 40; stroke++) {
      const tx = store.beginStroke();
      const layerId = layers()[rnd(layers().length)]!.id;
      for (let step = 0; step < 4; step++) {
        tx.setCell(layerId, rnd(14), rnd(8), {
          char: glyphs[rnd(glyphs.length)]!,
          fg: rnd(16),
          bg: rnd(3) === 0 ? COLOR_INHERIT : rnd(16),
        });
        store.strokeWrote();
        expect(store.composited()).toEqual(compositePlate(store.getState().plate));
      }
      if (rnd(4) === 0) store.cancelStroke();
      else store.endStroke("Pencil");
      expect(store.composited()).toEqual(compositePlate(store.getState().plate));
      if (rnd(3) === 0) {
        store.undo();
        expect(store.composited()).toEqual(compositePlate(store.getState().plate));
        if (rnd(2) === 0) store.redo();
        expect(store.composited()).toEqual(compositePlate(store.getState().plate));
      }
    }
  });

  it("knows whether it blinks, and learns again when it changes", () => {
    const store = setup();
    store.typeGrapheme("x");
    expect(store.compositedBlinks()).toBe(false);

    store.toggleAttr(attrDef("blink"));
    store.typeGrapheme("y");
    expect(store.compositedBlinks()).toBe(true);

    store.undo();
    expect(store.compositedBlinks()).toBe(false);
  });
});

describe("styles", () => {
  const cellAt = (store: EditorStore, x: number, y: number) =>
    getCell(activeLayer(store.getState().plate).grid, x, y);

  it("types in the brush's style, spaces included", () => {
    const store = setup();
    store.toggleAttr(attrDef("underline"));
    store.typeText("a b");
    expect(cellAt(store, 0, 0).attrs).toBe(ATTR_UNDERLINE);
    // A typed space is a real character, so an underlined run is unbroken.
    expect(cellAt(store, 1, 0)).toMatchObject({ char: " ", attrs: ATTR_UNDERLINE });
    expect(cellAt(store, 2, 0).attrs).toBe(ATTR_UNDERLINE);
  });

  it("writes the attributes as a part of their own", () => {
    const store = setup();
    store.toggleAttr(attrDef("bold"));
    const existing = { char: "q", fg: 1, bg: 2, attrs: ATTR_ITALIC };
    expect(store.brushCell(existing).attrs).toBe(ATTR_BOLD);

    // Off, a stroke keeps each cell's attributes, characters or not.
    store.setApply({ attr: false });
    const { brush } = store.getState();
    expect(store.brushCell(existing)).toEqual({ ...brush, attrs: ATTR_ITALIC });

    // On alone, it writes the whole set over the picture: bold replaces
    // italic rather than joining it, and the character stays.
    store.setApply({ attr: true, char: false, fg: false, bg: false });
    expect(store.brushCell(existing)).toEqual({ ...existing, attrs: ATTR_BOLD });
  });

  it("types in the brush's attributes, or keeps the cell's", () => {
    const store = setup();
    store.toggleAttr(attrDef("bold"));
    store.typeText("a");
    expect(cellAt(store, 0, 0).attrs).toBe(ATTR_BOLD);

    store.setApply({ attr: false });
    store.toggleAttr(attrDef("bold"));
    store.toggleAttr(attrDef("italic"));
    store.setCursor(0, 0);
    store.typeText("b");
    expect(cellAt(store, 0, 0)).toMatchObject({ char: "b", attrs: ATTR_BOLD });
  });

  it("changes only the brush when nothing is selected", () => {
    const store = setup();
    store.typeText("a");
    store.toggleAttr(attrDef("bold"));
    expect(cellAt(store, 0, 0).attrs).toBeUndefined();
    expect(store.getState().brush.attrs).toBe(ATTR_BOLD);
  });

  it("sets a style across a selection, leaving its other styles alone", () => {
    const store = setup();
    store.toggleAttr(attrDef("italic"));
    store.typeText("ab");
    store.toggleAttr(attrDef("italic"));
    store.setCursor(2, 0);
    store.typeText("c");
    store.selectAll();

    store.toggleAttr(attrDef("bold"));
    expect(cellAt(store, 0, 0).attrs).toBe(ATTR_BOLD | ATTR_ITALIC);
    expect(cellAt(store, 2, 0).attrs).toBe(ATTR_BOLD);
    // Empty cells have no grapheme to carry it.
    expect(cellAt(store, 5, 2).attrs).toBeUndefined();
    expect(store.getState().history.entries.at(-1)?.label).toBe("Bold");

    store.toggleAttr(attrDef("bold"));
    expect(cellAt(store, 0, 0).attrs).toBe(ATTR_ITALIC);
    expect(store.getState().history.entries.at(-1)?.label).toBe("Remove bold");
  });

  /** "ab" and "cd" with an empty cell between, as pasted text has them, and the row selected. */
  function gappedRow(): EditorStore {
    const store = setup();
    store.typeText("ab");
    store.setCursor(3, 0);
    store.typeText("cd");
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 8, height: 1 }, width, height));
    return store;
  }

  it("runs a line across the gaps between characters", () => {
    const store = gappedRow();
    store.toggleAttr(attrDef("underline"));
    expect(cellAt(store, 2, 0)).toMatchObject({ char: " ", attrs: ATTR_UNDERLINE });
    // Past the last character the layer below still shows.
    expect(cellAt(store, 5, 0).char).toBe(EMPTY);
    expect(store.getState().history.entries.at(-1)?.label).toBe("Underline");

    // Off, the gap is a plain space, which shows and covers nothing.
    store.toggleAttr(attrDef("underline"));
    expect(cellAt(store, 2, 0)).toEqual({
      char: " ",
      fg: cellAt(store, 1, 0).fg,
      bg: COLOR_INHERIT,
    });
  });

  it("leaves gaps alone for a style that draws nothing on a space", () => {
    const store = gappedRow();
    store.toggleAttr(attrDef("bold"));
    expect(cellAt(store, 2, 0).char).toBe(EMPTY);
  });

  it("does not join characters across a cell the selection leaves out", () => {
    const store = setup();
    store.typeText("ab");
    store.setCursor(4, 0);
    store.typeText("cd");
    const { width, height } = store.getState().plate;
    const left = rectSelection({ x: 0, y: 0, width: 3, height: 1 }, width, height);
    const right = rectSelection({ x: 4, y: 0, width: 2, height: 1 }, width, height);
    store.setSelection(combineSelection(left, right, "add"));
    store.toggleAttr(attrDef("strike"));
    expect(cellAt(store, 2, 0).char).toBe(EMPTY);
    expect(cellAt(store, 3, 0).char).toBe(EMPTY);
  });

  it("recolors the selection when a color is picked", () => {
    const store = gappedRow();
    store.pickColor("fg", 4);
    expect(cellAt(store, 0, 0).fg).toBe(4);
    // An empty cell has no foreground to show.
    expect(cellAt(store, 2, 0).fg).toBe(COLOR_INHERIT);
    expect(store.getState().history.entries.at(-1)?.label).toBe("Recolor foreground");

    store.pickColor("bg", 5);
    expect(cellAt(store, 2, 0).bg).toBe(5);
    expect(cellAt(store, 7, 0).bg).toBe(5);
    expect(cellAt(store, 0, 1).bg).toBe(COLOR_INHERIT);
    expect(store.getState().history.entries.at(-1)?.label).toBe("Recolor background");

    store.pickColor("bg", COLOR_INHERIT);
    expect(cellAt(store, 2, 0).bg).toBe(COLOR_INHERIT);
    expect(store.getState().brush.bg).toBe(COLOR_INHERIT);
  });

  it("only loads the brush when a color is picked with nothing selected", () => {
    const store = setup();
    store.typeText("a");
    const steps = store.getState().history.entries.length;
    store.pickColor("fg", 4);
    expect(cellAt(store, 0, 0).fg).not.toBe(4);
    expect(store.getState().brush.fg).toBe(4);
    expect(store.getState().history.entries.length).toBe(steps);
  });

  it("leaves a locked layer alone", () => {
    const store = setup();
    store.typeText("a");
    const id = store.getState().plate.activeLayerId;
    store.setLayerLocked(id, true);
    store.selectAll();
    store.toggleAttr(attrDef("bold"));
    expect(cellAt(store, 0, 0).attrs).toBeUndefined();
  });
});

describe("the reference image", () => {
  const SRC = "data:image/png;base64,AAAA";
  const KEPT = `sha256-${"a".repeat(64)}.png`;

  /** A plate whose border's inside is 20 by 10 cells. */
  function bordered(): EditorStore {
    const store = new EditorStore({ storage: null });
    store.newDocument(30, 16);
    store.setFrameEnabled(true);
    store.setMargin("x", 4);
    store.setMargin("y", 2);
    return store;
  }

  it("is fitted to the whole canvas, border and all, in its own shape", () => {
    const store = bordered();
    // Square, on cells half as wide as they are tall: twice as many across.
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const ref = store.getState().plate.reference!;
    expect(ref.width).toBe(30);
    expect(ref.height).toBe(15);
    expect(ref.opacity).toBe(0.4);
    expect(store.getState().tool).toBe("reference");
  });

  it("is saved with the document, so placing it dirties it", () => {
    const store = bordered();
    store.markSaved("plate.plate", null);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    expect(store.getState().dirty).toBe(true);
  });

  it("says when it replaces one, since that cannot be undone", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5, "first.png");
    expect(store.getState().message).toBe("Reference image set from first.png");

    store.setReferenceImage(SRC, 100, 100, 0.5, "second.png");
    expect(store.getState().message).toBe("Replaced the reference image with second.png");
  });

  it("is not on the undo history", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.nudgeReference(1, 0);
    store.setReferenceOpacity(0.7);
    expect(store.canUndo).toBe(false);
  });

  it("stays where it is when a stroke is undone, or a layer added is", () => {
    const store = bordered();
    store.typeGrapheme("x");
    store.addLayer();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.nudgeReference(3, 1);
    const placed = store.getState().plate.reference;

    store.undo();
    store.undo();
    expect(store.getState().plate.reference).toEqual(placed);
  });

  it("moves with the art when the canvas is cropped, and back when that is undone", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const placed = store.getState().plate.reference!;
    store.setFrameEnabled(false);

    store.crop({ x: 2, y: 1, width: 20, height: 10 });
    const cropped = store.getState().plate.reference!;
    expect([cropped.x, cropped.y]).toEqual([placed.x - 2, placed.y - 1]);

    // Moved after the crop, which undo must not take back.
    store.nudgeReference(1, 0);
    store.undo();
    const undone = store.getState().plate.reference!;
    expect([undone.x, undone.y]).toEqual([placed.x + 1, placed.y]);

    store.redo();
    const redone = store.getState().plate.reference!;
    expect([redone.x, redone.y]).toEqual([placed.x - 1, placed.y - 1]);
  });

  it("keeps the old picture's opacity when a new one replaces it", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.setReferenceOpacity(0.75);
    store.setReferenceImage("data:image/png;base64,BBBB", 50, 100, 0.5);
    const ref = store.getState().plate.reference!;
    expect(ref.src).toBe("data:image/png;base64,BBBB");
    expect(ref.opacity).toBe(0.75);
  });

  it("resets to where it was loaded, at the default opacity", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const loaded = store.getState().plate.reference!;
    store.moveReference({ x: 3, y: 1, width: 10, height: 20 });
    store.setReferenceOpacity(0.7);

    store.resetReference(0.5);
    const reset = store.getState().plate.reference!;
    expect([reset.x, reset.y, reset.width, reset.height]).toEqual([
      loaded.x,
      loaded.y,
      loaded.width,
      loaded.height,
    ]);
    expect(reset.opacity).toBe(DEFAULT_REFERENCE_OPACITY);
  });

  it("says so when it is cleared", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.clearReference();
    expect(store.getState().message).toBe("Reference image cleared");
  });

  it("goes when it is removed", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.clearReference();
    expect(store.getState().plate.reference).toBeNull();
  });

  it("takes the name it is kept by without marking the document as changed", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.markSaved("a.plate", "/tmp/a.plate");
    const before = store.getState().plate.reference!;
    store.keptReference(SRC, KEPT);
    const after = store.getState().plate.reference!;
    expect(after).toEqual({ ...before, src: KEPT });
    expect(store.getState().dirty).toBe(false);
  });

  it("ignores a name for a picture that has since been replaced", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.setReferenceImage("data:image/png;base64,BBBB", 100, 100, 0.5);
    store.keptReference(SRC, KEPT);
    expect(store.getState().plate.reference!.src).toBe("data:image/png;base64,BBBB");
  });

  it("drops a picture that cannot be had, quietly", () => {
    const store = bordered();
    store.setReferenceImage(KEPT, 100, 100, 0.5);
    store.markSaved("a.plate", "/tmp/a.plate");
    store.setMessage("Opened a.plate");
    store.forgetReference(KEPT);
    expect(store.getState().plate.reference).toBeNull();
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().message).toBe("Opened a.plate");
  });

  it("keeps a picture when a different one is reported missing", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.forgetReference(KEPT);
    expect(store.getState().plate.reference!.src).toBe(SRC);
  });

  it("is shown again when its tool is picked up", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.setTool("brush");
    store.toggleReference();
    expect(store.getState().prefs.showReference).toBe(false);
    store.setTool("reference");
    expect(store.getState().prefs.showReference).toBe(true);
  });

  it("is shown when it is set, and when another replaces it, even after being hidden", () => {
    const store = bordered();
    expect(store.getState().prefs.showReference).toBe(false);
    store.setReferenceImage(SRC, 100, 100, 0.5);
    expect(store.getState().prefs.showReference).toBe(true);
    store.toggleReference();
    store.setReferenceImage("data:image/png;base64,BBBB", 100, 100, 0.5);
    expect(store.getState().prefs.showReference).toBe(true);
  });

  it("turns the switch off when it is removed or cannot be had", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.clearReference();
    expect(store.getState().prefs.showReference).toBe(false);
    store.setReferenceImage(KEPT, 100, 100, 0.5);
    store.forgetReference(KEPT);
    expect(store.getState().prefs.showReference).toBe(false);
  });

  it("leaves the switch off with no picture, whatever reaches for it", () => {
    const store = bordered();
    store.toggleReference();
    expect(store.getState().prefs.showReference).toBe(false);
    store.setTool("reference");
    expect(store.getState().prefs.showReference).toBe(false);
  });

  it("is shown with a document that brings one, and off with one that does not", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    const withPicture = store.getState().plate;
    store.toggleReference();
    store.openPlate(withPicture, "a.plate");
    expect(store.getState().prefs.showReference).toBe(true);
    store.openPlate(createPlate(10, 4), "b.plate");
    expect(store.getState().prefs.showReference).toBe(false);
  });

  it("keeps the switch through a move, a scale and a change of opacity", () => {
    const store = bordered();
    store.setReferenceImage(SRC, 100, 100, 0.5);
    store.toggleReference();
    store.nudgeReference(1, 0);
    store.setReferenceOpacity(0.6);
    store.setReferenceScale(50, 0.5);
    expect(store.getState().prefs.showReference).toBe(false);
  });
});

describe("the plate's palette", () => {
  it("changes one slot on this plate, as a step that can be undone", () => {
    const store = setup();
    const before = store.getState().plate.palette;

    store.setPaletteColor(1, "#C2452D");
    expect(store.getState().plate.palette[1]).toBe("#c2452d");
    expect(store.getState().dirty).toBe(true);
    // The theme itself is untouched: the colours are the plate's.
    expect(getTheme("ink").palette).toEqual(before);

    store.undo();
    expect(store.getState().plate.palette).toEqual(before);
    store.redo();
    expect(store.getState().plate.palette[1]).toBe("#c2452d");
  });

  it("ignores a colour that is not one, and a slot that is not one", () => {
    const store = setup();
    const before = store.getState().plate.palette;
    store.setPaletteColor(1, "red");
    store.setPaletteColor(16, "#000000");
    expect(store.getState().plate.palette).toBe(before);
    expect(store.canUndo).toBe(false);
  });

  it("hands the renderer the plate's colours, not the theme's", () => {
    const store = setup();
    store.setPaletteColor(4, "#123456");
    expect(plateTheme(store.getState().plate).palette[4]).toBe("#123456");
  });

  it("loads a theme's colours and default colours, and undoes back to the edited ones", () => {
    const store = setup();
    store.setPaletteColor(1, "#c2452d");

    store.setTheme("vga");
    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.defaultColors).toMatchObject(getTheme("vga").defaultColors);

    store.undo();
    expect(store.getState().plate.themeId).toBe("ink");
    expect(store.getState().plate.palette[1]).toBe("#c2452d");
    expect(store.getState().plate.defaultColors).toMatchObject(getTheme("ink").defaultColors);
  });

  it("does nothing for a theme it does not have", () => {
    const store = setup();
    store.setTheme("user:Nowhere");
    expect(store.getState().plate.themeId).toBe("ink");
  });

  it("renames a saved theme in place, and the plate follows it", () => {
    const store = setup();
    store.setPaletteColor(1, "#c2452d");
    saveAs(store, "Dusk");
    saveAs(store, "Dawn");
    store.setTheme(userThemeId("Dusk"));

    expect(store.renameTheme(userThemeId("Dusk"), " Ember ")).toBe(true);

    const { prefs, plate } = store.getState();
    expect(prefs.themes.map((theme) => theme.name)).toEqual(["Ember", "Dawn"]);
    expect(plate.themeId).toBe(userThemeId("Ember"));
    expect(plate.palette[1]).toBe("#c2452d");
  });

  it("refuses to rename a theme to a built-in name or another saved one", () => {
    const store = setup();
    saveAs(store, "Dusk");
    saveAs(store, "Dawn");

    expect(store.renameTheme(userThemeId("Dusk"), "vga")).toBe(false);
    expect(store.renameTheme(userThemeId("Dusk"), "Dawn")).toBe(false);
    expect(store.renameTheme(userThemeId("Dusk"), "  ")).toBe(false);
    expect(store.getState().prefs.themes.map((theme) => theme.name)).toEqual(["Dusk", "Dawn"]);
  });

  it("takes a default colour outside the palette, but not Default or Transparent", () => {
    const store = setup();
    const paper = directColor(0x27, 0x28, 0x22);

    store.setDefaultColor("bg", paper);
    store.setDefaultColor("fg", COLOR_DEFAULT);
    store.setDefaultColor("bg", COLOR_INHERIT);

    expect(store.getState().plate.defaultColors).toMatchObject({
      fg: getTheme("ink").defaultColors.fg,
      bg: paper,
    });
    expect(plateTheme(store.getState().plate).defaultColors.bg).toBe(paper);
  });

  it("saves and reloads a theme whose paper is outside the palette", () => {
    const store = setup();
    const paper = directColor(0x27, 0x28, 0x22);
    store.setDefaultColor("bg", paper);
    saveAs(store, "Dusk");

    const storage = new Map<string, string>();
    const fake = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as unknown as Storage;
    savePreferences(store.getState().prefs, fake);

    expect(loadPreferences(fake).themes[0]!.defaultColors.bg).toBe(paper);
  });

  it("undoes a change to a default colour as a colour step", () => {
    const store = setup();
    const before = store.getState().plate.defaultColors.bg;
    // A slot is taken as the colour it holds, not tied to it.
    store.setDefaultColor("bg", 4);
    expect(store.getState().plate.defaultColors.bg).toBe(
      directFromHex(store.getState().plate.palette[4]!),
    );

    store.undo();

    expect(store.getState().plate.defaultColors.bg).toBe(before);
  });
});

describe("the Theme Editor's theme operations", () => {
  const vga = getTheme("vga");
  const scheme = {
    name: "VGA",
    palette: [...vga.palette],
    foreground: "#aaaaaa",
    background: "#282a36",
  };
  /** VGA's colours with Blue changed, as the window holds them. */
  const changed = {
    palette: vga.palette.map((hex, i) => (i === 4 ? "#3366ff" : hex)),
    defaultColors: vga.defaultColors,
  };

  it("uses a theme in colours of the window's, as one undo step", () => {
    const store = setup();
    const before = store.getState().plate;

    store.applyTheme("vga", changed);

    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette[4]).toBe("#3366ff");
    store.undo();
    expect(store.getState().plate.palette).toEqual(before.palette);
    expect(store.getState().plate.themeId).toBe(before.themeId);
  });

  it("uses a theme in its saved colours when given none", () => {
    const store = setup();
    store.applyTheme("vga");
    expect(store.getState().plate.palette).toEqual(vga.palette);
  });

  it("adds an imported theme without changing the document", () => {
    const store = setup();
    const before = store.getState().plate;

    const id = store.addTheme(scheme, "Retro");

    expect(id).toBe(userThemeId("Retro"));
    expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Retro"]);
    expect(store.getState().plate).toBe(before);
    expect(store.getState().message).toBe("Imported theme Retro");
  });

  it("numbers an imported theme whose name is taken", () => {
    const store = setup();
    store.addTheme(scheme, "Retro");
    store.addTheme(scheme, "retro");
    store.addTheme(scheme, "VGA");

    expect(store.getState().prefs.themes.map((t) => t.name)).toEqual(["Retro", "retro 2", "VGA 2"]);
  });

  it("saves a copy without moving the document, unless asked to", () => {
    const store = setup();
    const before = store.getState().plate;

    store.saveThemeAs("VGA copy", changed, false);
    expect(store.getState().plate).toBe(before);

    const id = store.saveThemeAs("VGA copy", changed, true);
    expect(id).toBe(userThemeId("VGA copy 2"));
    expect(store.getState().plate.themeId).toBe(id);
    expect(store.getState().prefs.themes[1]!.palette[4]).toBe("#3366ff");
    expect(store.getState().message).toBe("Saved theme VGA copy 2");
  });

  it("saves colours over a saved theme, but not a built-in one", () => {
    const store = setup();
    const id = store.addTheme(scheme, "Retro");

    expect(store.saveThemeColors(id, changed)).toBe(true);
    expect(store.getState().prefs.themes[0]!.palette[4]).toBe("#3366ff");
    expect(store.saveThemeColors("vga", changed)).toBe(false);
    expect(getTheme("vga").palette[4]).not.toBe("#3366ff");
  });

  it("says why a name is taken, without counting the theme's own", () => {
    const store = setup();
    const id = store.addTheme(scheme, "Retro");

    expect(store.themeNameProblem("VGA")).toBe(
      "A theme named VGA already exists. Choose another name.",
    );
    expect(store.themeNameProblem(" retro ")).toBe(
      "A theme named retro already exists. Choose another name.",
    );
    expect(store.themeNameProblem("RETRO", id)).toBeNull();
    expect(store.themeNameProblem("Night")).toBeNull();
    expect(store.themeNameProblem("  ")).toBeNull();
  });

  it("says when a theme is deleted", () => {
    const store = setup();
    const id = store.addTheme(scheme, "Retro");
    store.deleteTheme(id);
    expect(store.getState().message).toBe("Deleted theme Retro");
  });
});

describe("saved themes", () => {
  it("saves the plate's palette under a name and points the plate at it", () => {
    const store = setup();
    store.setPaletteColor(1, "#c2452d");

    saveAs(store, "  Dusk ");

    const { plate, prefs } = store.getState();
    expect(prefs.themes).toHaveLength(1);
    expect(prefs.themes[0]).toMatchObject({ id: userThemeId("Dusk"), name: "Dusk" });
    expect(prefs.themes[0]!.palette[1]).toBe("#c2452d");
    expect(plate.themeId).toBe(userThemeId("Dusk"));
    expect(themeStatus(plate.themeId, plate.palette, plate.defaultColors, prefs.themes)).toBe(
      "clean",
    );
  });

  it("numbers a new theme under a saved one's name, and saves changes over it", () => {
    const store = setup();
    saveAs(store, "Dusk");
    store.setPaletteColor(2, "#010203");

    expect(store.getState().prefs.themes[0]!.palette[2]).not.toBe("#010203");
    expect(store.saveThemeColors(userThemeId("Dusk"), store.getState().plate)).toBe(true);
    const { themes } = store.getState().prefs;
    expect(themes).toHaveLength(1);
    expect(themes[0]!.palette[2]).toBe("#010203");
  });

  it("saves no changes over a built-in theme", () => {
    const store = setup();
    store.setPaletteColor(2, "#010203");

    expect(store.saveThemeColors("ink", store.getState().plate)).toBe(false);
    expect(store.getState().prefs.themes).toEqual([]);
  });

  it("resets a modified theme as an undo step", () => {
    const store = setup();
    const original = [...store.getState().plate.palette];
    store.setPaletteColor(2, "#010203");

    store.resetTheme();

    expect(store.getState().plate.palette).toEqual(original);
    expect(store.undoLabel).toBe("Reset theme");
    store.undo();
    expect(store.getState().plate.palette[2]).toBe("#010203");
  });

  it("numbers a copy named for a built-in theme", () => {
    const store = setup();
    saveAs(store, "vga");
    expect(store.getState().prefs.themes.map((theme) => theme.name)).toEqual(["vga 2"]);
  });

  it("can be chosen like any other theme", () => {
    const store = setup();
    store.setPaletteColor(1, "#c2452d");
    saveAs(store, "Dusk");
    store.setTheme("vga");

    store.setTheme(userThemeId("Dusk"));

    expect(store.getState().plate.palette[1]).toBe("#c2452d");
  });

  it("deletes a saved theme, and puts the plate that names it on the default", () => {
    const store = setup();
    store.setPaletteColor(1, "#c2452d");
    saveAs(store, "Dusk");

    store.deleteTheme(userThemeId("Dusk"));

    const { plate, prefs } = store.getState();
    expect(prefs.themes).toEqual([]);
    expect(plate.themeId).toBe(DEFAULT_THEME_ID);
    expect(plate.palette).toEqual(getTheme(DEFAULT_THEME_ID).palette);
    expect(themeStatus(plate.themeId, plate.palette, plate.defaultColors, prefs.themes)).toBe(
      "clean",
    );
  });

  it("leaves the plate alone when another theme is deleted", () => {
    const store = setup();
    saveAs(store, "Dusk");
    store.setTheme("vga");

    store.deleteTheme(userThemeId("Dusk"));

    expect(store.getState().plate.themeId).toBe("vga");
  });

  it("never deletes a built-in theme", () => {
    const store = setup();
    store.deleteTheme("vga");
    store.setTheme("vga");
    expect(store.getState().plate.themeId).toBe("vga");
  });
});

describe("hotkey sets", () => {
  function fakeStorage(stored?: unknown): Storage {
    const storage = new Map<string, string>();
    if (stored !== undefined) storage.set("ascii-plates.preferences.v1", JSON.stringify(stored));
    return {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as unknown as Storage;
  }

  it("keeps a built-in set's edits, and forgets them once it is put back", () => {
    const store = setup();
    const id = HOTKEY_SETS[0]!.id;

    store.bindHotkey(0, "§");
    expect(store.getState().prefs.hotkeyEdits[id]?.[0]).toBe("§");

    // Choosing it again changes nothing; resetting is its own command.
    store.setActiveHotkeySet(id);
    expect(store.getState().prefs.hotkeyEdits[id]?.[0]).toBe("§");

    store.resetHotkeySet(id);
    expect(store.getState().prefs.hotkeyEdits).toEqual({});
    expect(store.activeHotkeySet()).toBe(HOTKEY_SETS[0]);
  });

  it("keeps a set's edits while another set is in use", () => {
    const store = setup();
    store.bindHotkey(0, "§");
    store.setActiveHotkeySet(HOTKEY_SETS[1]!.id);
    store.setActiveHotkeySet(HOTKEY_SETS[0]!.id);

    expect(store.activeHotkeySet().bindings[0]).toBe("§");
  });

  it("stores nothing for a key bound back to how it ships", () => {
    const store = setup();
    store.bindHotkey(0, "§");
    store.bindHotkey(0, HOTKEY_SETS[0]!.bindings[0]!);

    expect(store.getState().prefs.hotkeyEdits).toEqual({});
  });

  it("round-trips saved sets, edits and the active set", () => {
    const store = setup();
    store.bindHotkey(2, "§");
    store.addHotkeySet();
    store.bindHotkey(0, "q");
    const fake = fakeStorage();
    savePreferences(store.getState().prefs, fake);

    const prefs = loadPreferences(fake);

    expect(prefs.hotkeySets.map((set) => [set.name, set.bindings[0]])).toEqual([["Untitled", "q"]]);
    expect(prefs.activeHotkeySetId).toBe(prefs.hotkeySets[0]!.id);
    expect(prefs.hotkeyEdits[HOTKEY_SETS[0]!.id]?.[2]).toBe("§");
  });

  it("turns starter sets stored as saved ones into the built-in sets", () => {
    const blocks = HOTKEY_SETS[1]!;
    const prefs = loadPreferences(
      fakeStorage({
        hotkeySets: [
          { id: "set-1", name: HOTKEY_SETS[0]!.name, bindings: HOTKEY_SETS[0]!.bindings },
          { id: "set-2", name: blocks.name, bindings: ["x", ...blocks.bindings.slice(1)] },
          { id: "set-3", name: "Mine", bindings: ["m"] },
        ],
        activeHotkeySetId: "set-2",
      }),
    );

    // An untouched starter set is simply the built-in one; a changed one
    // is that set's edits.
    expect(prefs.hotkeySets.map((set) => set.name)).toEqual(["Mine"]);
    expect(prefs.hotkeyEdits).toEqual({ [blocks.id]: ["x", ...blocks.bindings.slice(1)] });
    expect(prefs.activeHotkeySetId).toBe(blocks.id);
  });
});

describe("the text cursor", () => {
  function storageHolding(stored: unknown): Storage {
    const storage = new Map([["ascii-plates.preferences.v1", JSON.stringify(stored)]]);
    return {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } as unknown as Storage;
  }

  it("starts as a blinking underline", () => {
    expect(setup().getState().prefs.cursorStyle).toBe("blinking-underline");
  });

  it("keeps the chosen style across a restart", () => {
    const store = setup();
    store.setCursorStyle("block");
    const storage = storageHolding({});
    savePreferences(store.getState().prefs, storage);

    expect(loadPreferences(storage).cursorStyle).toBe("block");
  });

  it("falls back to the blinking underline for a style it does not know", () => {
    expect(loadPreferences(storageHolding({ cursorStyle: "beam" })).cursorStyle).toBe(
      "blinking-underline",
    );
  });

  it("asks to be shown when the keyboard moves it or typing carries it on", () => {
    const store = setup();
    store.moveCursor(1, 0);
    expect(store.getState().viewRequest).toMatchObject({
      kind: "reveal",
      rect: { x: 1, y: 0, width: 1, height: 1 },
    });
    store.typeText("ab");
    expect(store.getState().viewRequest).toMatchObject({ kind: "reveal", rect: { x: 3 } });
  });

  it("does not ask when it is placed by a click, on a cell already in view", () => {
    const store = setup();
    const before = store.getState().viewRequest;
    store.setCursor(5, 2);
    expect(store.getState().viewRequest).toBe(before);
  });
});

describe("brush colours", () => {
  it("swaps the two colours", () => {
    const store = setup();
    store.setBrushColor("fg", 3);
    store.setBrushColor("bg", 208);

    store.swapBrushColors();

    expect(store.getState().brush).toMatchObject({ fg: 208, bg: 3 });
  });

  it("will not swap a transparent background, which could not come back", () => {
    const store = setup();
    store.setBrushColor("fg", 3);
    store.setBrushColor("bg", COLOR_INHERIT);

    store.swapBrushColors();

    expect(store.getState().brush).toMatchObject({ fg: 3, bg: COLOR_INHERIT });
  });

  it("resets to Default on Transparent", () => {
    const store = setup();
    store.setBrushColor("fg", 3);
    store.setBrushColor("bg", 4);

    store.resetBrushColors();

    expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
  });
});

describe("unsaved changes", () => {
  function saved(): EditorStore {
    const store = setup();
    store.markSaved("a.plate", "/tmp/a.plate");
    return store;
  }

  it("go when everything since the save is undone, and come back on redo", () => {
    const store = saved();
    store.typeText("ab");
    store.typeText("c");
    expect(store.getState().dirty).toBe(true);

    store.undo();
    expect(store.getState().dirty).toBe(true);
    store.undo();
    expect(store.getState().dirty).toBe(false);
    store.redo();
    expect(store.getState().dirty).toBe(true);
  });

  it("count a step undone past the save as a change", () => {
    const store = setup();
    store.typeText("a");
    store.markSaved("a.plate", "/tmp/a.plate");
    store.undo();
    expect(store.getState().dirty).toBe(true);
    store.redo();
    expect(store.getState().dirty).toBe(false);
  });

  it("stay once the saved step is replaced by a new branch", () => {
    const store = saved();
    store.typeText("a");
    store.markSaved("a.plate", "/tmp/a.plate");
    store.undo();
    store.typeText("b");
    store.undo();
    expect(store.getState().dirty).toBe(true);
  });

  it("stay after a change that is not an undo step", () => {
    const store = saved();
    store.typeText("a");
    store.setFont({ size: store.getState().plate.font.size + 2 });
    store.undo();
    expect(store.getState().dirty).toBe(true);
  });

  it("are not made by a stroke that is cancelled", () => {
    const store = saved();
    const tx = store.beginStroke();
    store.strokeWrote();
    expect(tx).toBeDefined();
    store.cancelStroke();
    expect(store.getState().dirty).toBe(false);
  });

  it("stay for an edit made while a save was under way", () => {
    const store = setup();
    const point = store.savePoint();
    store.typeText("a");
    store.markSaved("a.plate", "/tmp/a.plate", point);
    expect(store.getState().dirty).toBe(true);
    store.undo();
    expect(store.getState().dirty).toBe(false);
  });

  it("stay in a document brought back from a recovery copy", () => {
    const store = setup();
    store.restorePlate(store.getState().plate, "a.plate", "/tmp/a.plate", "Recovered");
    store.typeText("a");
    store.undo();
    expect(store.getState().dirty).toBe(true);
  });
});

describe("swatches", () => {
  it("keeps colours picked from outside the palette, in the order they came", () => {
    const store = setup();
    store.set({ dirty: false });
    store.addSwatch(208);
    store.addSwatch(directColor(1, 2, 3));
    // A slot is one click away in the palette already.
    store.addSwatch(4);
    store.addSwatch(COLOR_DEFAULT);

    expect(store.getState().plate.swatches).toEqual([208, directColor(1, 2, 3)]);
    expect(store.getState().dirty).toBe(false);
    expect(store.canUndo).toBe(false);
  });

  it("leaves a colour already kept where it is", () => {
    const store = setup();
    store.addSwatch(208);
    store.addSwatch(209);
    store.addSwatch(208);
    expect(store.getState().plate.swatches).toEqual([208, 209]);
  });

  it("stops at the limit rather than pushing one out, and says so", () => {
    const store = setup();
    for (let i = 0; i < MAX_SWATCHES + 2; i++) store.addSwatch(100 + i);

    const { swatches } = store.getState().plate;
    expect(swatches).toHaveLength(MAX_SWATCHES);
    expect(swatches[0]).toBe(100);
    expect(store.getState().message).toMatch(/Swatches are full/);
  });

  it("edits a swatch as a step to undo, leaving the others where they are", () => {
    const store = setup();
    store.addSwatch(208);
    store.addSwatch(209);
    store.addSwatch(210);

    store.editSwatch(1, directColor(1, 2, 3));
    expect(store.getState().plate.swatches).toEqual([208, directColor(1, 2, 3), 210]);
    expect(store.getState().dirty).toBe(true);

    store.undo();
    expect(store.getState().plate.swatches).toEqual([208, 209, 210]);
    store.redo();
    expect(store.getState().plate.swatches).toEqual([208, directColor(1, 2, 3), 210]);
  });

  it("refuses to edit a swatch into one that is already kept", () => {
    const store = setup();
    store.addSwatch(208);
    store.addSwatch(209);

    store.editSwatch(0, 209);

    expect(store.getState().plate.swatches).toEqual([208, 209]);
    expect(store.canUndo).toBe(false);
  });

  it("deletes a swatch as a step, and undo puts it back in its place", () => {
    const store = setup();
    store.addSwatch(208);
    store.addSwatch(209);
    store.addSwatch(210);

    store.deleteSwatch(1);
    expect(store.getState().plate.swatches).toEqual([208, 210]);

    store.undo();
    expect(store.getState().plate.swatches).toEqual([208, 209, 210]);
  });

  it("keeps a swatch that joined after a delete when the delete is undone", () => {
    const store = setup();
    store.addSwatch(208);
    store.addSwatch(209);
    store.deleteSwatch(0);
    store.addSwatch(220);

    store.undo();

    expect(store.getState().plate.swatches).toEqual([208, 209, 220]);
  });

  it("leaves the swatches alone when a stroke is undone", () => {
    const store = setup();
    store.setCursor(0, 0);
    store.typeText("a");
    store.addSwatch(208);

    store.undo();

    expect(store.getState().plate.swatches).toEqual([208]);
  });
});

describe("choosing a character from the picker", () => {
  const charAt = (store: EditorStore, x: number) =>
    getCell(activeLayer(store.getState().plate).grid, x, 0).char;

  it("hands a tool that would not draw it over to the brush", () => {
    const store = setup();
    store.setTool("erase");
    store.chooseBrushChar("#");
    expect(store.getState().tool).toBe("brush");
    expect(store.getState().brush.char).toBe("#");
  });

  it("types it at the cursor in the Text tool, and stays there", () => {
    const store = setup();
    store.setTool("type");
    store.setCursor(2, 0);
    store.chooseBrushChar("#");
    expect(store.getState().tool).toBe("type");
    expect(charAt(store, 2)).toBe("#");
    expect(store.getState().cursor).toMatchObject({ x: 3, y: 0 });
  });
});

describe("pasting text", () => {
  it("reads text with escapes as ANSI, colours and styles included", () => {
    const store = setup();
    store.setCursor(0, 0);
    store.pasteText("\u001b[1;38;2;30;40;50;48;5;208mA\u001b[0m");

    store.commitFloating();
    expect(getCell(activeLayer(store.getState().plate).grid, 0, 0)).toEqual({
      char: "A",
      fg: directColor(30, 40, 50),
      bg: 208,
      attrs: ATTR_BOLD,
    });
  });
});

describe("ambiguous width", () => {
  function layerRow(store: EditorStore): string {
    const grid = activeLayer(store.getState().plate).grid;
    return Array.from({ length: grid.width }, (_, x) => getCell(grid, x, 0).char || ".").join("");
  }

  it("follows the plate on screen", () => {
    const store = setup();
    setAmbiguousWidth(2);
    store.newDocument();
    expect(getAmbiguousWidth()).toBe(1);

    store.setAmbiguousWidth(2);
    expect(getAmbiguousWidth()).toBe(2);
    store.undo();
    expect(getAmbiguousWidth()).toBe(1);
  });

  it("lays the art out again, and undoes as one step", () => {
    const store = setup(4, 1);
    store.setCursor(0, 0);
    store.typeText("─x");

    store.setAmbiguousWidth(2);
    expect(store.getState().plate.font.ambiguousWidth).toBe(2);
    expect(layerRow(store)).toBe("─\u0000..");

    store.undo();
    expect(store.getState().plate.font.ambiguousWidth).toBe(1);
    expect(layerRow(store)).toBe("─x..");
  });

  it("is left alone by the rest of the font", () => {
    const store = setup();
    store.setAmbiguousWidth(2);
    store.setFont({ size: 20, ambiguousWidth: 1 });
    expect(store.getState().plate.font.ambiguousWidth).toBe(2);
  });

  it("lays the clipboard out again with the art", () => {
    const store = setup(4, 1);
    store.setAmbiguousWidth(2);
    store.setCursor(0, 0);
    store.typeText("─x");
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 1 }, 4, 1));
    store.copy();
    expect(store.getState().clipboard!.chars).toEqual(["─", WIDE_CONT, "x"]);

    store.setAmbiguousWidth(1);
    expect(store.getState().clipboard!.chars).toEqual(["─", EMPTY, "x"]);
    store.undo();
    expect(store.getState().clipboard!.chars).toEqual(["─", WIDE_CONT, "x"]);
  });

  it("pastes what was copied at the other width as the art would have moved", () => {
    const store = setup(4, 1);
    store.setCursor(0, 0);
    store.typeText("─x─");
    store.setSelection(rectSelection({ x: 0, y: 0, width: 3, height: 1 }, 4, 1));
    store.copy();

    store.setAmbiguousWidth(2);
    expect(layerRow(store)).toBe("─\u0000─\u0000");
    store.paste({ x: 0, y: 0 });
    store.commitFloating();
    expect(layerRow(store)).toBe("─\u0000─\u0000");
  });

  it("goes back to the preference with the rest of the font on Reset", () => {
    const store = setup();
    store.setAmbiguousWidth(2);
    store.resetFont();
    expect(store.getState().plate.font.ambiguousWidth).toBe(1);
  });
});

describe("cell parts", () => {
  it("keeps each tool's parts apart", () => {
    const store = setup();
    store.setApply({ char: false });
    expect(store.getState().eraseApply).toEqual({ char: true, fg: true, bg: true, attr: true });
    expect(store.getState().pickApply).toEqual({ char: true, fg: true, bg: true, attr: true });

    store.setEraseApply({ fg: false });
    store.setPickApply({ attr: false });
    expect(store.getState().apply).toEqual({ char: false, fg: true, bg: true, attr: true });
    expect(store.getState().eraseApply).toEqual({ char: true, fg: false, bg: true, attr: true });
    expect(store.getState().pickApply).toEqual({ char: true, fg: true, bg: true, attr: false });
  });

  it("turns the last part off too, and then a stroke changes nothing", () => {
    const store = setup();
    store.setEraseApply({ char: false, fg: false, bg: false });
    store.setEraseApply({ attr: false });
    expect(store.getState().eraseApply).toEqual({ char: false, fg: false, bg: false, attr: false });

    store.setApply({ char: false, fg: false, bg: false, attr: false });
    const existing = { char: "q", fg: 1, bg: 2, attrs: ATTR_ITALIC };
    expect(store.brushCell(existing)).toEqual(existing);
  });
});

describe("clear canvas", () => {
  it("empties the plate as one step, keeping the reference image", () => {
    const store = setup(8, 4);
    store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
    store.setCursor(2, 1);
    store.typeText("ab");
    store.addLayer();
    store.selectAll();
    store.clearCanvas();
    const { plate, selection, cursor, message } = store.getState();
    expect(plate.layers).toHaveLength(1);
    expect(getCell(plate.layers[0]!.grid, 2, 1).char).toBe(EMPTY);
    expect(plate.reference).not.toBeNull();
    expect(selection).toBeNull();
    expect(cursor).toEqual({ x: 0, y: 0 });
    expect(message).toBe("Cleared the canvas");
    expect(store.undoLabel).toBe("Clear canvas");

    store.undo();
    const back = store.getState().plate;
    expect(back.layers).toHaveLength(2);
    expect(getCell(back.layers[0]!.grid, 2, 1).char).toBe("a");
  });

  it("says so when there is nothing to clear", () => {
    const store = setup();
    store.clearCanvas();
    expect(store.getState().message).toBe("The canvas is already clear");
    expect(store.canUndo).toBe(false);
  });
});

describe("replace and remove colors", () => {
  it("says how many cells each command changed, and names the step", () => {
    const store = setup(8, 4);
    store.setCursor(2, 1);
    store.typeText("ab");

    store.replaceDefaultColors({ fg: 1, bg: 4 });
    expect(store.getState().message).toBe("Replaced colors in 2 cells");
    expect(store.undoLabel).toBe("Replace default colors");

    store.removeColors();
    expect(store.getState().message).toBe("Removed colors from 2 cells");
    expect(store.undoLabel).toBe("Remove colors");
    expect(getCell(store.getState().plate.layers[0]!.grid, 2, 1).fg).toBe(COLOR_DEFAULT);
  });

  it("keeps a replacement color from outside the palette as a swatch", () => {
    const store = setup(8, 4);
    store.setCursor(2, 1);
    store.typeText("ab");
    const ink = directFromHex("#282a36")!;
    const paper = directFromHex("#f8f8f2")!;
    store.replaceDefaultColors({ fg: ink, bg: paper });
    expect(getCell(store.getState().plate.layers[0]!.grid, 2, 1).fg).toBe(ink);
    // Typed text has a transparent background, so the paper replaced nothing.
    expect(store.getState().plate.swatches).toEqual([ink]);
  });

  it("says so when there is nothing to change, and adds no step", () => {
    const store = setup(8, 4);
    store.replaceDefaultColors({ fg: 1, bg: 4 });
    expect(store.getState().message).toBe("No cells use the default colors");
    store.removeColors();
    expect(store.getState().message).toBe("No cells have colors");
    store.removeAttributes();
    expect(store.getState().message).toBe("No cells have attributes");
    expect(store.canUndo).toBe(false);
  });
});

describe("crop to content", () => {
  it("crops to the art as one step", () => {
    const store = setup(12, 6);
    store.setFrameEnabled(false);
    store.setCursor(3, 2);
    store.typeText("ab");
    store.setCursor(4, 4);
    store.typeText("c");
    store.cropToContent();
    const { plate } = store.getState();
    expect(plate).toMatchObject({ width: 2, height: 3 });
    expect(getCell(plate.layers[0]!.grid, 0, 0).char).toBe("a");
    expect(getCell(plate.layers[0]!.grid, 1, 2).char).toBe("c");

    store.undo();
    expect(store.getState().plate).toMatchObject({ width: 12, height: 6 });
  });

  it("lays the frame round the art, growing the canvas for art on the frame", () => {
    const store = setup(20, 10);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setMargin("x", 2);
    store.setMargin("y", 1);
    // One cell on the margin, one well inside.
    store.setCursor(1, 0);
    store.typeText("a");
    store.setCursor(10, 5);
    store.typeText("b");
    store.cropToContent();
    const { plate } = store.getState();
    // The art is 10 by 6; the frame takes 3 a side across and 2 down.
    expect(plate).toMatchObject({ width: 16, height: 10 });
    expect(getCell(plate.layers[0]!.grid, 3, 2).char).toBe("a");
    expect(getCell(plate.layers[0]!.grid, 12, 7).char).toBe("b");
  });

  it("leaves out art the frame masks", () => {
    const store = setup(20, 10);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setMargin("x", 2);
    store.setMargin("y", 1);
    store.setFrameMasked(true);
    store.setCursor(1, 0);
    store.typeText("a");
    store.setCursor(10, 5);
    store.typeText("b");
    store.cropToContent();
    const { plate } = store.getState();
    expect(plate).toMatchObject({ width: 7, height: 5 });
    expect(getCell(plate.layers[0]!.grid, 3, 2).char).toBe("b");
  });

  it("says so when there is nothing drawn", () => {
    const store = setup();
    store.cropToContent();
    expect(store.getState().message).toBe("No content to crop to");
    expect(store.canUndo).toBe(false);
  });

  it("says so when the canvas is already cropped to the art", () => {
    const store = setup(2, 1);
    store.setFrameEnabled(false);
    store.typeText("ab");
    const steps = store.undoLabel;
    store.cropToContent();
    expect(store.getState().message).toBe("The canvas is already cropped to the art");
    expect(store.undoLabel).toBe(steps);
  });
});

describe("fitting the crop area to the content", () => {
  it("fits the area round the art without cropping", () => {
    const store = setup(12, 6);
    store.setFrameEnabled(false);
    store.setCursor(3, 2);
    store.typeText("ab");
    store.setCursor(4, 4);
    store.typeText("c");
    store.setTool("crop");
    const steps = store.undoLabel;
    store.fitCropToContent();
    expect(store.getState().crop).toEqual({ x: 3, y: 2, width: 2, height: 3 });
    expect(store.getState().plate).toMatchObject({ width: 12, height: 6 });
    expect(store.undoLabel).toBe(steps);
  });

  it("lays the frame round the art, as Crop to Content does", () => {
    const store = setup(20, 10);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setMargin("x", 2);
    store.setMargin("y", 1);
    store.setCursor(1, 0);
    store.typeText("a");
    store.setCursor(10, 5);
    store.typeText("b");
    store.setTool("crop");
    store.fitCropToContent();
    // The art is 10 by 6; the frame takes 3 a side across and 2 down.
    expect(store.getState().crop).toEqual({ x: -2, y: -2, width: 16, height: 10 });
  });

  it("says so when there is nothing drawn", () => {
    const store = setup();
    store.setTool("crop");
    const before = store.getState().crop;
    store.fitCropToContent();
    expect(store.getState().message).toBe("No content to crop to");
    expect(store.getState().crop).toEqual(before);
  });

  it("says so when the area already fits", () => {
    const store = setup(2, 1);
    store.setFrameEnabled(false);
    store.typeText("ab");
    store.setTool("crop");
    store.fitCropToContent();
    expect(store.getState().message).toBe("The crop area already fits the art");
  });
});

describe("the crop size", () => {
  it("resizes the frame from its top-left corner", () => {
    const store = setup(8, 4);
    store.setTool("crop");
    store.set({ crop: { x: 2, y: 1, width: 3, height: 2 } });
    store.setCropSize(10, 6);
    expect(store.getState().crop).toEqual({ x: 2, y: 1, width: 10, height: 6 });
  });

  it("keeps the size inside what a canvas can be", () => {
    const store = setup(8, 4);
    store.setTool("crop");
    store.setCropSize(0, 0);
    const crop = store.getState().crop!;
    expect(crop.width).toBeGreaterThanOrEqual(1);
    expect(crop.height).toBeGreaterThanOrEqual(1);
  });

  it("does nothing without a crop frame", () => {
    const store = setup();
    store.setCropSize(3, 3);
    expect(store.getState().crop).toBeNull();
  });
});

describe("windows sharing preferences", () => {
  /** One storage, as every window of the app shares, and a store per window on it. */
  function twoWindows() {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => {
        saved.set(key, value);
      },
    } as Storage;
    return { saved, storage, a: new EditorStore({ storage }), b: new EditorStore({ storage }) };
  }

  it("keeps a theme saved in one window when another changes a view switch", () => {
    // The bug: each window wrote its whole copy of the preferences, so the
    // second window's stale list of themes replaced the first's new one.
    const { storage, a, b } = twoWindows();
    saveAs(a, "Seaside");

    b.toggleGrid();

    expect(new EditorStore({ storage }).getState().prefs.themes.map((t) => t.name)).toEqual([
      "Seaside",
    ]);
  });

  it("takes in the library another window saved, and keeps its own view switches", () => {
    const { a, b } = twoWindows();
    b.toggleGrid();
    saveAs(a, "Seaside");
    a.setCursorStyle("block");

    b.reloadLibrary();

    const { prefs } = b.getState();
    expect(prefs.themes.map((t) => t.name)).toEqual(["Seaside"]);
    expect(prefs.cursorStyle).toBe("block");
    expect(prefs.showGrid).toBe(true);
    expect(a.getState().prefs.showGrid).toBe(false);
  });

  it("keeps each window's own hotkey set in use", () => {
    const { a, b } = twoWindows();
    a.addHotkeySet("Mine");
    b.reloadLibrary();
    const mine = b.getState().prefs.hotkeySets[0]!;

    b.setActiveHotkeySet(HOTKEY_SETS[1]!.id);
    a.reloadLibrary();

    // The set is the same set in both windows, under the same id.
    expect(a.getState().prefs.activeHotkeySetId).toBe(mine.id);
    expect(b.getState().prefs.activeHotkeySetId).toBe(HOTKEY_SETS[1]!.id);
  });

  it("falls back to the default set when another window deletes the one in use", () => {
    const { a, b } = twoWindows();
    a.addHotkeySet("Mine");
    b.reloadLibrary();
    b.setActiveHotkeySet(b.getState().prefs.hotkeySets[0]!.id);

    a.deleteHotkeySet(a.getState().prefs.hotkeySets[0]!.id);
    b.reloadLibrary();

    expect(b.getState().prefs.hotkeySets).toEqual([]);
    expect(b.activeHotkeySet()).toBe(HOTKEY_SETS[0]);
  });

  it("starts a new window from the view switches last used", () => {
    const { storage, a } = twoWindows();
    a.toggleGrid();

    expect(new EditorStore({ storage }).getState().prefs.showGrid).toBe(true);
  });

  it("reads preferences saved before they were split", () => {
    const saved = new Map([
      ["ascii-plates.preferences.v1", JSON.stringify({ showGrid: true, cursorStyle: "block" })],
    ]);
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    } as unknown as Storage;

    const { prefs } = new EditorStore({ storage }).getState();

    expect(prefs.showGrid).toBe(true);
    expect(prefs.cursorStyle).toBe("block");
  });
});

describe("pasteText", () => {
  it("cuts text bigger than any canvas, and says so", () => {
    const store = new EditorStore({ storage: null });
    store.pasteText("z".repeat(1500));
    expect(store.getState().clipboard!.width).toBe(1000);
    expect(store.getState().message).toBe("Pasted. Cut to 1000 × 1 from 1500 × 1.");
  });
});

describe("reselect", () => {
  function selected(): {
    store: EditorStore;
    bounds: { x: number; y: number; width: number; height: number };
  } {
    const store = setup();
    store.setTool("select");
    const bounds = { x: 1, y: 1, width: 3, height: 2 };
    store.setSelection(rectSelection(bounds, 8, 4));
    return { store, bounds };
  }

  it("brings back a selection that was deselected", () => {
    const { store, bounds } = selected();
    store.clearSelection();
    expect(store.getState().selection).toBeNull();
    store.reselect();
    expect(store.getState().selection!.bounds).toEqual(bounds);
  });

  it.each(["select", "lasso"] as const)("goes back to the Text tool from %s", (tool) => {
    const { store } = selected();
    store.setTool(tool);
    const { cursor } = store.getState();
    store.clearSelection();
    expect(store.getState().selection).toBeNull();
    expect(store.getState().tool).toBe("type");
    expect(store.getState().cursor).toEqual(cursor);
  });

  it("keeps the tool when nothing was selected, and keeps Pan", () => {
    const { store } = selected();
    store.setSelection(null);
    store.clearSelection();
    expect(store.getState().tool).toBe("select");

    store.selectAll();
    store.setTool("pan");
    store.clearSelection();
    expect(store.getState().selection).toBeNull();
    expect(store.getState().tool).toBe("pan");
  });

  it("brings back one a tool dropped, picking Select up again", () => {
    const { store, bounds } = selected();
    store.setTool("brush");
    expect(store.getState().selection).toBeNull();
    store.reselect();
    expect(store.getState().tool).toBe("select");
    expect(store.getState().selection!.bounds).toEqual(bounds);
  });

  it("does not keep the outline of a paste thrown away", () => {
    const { store, bounds } = selected();
    store.clearSelection();
    store.pasteText("zz");
    store.cancelFloating();
    store.reselect();
    expect(store.getState().selection!.bounds).toEqual(bounds);
  });

  it("keeps a selection that was moved, once it is deselected", () => {
    const { store } = selected();
    store.liftSelection(store.getState().selection!);
    store.nudgeFloating(1, 0);
    store.commitFloating();
    const moved = store.getState().selection!.bounds;
    store.clearSelection();
    store.reselect();
    expect(store.getState().selection!.bounds).toEqual(moved);
  });

  it("forgets the selection when another document is opened", () => {
    const { store } = selected();
    store.clearSelection();
    store.newDocument(8, 4);
    expect(store.getState().lastSelection).toBeNull();
  });
});

describe("the view", () => {
  // A 200 by 100 view of cells 10 by 20 at 100%: 20 columns, 5 rows.
  function viewed(): EditorStore {
    const store = setup(100, 50);
    store.setViewMetrics(200, 100, 10, 20);
    store.setViewport({ zoom: 1, offsetX: 0, offsetY: 0 });
    return store;
  }

  it("zooms about the middle of the view", () => {
    const store = viewed();
    store.zoomBy(2);
    // The point at (100, 50) stays put: 100 - 100 * 2 = -100.
    expect(store.getState().viewport).toEqual({ zoom: 2, offsetX: -100, offsetY: -50 });
    store.setZoom(1);
    expect(store.getState().viewport).toEqual({ zoom: 1, offsetX: 0, offsetY: 0 });
  });

  it("pastes at the cursor while the cursor is in view", () => {
    const store = viewed();
    store.setCursor(3, 2);
    store.pasteText("ab");
    expect(store.getState().floating!.at).toEqual({ x: 3, y: 2 });
  });

  it("pastes in the middle of the view when the cursor is out of it", () => {
    const store = viewed();
    store.setCursor(3, 2);
    // Scrolled so columns 40 to 59 and rows 20 to 24 show.
    store.setViewport({ zoom: 1, offsetX: -400, offsetY: -400 });
    store.pasteText("abcd");
    // Four columns centred on column 50, one row on row 22.5.
    expect(store.getState().floating!.at).toEqual({ x: 48, y: 22 });
  });
});

describe("groups of steps", () => {
  it("takes steps of different kinds back as one", () => {
    const store = setup();
    store.group("Both", () => {
      store.addLayer();
      store.setPaletteColor(1, "#102030");
    });

    expect(store.undoLabel).toBe("Both");
    store.undo();
    expect(store.getState().plate.layers).toHaveLength(1);
    expect(store.getState().plate.palette[1]).not.toBe("#102030");
    store.redo();
    expect(store.getState().plate.layers).toHaveLength(2);
    expect(store.getState().plate.palette[1]).toBe("#102030");
  });

  it("closes the group around what was done before a throw", () => {
    const store = setup();
    expect(() =>
      store.group("Half", () => {
        store.addLayer();
        throw new Error("stop");
      }),
    ).toThrow("stop");
    expect(store.undoLabel).toBe("Half");
    expect(store.getState().history.limit).toBeGreaterThan(0);
    expect(Number.isFinite(store.getState().history.limit)).toBe(true);
  });

  it("abandons a group, leaving nothing to undo or redo", () => {
    const store = setup();
    const group = store.beginGroup();
    store.addLayer();
    store.setPaletteColor(1, "#102030");
    store.abandonGroup(group);

    expect(store.getState().plate.layers).toHaveLength(1);
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);
    expect(store.getState().message).toBe("");
  });

  it("composites the cells an undone group put back", () => {
    const store = setup();
    store.setTool("brush");
    store.group("Two cells", () => {
      for (const x of [0, 1]) {
        store.edit("Paint", (tx, ctx) => {
          tx.setCell(ctx.layerId, x, 0, { char: "a", fg: 1, bg: COLOR_INHERIT });
        });
      }
    });
    expect(getCell(store.composited(), 1, 0).char).toBe("a");
    store.undo();
    expect(getCell(store.composited(), 1, 0).char).toBe(EMPTY);
  });
});

describe("showing where something happened", () => {
  it("outlines a rectangle until that outline is cleared, and no later one", () => {
    const store = setup();
    const first = store.showHighlight({ x: 0, y: 0, width: 2, height: 1 });
    const second = store.showHighlight({ x: 1, y: 1, width: 1, height: 1 });
    store.clearHighlight(first);
    expect(store.getState().highlight?.rect).toEqual({ x: 1, y: 1, width: 1, height: 1 });
    store.clearHighlight(second);
    expect(store.getState().highlight).toBeNull();
  });
});

/** A row of the active layer, a dot for empty and `>` for a wide glyph's right half. */
function layerRow(store: EditorStore, y: number): string {
  const { plate } = store.getState();
  let out = "";
  for (let x = 0; x < plate.width; x++) {
    const char = getCell(activeLayer(plate).grid, x, y).char;
    out += char === EMPTY ? "." : char === WIDE_CONT ? ">" : char;
  }
  return out;
}

describe("a wide glyph at the edge of a selection", () => {
  function lettered(): EditorStore {
    const store = setup(8, 2);
    store.moveCursorTo(0, 0);
    store.typeText("A漢B字C");
    return store;
  }

  it("is left whole by a cut that ends on its left half", () => {
    const store = lettered();
    store.setSelection(rectSelection({ x: 2, y: 0, width: 3, height: 1 }, 8, 2));
    const clip = store.cut()!;
    expect(clip.chars.filter((char) => char !== EMPTY)).toEqual(["B"]);
    expect(layerRow(store, 0)).toBe("A漢>.字>C.");
  });

  it("is left behind by a move that ends on its left half", () => {
    const store = lettered();
    store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 1 }, 8, 2));
    store.liftSelection(store.getState().selection!);
    store.nudgeFloating(0, 1);
    store.commitFloating();
    expect(layerRow(store, 0)).toBe(".漢>B字>C.");
    expect(layerRow(store, 1)).toBe("A.......");
  });

  it("is not typed over from the half inside the selection", () => {
    const store = setup(8, 2);
    store.moveCursorTo(0, 0);
    store.typeText("中b");
    store.setSelection(rectSelection({ x: 1, y: 0, width: 2, height: 1 }, 8, 2));
    store.moveCursorTo(1, 0);
    store.typeText("a");
    expect(layerRow(store, 0)).toBe("中>b.....");
  });
});

describe("moving a lasso's shape", () => {
  /** Ink across columns 4 to 7, and an empty triangle at the left to lasso. */
  function inked(): EditorStore {
    const store = setup(8, 3);
    for (let y = 0; y < 3; y++) {
      store.moveCursorTo(4, y);
      store.typeText("####");
    }
    store.setPasteMode("over");
    // The triangle (0,0), (2,0), (0,2): a 3 by 3 box with its far corner left out.
    const corners = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 2 },
    ];
    store.setSelection(polygonSelection(corners, 8, 3));
    return store;
  }

  const LANDED = ["....#...", "....#..#", "....#.##"];

  it("clears only the cells of the shape in Over mode, not its bounding box", () => {
    const store = inked();
    store.liftSelection(store.getState().selection!);
    store.nudgeFloating(5, 0);
    store.commitFloating();
    expect([0, 1, 2].map((y) => layerRow(store, y))).toEqual(LANDED);
  });

  it("pastes a copy of the shape the same way", () => {
    const store = inked();
    store.copy();
    store.clearSelection();
    store.paste({ x: 5, y: 0 });
    store.commitFloating();
    expect([0, 1, 2].map((y) => layerRow(store, y))).toEqual(LANDED);
  });
});

describe("the paint mode", () => {
  it("measures the brush one column wide while replacing, whatever character it holds", () => {
    const store = setup();
    store.setTool("brush");
    store.setBrushChar("漢");
    expect(store.brushSpan()).toBe(2);
    store.setPaintMode("replace");
    expect(store.brushSpan()).toBe(1);
  });

  it("is Paint for every tool that does not take it", () => {
    const store = setup();
    store.setPaintMode("replace");
    store.setTool("box");
    expect(store.paintModeInHand()).toBe("replace");
    for (const tool of ["fill", "type", "erase"] as const) {
      store.setTool(tool);
      expect(store.paintModeInHand()).toBe("paint");
    }
  });

  it("says the tool's hint in the new mode", () => {
    const store = setup();
    store.setTool("line");
    store.setPaintMode("replace");
    expect(store.getState().message).toBe(
      "Drag a line to replace a color. Right-drag to erase along it.",
    );
    store.chooseTool("brush");
    expect(store.getState().message).toBe("Drag to replace a color. Right-drag to erase.");
  });
});

describe("ruler marks", () => {
  it("puts a drag's marks in the document as one step, and undoes it", () => {
    const store = setup(20, 10);
    store.previewRulerMarks({
      marks: [{ kind: "span", axis: "x", start: 2, end: 6 }],
      active: 0,
      deleting: false,
    });
    expect(store.getState().plate.rulerMarks).toEqual([]);
    expect(store.shownRulerMarks()).toHaveLength(1);
    store.setRulerMarks("Add span", store.shownRulerMarks());
    expect(store.getState().rulerEdit).toBeNull();
    expect(store.getState().plate.rulerMarks).toEqual([
      { kind: "span", axis: "x", start: 2, end: 6 },
    ]);
    expect(store.getState().dirty).toBe(true);
    store.undo();
    expect(store.getState().plate.rulerMarks).toEqual([]);
  });

  it("shows the marks again when one is added while they are hidden", () => {
    const store = setup(20, 10);
    store.toggleRulerMarks();
    expect(store.getState().prefs.showRulerMarks).toBe(false);
    store.setRulerMarks("Add mark", [{ kind: "mark", axis: "y", at: 3 }]);
    expect(store.getState().prefs.showRulerMarks).toBe(true);
  });

  it("deletes one, and clears them all", () => {
    const store = setup(20, 10);
    store.setRulerMarks("Add mark", [
      { kind: "mark", axis: "x", at: 3 },
      { kind: "mark", axis: "y", at: 4 },
    ]);
    store.deleteRulerMark(0);
    expect(store.getState().plate.rulerMarks).toEqual([{ kind: "mark", axis: "y", at: 4 }]);
    expect(store.undoLabel).toBe("Delete mark");
    store.clearRulerMarks();
    expect(store.getState().plate.rulerMarks).toEqual([]);
  });

  it("selects the one asked for, until the marks change under it", () => {
    const store = setup(20, 10);
    const mark = { kind: "mark", axis: "x", at: 3 } as const;
    store.setRulerMarks("Add mark", [mark], 0);
    expect(store.selectedRulerMark()).toBe(0);
    // Hidden, it cannot be deleted by a key; shown again, it is still selected.
    store.toggleRulerMarks();
    expect(store.selectedRulerMark()).toBeNull();
    store.toggleRulerMarks();
    expect(store.selectedRulerMark()).toBe(0);
    // An undo puts another list on the plate, and the selection lapses.
    store.undo();
    expect(store.selectedRulerMark()).toBeNull();
    // A redo puts back the very list it was selected in, and it with it.
    store.redo();
    expect(store.selectedRulerMark()).toBe(0);
  });

  it("finds the one selected by what it is when a repeat is taken out", () => {
    const store = setup(20, 10);
    const mark = { kind: "mark", axis: "x", at: 3 } as const;
    store.setRulerMarks("Add mark", [mark, { kind: "mark", axis: "y", at: 2 }, mark], 2);
    expect(store.getState().plate.rulerMarks).toHaveLength(2);
    expect(store.selectedRulerMark()).toBe(0);
  });

  it("deletes the selected one, and lets it go on a tool change", () => {
    const store = setup(20, 10);
    store.setRulerMarks("Add mark", [
      { kind: "mark", axis: "x", at: 3 },
      { kind: "mark", axis: "y", at: 4 },
    ]);
    expect(store.deleteSelectedRulerMark()).toBe(false);
    store.selectRulerMark(1);
    expect(store.deleteSelectedRulerMark()).toBe(true);
    expect(store.getState().plate.rulerMarks).toEqual([{ kind: "mark", axis: "x", at: 3 }]);
    expect(store.selectedRulerMark()).toBeNull();
    store.selectRulerMark(0);
    store.setTool("brush");
    expect(store.selectedRulerMark()).toBeNull();
  });

  it("keeps them on the canvas", () => {
    const store = setup(20, 10);
    store.setRulerMarks("Add span", [{ kind: "span", axis: "y", start: 6, end: 30 }]);
    expect(store.getState().plate.rulerMarks).toEqual([
      { kind: "span", axis: "y", start: 6, end: 10 },
    ]);
  });
});

describe("a step that comes to nothing", () => {
  it("shows cells carried away and back again, once they are set down", () => {
    // Lifted, carried and brought home, the block's cells were written in
    // place and back: no step, but the composite made while they were in
    // hand had them gone, and kept them gone.
    const store = setup(8, 2);
    store.edit("Write", (tx) => {
      tx.setCell(store.getState().plate.activeLayerId, 2, 0, { char: "漢", fg: 1, bg: 2 });
    });
    store.setTool("select");
    store.set({ selection: rectSelection({ x: 2, y: 0, width: 2, height: 1 }, 8, 2) });
    store.carrySelection(1, 0);
    store.composited();
    store.carrySelection(-1, 0);
    store.composited();
    expect(store.commitFloating()).toBe(false);
    expect(getCell(store.composited(), 2, 0).char).toBe("漢");
    expect(getCell(store.composited(), 3, 0).char).toBe(WIDE_CONT);
  });
});
