import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { STYLE_BOLD, STYLE_ITALIC, STYLE_STRIKE, STYLE_UNDERLINE } from "@/core/grid";
import { defaultHotkeySets } from "@/core/hotkeys";
import { TOOLS } from "@/state/types";
import { drawAnywhere, layerCharAt, store as rawStore, renderUI } from "@/test/utils";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";
import { type KeyboardActions, useKeyboard } from "@/ui/useKeyboard";

function stubActions(): KeyboardActions {
  return {
    save: vi.fn(),
    saveAs: vi.fn(),
    open: vi.fn(),
    newDocument: vi.fn(),
    exportPng: vi.fn(),
    copyToSystem: vi.fn(),
    cutToSystem: vi.fn(),
    pasteFromSystem: vi.fn(),
    showShortcuts: vi.fn(),
  };
}

/** A bare host for the hook, plus the two fields focus is tested against. */
function Host({ actions }: { actions: KeyboardActions }): React.ReactElement {
  useKeyboard(rawStore, actions);
  return (
    <>
      <input aria-label="Elsewhere" />
      {/* The canvas's own entry field, which is not prose. */}
      <input aria-label="Canvas entry" {...{ [CANVAS_ENTRY_ATTR]: "" }} />
    </>
  );
}

function setup() {
  const actions = stubActions();
  const result = renderUI(<Host actions={actions} />);
  // These tests are about key handling, not about where art may go.
  drawAnywhere();
  return { actions, ...result };
}

/** Press a key on the window, which is where the handler listens. */
function press(key: string, init: KeyboardEventInit = {}): boolean {
  return fireEvent.keyDown(window, { key, ...init });
}

