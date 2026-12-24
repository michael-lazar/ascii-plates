import { describe, expect, it } from "vitest";
import { deserializePlate, serializePlate } from "@/core/format";
import { getCell } from "@/core/grid";
import { rectSelection } from "@/core/selection";
import { EditorStore } from "@/state/store";
import { readSession, sameSession, sessionOf } from "@/state/tabSession";

/** A store left the way a tab is in the middle of work. */
function busy(): EditorStore {
  const store = new EditorStore({ storage: null });
  store.setTool("brush");
  store.setBrushChar("#");
  store.setNib({ shape: "circle", size: 5 });
  store.setPaintMode("replace");
  store.setPasteMode("under");
  store.setCanvasView("grayscale");
  store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
  store.setTool("brush");
  store.toggleReference();
  store.toggleSplines();
  store.togglePreview();
  store.movePanel("document", 120, 80);
  store.movePanel("characters", 300, 40);
  store.sizePanel("characters", { x: 300, y: 40, growX: 44, growY: 38 });
  store.setPanelFolded("layers", true);
  store.setPickerShelf("box-drawing");
  store.setPickerLarge(true);
  store.setSidebarCollapsed(true);
  store.setViewport({ zoom: 3, offsetX: -40, offsetY: 12 });
  store.setCursor(7, 3);
  return store;
}

/** The session as a reload hands it on: written as text, read into a new store. */
function reloaded(from: EditorStore): EditorStore {
  const next = new EditorStore({ storage: null });
  const text = JSON.stringify(sessionOf(from.getState()));
  next.restoreSession(readSession(text, sessionOf(next.getState()))!);
  return next;
}