describe("useKeyboard", () => {
  describe("typing", () => {
    it("types a bare character at the cursor", () => {
      const { store } = setup();
      store.setCursor(3, 1);

      press("A");

      expect(layerCharAt(3, 1)).toBe("A");
      expect(store.getState().cursor).toMatchObject({ x: 4, y: 1 });
    });

    it("types a character outside the Basic Multilingual Plane", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      press("𝔄");

      expect(layerCharAt(0, 0)).toBe("𝔄");
    });

    it("leaves a text field alone", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      const field = screen.getByLabelText("Elsewhere");

      fireEvent.keyDown(field, { key: "A" });

      expect(layerCharAt(0, 0)).toBe("");
    });

    it("still types through the canvas's own entry field", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      // It holds the focus so the system character palette has somewhere
      // to insert into; the keyboard must carry on past it regardless.
      fireEvent.keyDown(screen.getByLabelText("Canvas entry"), { key: "A" });

      expect(layerCharAt(0, 0)).toBe("A");
    });

    it("ignores named keys that carry no character", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      press("ScrollLock");
      press("F13");

      expect(layerCharAt(0, 0)).toBe("");
    });
  });

  describe("cursor movement", () => {
    it("moves with the arrow keys", () => {
      const { store } = setup();
      store.setCursor(5, 5);

      press("ArrowLeft");
      expect(store.getState().cursor).toMatchObject({ x: 4, y: 5 });
      press("ArrowRight");
      press("ArrowRight");
      expect(store.getState().cursor).toMatchObject({ x: 6, y: 5 });
      press("ArrowUp");
      expect(store.getState().cursor).toMatchObject({ x: 6, y: 4 });
      press("ArrowDown");
      expect(store.getState().cursor).toMatchObject({ x: 6, y: 5 });
    });

    it("jumps to the start and end of the row", () => {
      const { store } = setup();
      store.setCursor(5, 2);

      press("Home");
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 2 });

      press("End");
      expect(store.getState().cursor).toMatchObject({ x: store.getState().plate.width - 1, y: 2 });
    });

    it("steps four columns on Tab, and back on Shift+Tab", () => {
      const { store } = setup();
      store.setCursor(8, 0);

      press("Tab");
      expect(store.getState().cursor).toMatchObject({ x: 12, y: 0 });

      press("Tab", { shiftKey: true });
      expect(store.getState().cursor).toMatchObject({ x: 8, y: 0 });
    });

    it("drops to the next row on Enter", () => {
      const { store } = setup();
      store.setCursor(4, 1);

      press("Enter");

      expect(store.getState().cursor).toMatchObject({ x: 4, y: 2 });
    });
  });

  describe("erasing", () => {
    it("erases and steps back on Backspace", () => {
      const { store } = setup();
      store.setCursor(2, 1);
      store.typeText("AB");

      press("Backspace");

      expect(layerCharAt(3, 1)).toBe("");
      expect(store.getState().cursor).toMatchObject({ x: 3, y: 1 });
    });

    it("clears the cell under the cursor on Delete", () => {
      const { store } = setup();
      store.setCursor(2, 1);
      store.typeText("A");
      store.setCursor(2, 1);

      press("Delete");

      expect(layerCharAt(2, 1)).toBe("");
    });

    it("clears the whole selection on Delete", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("ABCD");
      store.selectAll();

      press("Delete");

      expect(layerCharAt(1, 1)).toBe("");
      expect(layerCharAt(4, 1)).toBe("");
    });
  });

  describe("selection", () => {
    it("selects everything and deselects again", () => {
      const { store } = setup();

      press("a", { ctrlKey: true });
      expect(store.getState().selection).not.toBeNull();

      press("d", { ctrlKey: true });
      expect(store.getState().selection).toBeNull();
    });

    it("deselects on Escape", () => {
      const { store } = setup();
      store.selectAll();

      press("Escape");

      expect(store.getState().selection).toBeNull();
    });

    it("cancels a drag on Escape before touching the selection", () => {
      const { store } = setup();
      store.selectAll();
      store.set({
        drag: { kind: "marquee", from: { x: 0, y: 0 }, to: { x: 2, y: 2 }, mode: "replace" },
      });

      press("Escape");

      expect(store.getState().drag).toBeNull();
      // The selection survives, because the drag absorbed the key.
      expect(store.getState().selection).not.toBeNull();
    });

    it("puts the crop frame back around the canvas on Escape", () => {
      const { store } = setup();
      store.setTool("crop");
      store.set({ crop: { x: 2, y: 1, width: 3, height: 2 } });

      press("Escape");

      const { plate, crop } = store.getState();
      expect(crop).toEqual({ x: 0, y: 0, width: plate.width, height: plate.height });
    });
  });

  describe("history", () => {
    it("undoes and redoes", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      store.typeText("A");

      press("z", { ctrlKey: true });
      expect(layerCharAt(0, 0)).toBe("");

      press("z", { ctrlKey: true, shiftKey: true });
      expect(layerCharAt(0, 0)).toBe("A");
    });

    it("also redoes with Ctrl+Y", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      store.typeText("A");
      store.undo();

      press("y", { ctrlKey: true });

      expect(layerCharAt(0, 0)).toBe("A");
    });
  });

  describe("file and clipboard shortcuts", () => {
    it.each([
      ["s", {}, "save"],
      ["s", { shiftKey: true }, "saveAs"],
      ["o", {}, "open"],
      ["n", {}, "newDocument"],
      ["e", {}, "exportPng"],
      ["c", {}, "copyToSystem"],
      ["x", {}, "cutToSystem"],
      ["v", {}, "pasteFromSystem"],
    ] as const)("Ctrl+%s runs %s", (key, modifiers, action) => {
      const { actions } = setup();

      press(key, { ctrlKey: true, ...modifiers });

      expect(actions[action]).toHaveBeenCalledOnce();
    });

    it("accepts the Command key as the accelerator too", () => {
      const { actions } = setup();

      press("s", { metaKey: true });

      expect(actions.save).toHaveBeenCalledOnce();
    });

    it("opens the shortcuts sheet on the slash", () => {
      const { actions } = setup();

      press("/", { ctrlKey: true });

      expect(actions.showShortcuts).toHaveBeenCalledOnce();
    });

    it("flips the four styles, keeping Cmd+X for cut", () => {
      const { store, actions } = setup();

      press("b", { metaKey: true });
      press("i", { ctrlKey: true });
      press("u", { metaKey: true });
      expect(store.getState().brush.style).toBe(STYLE_BOLD | STYLE_ITALIC | STYLE_UNDERLINE);

      press("X", { metaKey: true, shiftKey: true });
      expect(store.getState().brush.style & STYLE_STRIKE).toBe(STYLE_STRIKE);
      expect(actions.cutToSystem).not.toHaveBeenCalled();

      press("x", { metaKey: true });
      expect(actions.cutToSystem).toHaveBeenCalledOnce();
    });

    it("flips the grid and the guides on the quote and the semicolon", () => {
      const { store } = setup();

      press("'", { ctrlKey: true });
      expect(store.getState().prefs.showGrid).toBe(true);
      press(";", { ctrlKey: true });
      expect(store.getState().prefs.showGuides).toBe(true);
    });

    it("flips the rulers on R, instead of letting the browser reload", () => {
      const { store } = setup();

      // fireEvent answers false when the default was prevented.
      expect(press("r", { ctrlKey: true })).toBe(false);
      expect(store.getState().prefs.showRulers).toBe(false);
    });

    it("opens and shuts the preview on Shift+P", () => {
      const { store } = setup();

      expect(press("P", { ctrlKey: true, shiftKey: true })).toBe(false);
      expect(store.getState().prefs.showPreview).toBe(true);
      press("P", { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.showPreview).toBe(false);
    });

    it("leaves Cmd+P without Shift alone", () => {
      const { store } = setup();

      expect(press("p", { ctrlKey: true })).toBe(true);
      expect(store.getState().prefs.showPreview).toBe(false);
    });

    it("moves the active layer with the brackets", () => {
      const { store } = setup();
      store.addLayer();
      const upper = store.getState().plate.activeLayerId;

      press("[", { ctrlKey: true });
      expect(store.getState().plate.layers[0]!.id).toBe(upper);
      press("]", { ctrlKey: true });
      expect(store.getState().plate.layers[1]!.id).toBe(upper);
    });
  });

  describe("tool size", () => {
    it("walks the ladder with the bracket keys", () => {
      const { store } = setup();
      store.setTool("brush");

      // Along the rungs the bar offers -- 1, 2, 3, 5, 8 -- rather than by
      // one: a key that stepped through 4 would be pressing a size the
      // window has no button for.
      press("]");
      press("]");
      expect(store.getState().nib.width).toBe(3);

      press("]");
      expect(store.getState().nib.width).toBe(5);

      press("[");
      expect(store.getState().nib.width).toBe(3);
    });

    it("stops at each end of the ladder", () => {
      const { store } = setup();
      store.setTool("brush");

      press("[");
      expect(store.getState().nib.width).toBe(1);

      store.setNib({ width: 8, height: 8, shape: "square" });
      press("]");
      expect(store.getState().nib.width).toBe(6);
    });

    it("types a bracket in the Type tool rather than resizing the nib", () => {
      const { store } = setup();
      drawAnywhere();
      store.setCursor(0, 0);

      press("]");

      expect(store.getState().nib.width).toBe(1);
      expect(layerCharAt(0, 0)).toBe("]");
    });
  });

  describe("tools", () => {
    it("picks a tool by number, even in the Type tool", () => {
      const { store } = setup();
      expect(store.getState().tool).toBe("type");

      press("2", { ctrlKey: true });
      expect(store.getState().tool).toBe("brush");

      press("1", { ctrlKey: true });
      expect(store.getState().tool).toBe("type");
    });

    it("numbers only the first nine tools", () => {
      const { store } = setup();
      store.setTool("brush");

      // Nine is the last digit there is, so it lands on the ninth tool and
      // the ones after it are reachable by letter only.
      press("9", { ctrlKey: true });
      expect(store.getState().tool).toBe(TOOLS[8]!.id);
      expect(TOOLS.length).toBeGreaterThan(9);
    });

    it("picks a tool with a bare letter outside the Type tool", () => {
      const { store } = setup();
      store.setTool("brush");

      press("e");

      expect(store.getState().tool).toBe("erase");
    });

    it("types the letter instead while the Type tool is active", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      press("e");

      expect(store.getState().tool).toBe("type");
      expect(layerCharAt(0, 0)).toBe("e");
    });

    it("types a letter that is not a tool key even outside the Type tool", () => {
      const { store } = setup();
      store.setTool("brush");
      store.setCursor(0, 0);

      press("z");

      expect(store.getState().tool).toBe("brush");
      expect(layerCharAt(0, 0)).toBe("z");
    });
  });

  describe("zoom", () => {
    it("zooms in, out and back to actual size", () => {
      const { store } = setup();

      press("=", { ctrlKey: true });
      expect(store.getState().viewport.zoom).toBeCloseTo(1.25);

      press("-", { ctrlKey: true });
      expect(store.getState().viewport.zoom).toBeCloseTo(1);

      press("+", { ctrlKey: true });
      expect(store.getState().viewport.zoom).toBeCloseTo(1.25);

      press("0", { ctrlKey: true });
      expect(store.getState().viewport.zoom).toBe(1);
    });
  });

  describe("hotkeys", () => {
    it("types the binding behind a function key", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      const binding = defaultHotkeySets()[0]!.bindings[0]!;

      press("F1");

      expect(layerCharAt(0, 0)).toBe(binding);
    });

    it("does nothing for an unbound function key", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      store.setHotkeySets([{ id: "empty", name: "Empty", bindings: Array(12).fill("") }], "empty");

      press("F1");

      expect(layerCharAt(0, 0)).toBe("");
    });
  });

  it("prevents the browser default for keys it handles", () => {
    setup();

    // fireEvent returns false when preventDefault was called.
    expect(press("s", { ctrlKey: true })).toBe(false);
    expect(press("ArrowLeft")).toBe(false);
    expect(press("Tab")).toBe(false);
  });

  it("leaves unhandled accelerator combinations to the browser", () => {
    setup();

    expect(press("p", { ctrlKey: true })).toBe(true);
  });
});

describe("splines", () => {
  /** A path two points in, still being drawn. */
  function drafting() {
    const { store } = setup();
    store.setTool("spline");
    store.startDraft({ x: 2, y: 2 });
    store.appendDraftPoint({ x: 6, y: 4 });
    return store;
  }

  it("finishes the path on Enter, which puts it in the document", () => {
    const store = drafting();
    press("Enter");

    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(1);
  });

  it("abandons the path on Escape, leaving nothing behind", () => {
    const store = drafting();
    press("Escape");

    expect(store.getState().draft).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(0);
    // Abandoned rather than undone: it never reached the document, so
    // there is no step in the history for it either.
    expect(store.canUndo).toBe(false);
  });

  // Both keys, because on a Mac the key labelled Delete sends Backspace,
  // and a tool whose only destructive key was forward delete would be a
  // tool nothing could be deleted in.
  for (const key of ["Backspace", "Delete"]) {
    it(`takes back the last point on ${key}`, () => {
      const store = drafting();
      press(key);
      expect(store.getState().draft?.points).toHaveLength(1);
      press(key);
      expect(store.getState().draft).toBeNull();
    });

    it(`removes the selected point on ${key}, and the guide when none is`, () => {
      const store = drafting();
      store.appendDraftPoint({ x: 10, y: 2 });
      store.finishDraft();
      const id = store.getState().plate.splines[0]!.id;

      store.selectSpline(id, 1);
      press(key);
      expect(store.getState().plate.splines[0]!.points).toHaveLength(2);

      store.selectSpline(id, null);
      press(key);
      expect(store.getState().plate.splines).toHaveLength(0);
    });

    it(`writes nothing to the plate on ${key}`, () => {
      const store = drafting();
      store.finishDraft();
      store.setCursor(0, 0);
      store.typeGrapheme("x");
      store.setTool("spline");
      store.selectSpline(store.getState().plate.splines[0]!.id, null);

      press(key);
      // The guide goes; the glyph the cursor is sitting beside does not.
      expect(store.getState().plate.splines).toHaveLength(0);
      expect(layerCharAt(0, 0)).toBe("x");
    });
  }

  it("leaves Escape and Delete alone under every other tool", () => {
    const { store } = setup();
    store.setCursor(0, 0);
    store.typeGrapheme("x");
    store.setTool("brush");

    press("Escape");
    press("Delete");
    // Still a brush, still the glyph: neither key went looking for a guide.
    expect(store.getState().tool).toBe("brush");
    expect(layerCharAt(0, 0)).toBe("x");
  });
});