describe("what a tab keeps across a reload", () => {
  it("puts back the tool and how it is set", () => {
    const state = reloaded(busy()).getState();
    expect(state.tool).toBe("brush");
    expect(state.brush.char).toBe("#");
    expect(state.nib).toEqual({ shape: "circle", size: 5 });
    expect(state.paintMode).toBe("replace");
  });

  it("puts back the session's switches, windows and panels", () => {
    const { prefs, foldedPanels, sidebarCollapsed } = reloaded(busy()).getState();
    expect(prefs.showReference).toBe(false);
    expect(prefs.showSplines).toBe(false);
    expect(prefs.showPreview).toBe(true);
    expect(prefs.pasteMode).toBe("under");
    expect(prefs.canvasView).toBe("grayscale");
    expect(prefs.panels.document).toMatchObject({ floating: true, x: 120, y: 80 });
    expect(prefs.panels.characters).toMatchObject({ growX: 44, growY: 38 });
    expect(foldedPanels).toEqual(["layers"]);
    expect(sidebarCollapsed).toBe(true);
  });

  it("reads a panel's size as no bigger than docked when it is wrong or missing", () => {
    const fallback = sessionOf(new EditorStore({ storage: null }).getState());
    const text = JSON.stringify({
      ...fallback,
      prefs: { ...fallback.prefs, panels: { characters: { floating: true, growX: -50 } } },
    });
    const { panels } = readSession(text, fallback)!.prefs;
    expect(panels.characters).toMatchObject({ growX: 0, growY: 0 });
  });

  it("puts back the character picker's category and size", () => {
    const state = reloaded(busy()).getState();
    expect(state.pickerShelf).toBe("box-drawing");
    expect(state.pickerLarge).toBe(true);
  });

  it("puts back the view and the cursor, and asks the canvas not to fit", () => {
    const state = reloaded(busy()).getState();
    expect(state.viewport).toEqual({ zoom: 3, offsetX: -40, offsetY: 12 });
    expect(state.cursor).toEqual({ x: 7, y: 3 });
    expect(state.viewRequest.kind).toBe("hold");
  });

  it("keeps the cursor on the plate when the plate is smaller than it was", () => {
    const from = busy();
    from.setCursor(49, 15);
    const next = new EditorStore({ storage: null });
    next.newDocument(10, 4);
    const text = JSON.stringify(sessionOf(from.getState()));
    next.restoreSession(readSession(text, sessionOf(next.getState()))!);
    expect(next.getState().cursor).toEqual({ x: 9, y: 3 });
  });

  it("arms the crop area when the tool in hand was Crop", () => {
    const from = busy();
    from.setTool("crop");
    expect(reloaded(from).getState().crop).not.toBeNull();
  });

  it("leaves the preferences that are kept for good alone", () => {
    const from = busy();
    const next = new EditorStore({ storage: null });
    next.toggleGrid();
    const text = JSON.stringify(sessionOf(from.getState()));
    next.restoreSession(readSession(text, sessionOf(next.getState()))!);
    expect(next.getState().prefs.showGrid).toBe(true);
  });

  it("takes anything missing or wrong from how the editor stands", () => {
    const store = new EditorStore({ storage: null });
    const fallback = sessionOf(store.getState());
    const text = JSON.stringify({
      tool: "airbrush",
      brush: { char: "", fg: "red", bg: 1.5, attrs: "bold" },
      nib: { shape: "star", size: 400 },
      viewport: { zoom: 9000, offsetX: "left" },
      foldedPanels: ["colors", "nonsense"],
      prefs: { pasteMode: "sideways", canvasView: 3, panels: { colors: { floating: true } } },
    });
    const session = readSession(text, fallback)!;
    expect(session.tool).toBe(fallback.tool);
    // A hidden tool is not taken up again, since nothing could put it down.
    expect(readSession(JSON.stringify({ tool: "spline" }), fallback)!.tool).toBe(fallback.tool);
    expect(session.brush).toEqual(fallback.brush);
    expect(session.nib).toEqual({ shape: "square", size: 16 });
    expect(session.viewport).toEqual({ zoom: 12, offsetX: 0, offsetY: 0 });
    expect(session.prefs.pasteMode).toBe("transparent");
    expect(session.prefs.canvasView).toBe("color");
    // A floating panel does not fold.
    expect(session.foldedPanels).toEqual([]);
    expect(session.cursor).toEqual(fallback.cursor);
  });

  it("reads nothing from text that is not a session", () => {
    const fallback = sessionOf(new EditorStore({ storage: null }).getState());
    expect(readSession(null, fallback)).toBeNull();
    expect(readSession("{not json", fallback)).toBeNull();
    expect(readSession("7", fallback)).toBeNull();
  });

  it("is the same session until a part of it changes", () => {
    const store = busy();
    const before = sessionOf(store.getState());
    store.setMessage("hello");
    expect(sameSession(before, sessionOf(store.getState()))).toBe(true);
    store.setTool("erase");
    expect(sameSession(before, sessionOf(store.getState()))).toBe(false);
  });
});

describe("the plate a copy is written from", () => {
  function lifted(): EditorStore {
    const store = new EditorStore({ storage: null });
    store.setTool("type");
    store.setCursor(2, 2);
    store.typeText("A");
    store.setTool("select");
    const { width, height } = store.getState().plate;
    store.liftSelection(rectSelection({ x: 2, y: 2, width: 1, height: 1 }, width, height)!);
    return store;
  }

  const charAt = (store: EditorStore, x: number, y: number) =>
    getCell(deserializePlate(serializePlate(store.settledPlate())).layers[0]!.grid, x, y).char;

  it("has a lifted block where it was lifted from", () => {
    expect(charAt(lifted(), 2, 2)).toBe("A");
  });

  it("has a block that was carried where it is now", () => {
    const store = lifted();
    store.nudgeFloating(3, 1);
    expect(charAt(store, 5, 3)).toBe("A");
    expect(charAt(store, 2, 2)).toBe("");
  });

  it("leaves the editor's plate and the block as they are", () => {
    const store = lifted();
    const { plate, floating } = store.getState();
    store.settledPlate();
    expect(store.getState().plate).toBe(plate);
    expect(store.getState().floating).toBe(floating);
    expect(getCell(plate.layers[0]!.grid, 2, 2).char).toBe("");
  });

  it("is the plate itself when no block is held", () => {
    const store = new EditorStore({ storage: null });
    expect(store.settledPlate()).toBe(store.getState().plate);
  });
});
