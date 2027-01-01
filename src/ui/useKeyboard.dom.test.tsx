import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COLOR_DEFAULT, COLOR_INHERIT } from "@/core/colors";
import { ATTR_BOLD, ATTR_ITALIC, ATTR_REVERSE, ATTR_STRIKE, ATTR_UNDERLINE } from "@/core/grid";
import { HOTKEY_SETS } from "@/core/hotkeys";
import { referenceBox, referenceScale } from "@/core/reference";
import { rectSelection } from "@/core/selection";
import { NUMBERED_TOOLS, TOOLS } from "@/state/types";
import {
  drawAnywhere,
  installDesktopBridge,
  layerCharAt,
  store as rawStore,
  renderUI,
} from "@/test/utils";
import { CANVAS_ENTRY_ATTR, CLICK_FOCUS_ATTR } from "@/ui/dom";
import { cellAspect } from "@/ui/reference";
import { type KeyboardActions, useKeyboard } from "@/ui/useKeyboard";

function stubActions(): KeyboardActions {
  return {
    save: vi.fn(),
    saveAs: vi.fn(),
    open: vi.fn(),
    openHere: vi.fn(),
    newDocument: vi.fn(),
    exportPng: vi.fn(),
    copyToSystem: vi.fn(),
    cutToSystem: vi.fn(),
    pasteFromSystem: vi.fn(),
    pasteText: vi.fn(),
    showSettings: vi.fn(),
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
      <button type="button">A button</button>
      <button type="button" {...{ [CLICK_FOCUS_ATTR]: "" }}>
        Keeps focus
      </button>
      <input type="checkbox" aria-label="A checkbox" />
      <select aria-label="A dropdown">
        <option>One</option>
        <option>Two</option>
      </select>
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

    it("types nothing while a dialog is open, wherever the focus is", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      document.body.append(backdrop);

      fireEvent.keyDown(screen.getByRole("button", { name: "A button" }), { key: "A" });
      press("z", { metaKey: true });

      expect(layerCharAt(0, 0)).toBe("");
      backdrop.remove();
      press("A");
      expect(layerCharAt(0, 0)).toBe("A");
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

    it("selects from the cursor with Shift, keeping the corner it started from", () => {
      const { store } = setup();
      store.setCursor(5, 5);

      press("ArrowRight", { shiftKey: true });
      press("ArrowRight", { shiftKey: true });
      press("ArrowDown", { shiftKey: true });
      expect(store.getState().selection!.bounds).toEqual({ x: 5, y: 5, width: 3, height: 2 });
      expect(store.getState().cursor).toMatchObject({ x: 7, y: 6 });

      // Back past the corner, the selection turns round it.
      for (let i = 0; i < 4; i++) press("ArrowLeft", { shiftKey: true });
      expect(store.getState().selection!.bounds).toEqual({ x: 3, y: 5, width: 3, height: 2 });
      expect(store.getState().tool).toBe("select");
    });

    it("carries a held block ten cells with Shift", () => {
      const { store } = setup();
      store.setTool("select");
      store.setSelection(rectSelection({ x: 1, y: 1, width: 2, height: 1 }, 40, 20)!);
      store.liftSelection(store.getState().selection!);

      press("ArrowRight", { shiftKey: true });
      expect(store.getState().floating!.at).toEqual({ x: 11, y: 1 });
      press("ArrowDown");
      expect(store.getState().floating!.at).toEqual({ x: 11, y: 2 });
    });

    it("jumps to the start and end of the row", () => {
      const { store } = setup();
      store.setCursor(5, 2);

      press("Home");
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 2 });

      press("End");
      expect(store.getState().cursor).toMatchObject({ x: store.getState().plate.width - 1, y: 2 });
    });

    it("jumps to the row's ends and the plate's on Cmd and an arrow, as a Mac does", () => {
      const { store } = setup();
      const { width, height } = store.getState().plate;
      store.setCursor(5, 3);

      press("ArrowLeft", { metaKey: true });
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 3 });
      press("ArrowRight", { metaKey: true });
      expect(store.getState().cursor).toMatchObject({ x: width - 1, y: 3 });
      press("ArrowUp", { metaKey: true });
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
      press("ArrowDown", { metaKey: true });
      expect(store.getState().cursor).toMatchObject({ x: width - 1, y: height - 1 });
    });

    it("jumps to the plate's ends on Ctrl+Home and Ctrl+End", () => {
      const { store } = setup();
      const { width, height } = store.getState().plate;
      store.setCursor(5, 3);

      press("End", { ctrlKey: true });
      expect(store.getState().cursor).toMatchObject({ x: width - 1, y: height - 1 });
      press("Home", { ctrlKey: true });
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
    });

    it("leaves Ctrl and an arrow to the system", () => {
      const { store } = setup();
      store.setCursor(5, 3);

      expect(press("ArrowLeft", { ctrlKey: true })).toBe(true);
      expect(store.getState().cursor).toMatchObject({ x: 5, y: 3 });
    });

    it("carries a lifted block with the arrows, and lands it on Enter", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("A");
      store.selectAll();
      store.liftSelection(store.getState().selection!);
      store.setCursor(5, 5);

      press("ArrowRight");
      press("ArrowDown");
      expect(store.getState().floating?.at).toEqual({ x: 1, y: 1 });
      expect(store.getState().cursor).toMatchObject({ x: 5, y: 5 });

      press("Enter");
      expect(layerCharAt(2, 2)).toBe("A");
      expect(layerCharAt(1, 1)).toBe("");
      // However many presses it took, the move is one step.
      store.undo();
      expect(layerCharAt(1, 1)).toBe("A");
    });

    it("picks a block set down with Enter up again on the next arrow", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("AB");
      store.setTool("select");
      store.setSelection(rectSelection({ x: 1, y: 1, width: 2, height: 1 }, 40, 20)!);
      store.setCursor(9, 9);

      press("ArrowRight");
      press("Enter");
      expect(store.getState().floating).toBeNull();
      expect(store.getState().selection!.bounds).toMatchObject({ x: 2, y: 1 });

      // The ants go on with the cells, and the unseen text cursor stays put.
      press("ArrowDown");
      expect(store.getState().floating?.at).toEqual({ x: 2, y: 2 });
      expect(store.getState().selection!.bounds).toMatchObject({ x: 2, y: 2 });
      expect(store.getState().cursor).toMatchObject({ x: 9, y: 9 });
      press("Enter");
      expect(layerCharAt(2, 2)).toBe("A");
      expect(layerCharAt(3, 2)).toBe("B");
      expect(layerCharAt(2, 1)).toBe("");
    });

    it("carries a selection ten cells with Shift, but grows one the keys are making", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("A");
      store.setTool("select");
      store.setSelection(rectSelection({ x: 1, y: 1, width: 1, height: 1 }, 40, 20)!);

      press("ArrowRight", { shiftKey: true });
      expect(store.getState().floating?.at).toEqual({ x: 11, y: 1 });
      press("Enter");

      store.clearSelection();
      store.setCursor(5, 5);
      press("ArrowRight", { shiftKey: true });
      press("ArrowRight", { shiftKey: true });
      expect(store.getState().floating).toBeNull();
      expect(store.getState().selection!.bounds).toEqual({ x: 5, y: 5, width: 3, height: 1 });
    });

    it("shows the text cursor the keys move under another tool, until a tool is taken up", () => {
      const { store } = setup();
      store.setTool("brush");
      expect(store.getState().cursorShown).toBe(false);

      press("ArrowRight");
      expect(store.getState().cursorShown).toBe(true);

      store.setTool("erase");
      expect(store.getState().cursorShown).toBe(false);
    });

    it("leaves Tab to move the focus, from the canvas as from anywhere", () => {
      const { store } = setup();
      store.setCursor(8, 0);

      // The canvas, nothing focused, and a focused button.
      expect(fireEvent.keyDown(screen.getByLabelText("Canvas entry"), { key: "Tab" })).toBe(true);
      expect(
        fireEvent.keyDown(screen.getByLabelText("Canvas entry"), { key: "Tab", shiftKey: true }),
      ).toBe(true);
      expect(press("Tab")).toBe(true);
      expect(
        fireEvent.keyDown(screen.getByRole("button", { name: "A button" }), { key: "Tab" }),
      ).toBe(true);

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

    it("clears the selection on Backspace, the Mac's Delete key", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("ABCD");
      store.selectAll();

      press("Backspace");

      expect(layerCharAt(1, 1)).toBe("");
      expect(layerCharAt(4, 1)).toBe("");
      expect(store.getState().cursor).toMatchObject({ x: 5, y: 1 });
      expect(store.getState().selection).toBeNull();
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

    it("types a space at the cursor", () => {
      const { store } = setup();
      store.setCursor(1, 1);

      press(" ");

      expect(store.getState().cursor).toMatchObject({ x: 2, y: 1 });
    });
  });

  describe("a selected ruler mark", () => {
    it("is deleted by Delete and Backspace before the cells selected", () => {
      const { store } = setup();
      store.setCursor(1, 1);
      store.typeText("AB");
      store.selectAll();
      store.setRulerMarks(
        "Add mark",
        [
          { kind: "mark", axis: "x", at: 3 },
          { kind: "span", axis: "y", start: 1, end: 4 },
        ],
        1,
      );

      press("Delete");
      expect(store.getState().plate.rulerMarks).toEqual([{ kind: "mark", axis: "x", at: 3 }]);
      expect(store.undoLabel).toBe("Delete span");
      expect(layerCharAt(1, 1)).toBe("A");
      expect(store.getState().selection).not.toBeNull();

      store.selectRulerMark(0);
      press("Backspace");
      expect(store.getState().plate.rulerMarks).toEqual([]);
      expect(layerCharAt(1, 1)).toBe("A");

      // With none selected, the key is the cells' again.
      press("Delete");
      expect(layerCharAt(1, 1)).toBe("");
    });

    it("is let go on Escape, and the cells stay selected", () => {
      const { store } = setup();
      store.selectAll();
      store.setRulerMarks("Add mark", [{ kind: "mark", axis: "x", at: 3 }], 0);

      press("Escape");
      expect(store.selectedRulerMark()).toBeNull();
      expect(store.getState().selection).not.toBeNull();
      expect(store.getState().plate.rulerMarks).toHaveLength(1);
    });
  });

  describe("selection", () => {
    it("selects everything, and leaves Cmd+D alone", () => {
      const { store } = setup();

      press("a", { ctrlKey: true });
      expect(store.getState().selection).not.toBeNull();

      press("d", { ctrlKey: true });
      expect(store.getState().selection).not.toBeNull();
      expect(store.getState().tool).toBe("select");
    });

    it("inverts the selection on Shift and the accelerator with I", () => {
      const { store } = setup();
      store.selectAll();

      press("I", { ctrlKey: true, shiftKey: true });
      expect(store.getState().selection).toBeNull();

      press("I", { ctrlKey: true, shiftKey: true });
      expect(store.getState().selection).not.toBeNull();
    });

    it("deselects on Escape", () => {
      const { store } = setup();
      store.selectAll();

      press("Escape");

      expect(store.getState().selection).toBeNull();
      expect(store.getState().tool).toBe("type");
    });

    it("goes back to the Text tool on Escape from a paste not yet placed", () => {
      const { store } = setup();
      store.pasteText("zz");
      expect(store.getState().tool).toBe("select");

      press("Escape");

      expect(store.getState().floating).toBeNull();
      expect(store.getState().selection).toBeNull();
      expect(store.getState().tool).toBe("type");
    });

    it("keeps the tool on Escape from a move, with the cells still selected", () => {
      const { store } = setup();
      store.selectAll();
      store.carrySelection(1, 0);
      expect(store.getState().floating).not.toBeNull();

      press("Escape");

      expect(store.getState().floating).toBeNull();
      expect(store.getState().selection).not.toBeNull();
      expect(store.getState().tool).toBe("select");
    });

    it("cancels a drag on Escape before touching the selection", () => {
      const { store } = setup();
      store.selectAll();
      store.set({
        drag: {
          kind: "marquee",
          from: { x: 0, y: 0 },
          to: { x: 2, y: 2 },
          mode: "replace",
          strayed: true,
          before: store.getState().selection,
        },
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
      ["e", { shiftKey: true }, "exportPng"],
      ["c", {}, "copyToSystem"],
      ["x", {}, "cutToSystem"],
    ] as const)("Ctrl+%s runs %s", (key, modifiers, action) => {
      const { actions } = setup();

      press(key, { ctrlKey: true, ...modifiers });

      expect(actions[action]).toHaveBeenCalledOnce();
    });

    it("opens in the current window with Alt on the desktop", () => {
      installDesktopBridge();
      const { actions } = setup();

      press("o", { ctrlKey: true, altKey: true, code: "KeyO" });

      expect(actions.openHere).toHaveBeenCalledOnce();
    });

    // A browser keeps these for itself, so the web build adds Alt; the
    // key reads by its place, since a Mac's Option changes the character.
    it.each([
      ["N", {}, "KeyN", "newDocument"],
      ["O", {}, "KeyO", "open"],
      [",", {}, "Comma", "showSettings"],
    ] as const)("takes Ctrl+Alt+%s in the browser", (_key, modifiers, code, action) => {
      const { actions } = setup();

      press("Dead", { ctrlKey: true, altKey: true, code, ...modifiers });

      expect(actions[action]).toHaveBeenCalledOnce();
    });

    it("takes the browser's moved layer keys with Alt", () => {
      const { store } = setup();
      const layers = store.getState().plate.layers.length;

      press("Dead", { ctrlKey: true, altKey: true, shiftKey: true, code: "KeyN" });

      expect(store.getState().plate.layers.length).toBe(layers + 1);
    });

    it("chooses a tool on Ctrl+Alt and its number in the browser", () => {
      const { store } = setup();

      press("¡", { ctrlKey: true, altKey: true, code: "Digit2" });

      expect(store.getState().tool).toBe(TOOLS[1]!.id);
    });

    // Cmd+V is left to the browser, which answers with a paste event
    // carrying the clipboard and asks no permission to read it.
    it("leaves Ctrl+V to the browser, and pastes what its paste event carries", () => {
      const { actions } = setup();

      expect(press("v", { ctrlKey: true })).toBe(true);
      expect(actions.pasteFromSystem).not.toHaveBeenCalled();

      const delivered = fireEvent.paste(window, {
        clipboardData: { getData: (type: string) => (type === "text/plain" ? "hello" : "") },
      });
      expect(delivered).toBe(false);
      expect(actions.pasteText).toHaveBeenCalledWith("hello");
    });

    it("leaves a paste into a field of its own to the field", () => {
      const { actions } = setup();
      const field = screen.getByLabelText("Elsewhere");

      const delivered = fireEvent.paste(field, {
        clipboardData: { getData: () => "hello" },
      });
      expect(delivered).toBe(true);
      expect(actions.pasteText).not.toHaveBeenCalled();

      // The canvas's own entry field is the canvas, and its paste is the plate's.
      fireEvent.paste(screen.getByLabelText("Canvas entry"), {
        clipboardData: { getData: () => "hello" },
      });
      expect(actions.pasteText).toHaveBeenCalledWith("hello");
    });

    it("accepts the Command key as the accelerator too", () => {
      const { actions } = setup();

      press("s", { metaKey: true });

      expect(actions.save).toHaveBeenCalledOnce();
    });

    it("flips the four styles, keeping Cmd+X for cut", () => {
      const { store, actions } = setup();

      press("b", { metaKey: true });
      press("i", { ctrlKey: true });
      press("u", { metaKey: true });
      expect(store.getState().brush.attrs).toBe(ATTR_BOLD | ATTR_ITALIC | ATTR_UNDERLINE);

      press("X", { metaKey: true, shiftKey: true });
      expect(store.getState().brush.attrs & ATTR_STRIKE).toBe(ATTR_STRIKE);
      expect(actions.cutToSystem).not.toHaveBeenCalled();

      press("x", { metaKey: true });
      expect(actions.cutToSystem).toHaveBeenCalledOnce();
    });

    it("puts Reverse on Shift+R, leaving Shift+V to the browser's paste", () => {
      const { store } = setup();

      expect(press("V", { metaKey: true, shiftKey: true })).toBe(true);
      expect(store.getState().brush.attrs & ATTR_REVERSE).toBe(0);

      press("R", { metaKey: true, shiftKey: true });
      expect(store.getState().brush.attrs & ATTR_REVERSE).toBe(ATTR_REVERSE);
    });

    it("flips the grid and the guides on the quote and the semicolon", () => {
      const { store } = setup();

      press("'", { ctrlKey: true });
      expect(store.getState().prefs.showGrid).toBe(true);
      press(";", { ctrlKey: true });
      expect(store.getState().prefs.showGuides).toBe(true);
    });

    it("flips the splines and the ruler marks on the same keys with Shift", () => {
      const { store } = setup();

      // Shift turns them into the characters above them on a US keyboard.
      press('"', { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.showSplines).toBe(false);
      press(":", { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.showRulerMarks).toBe(false);
      expect(store.getState().prefs).toMatchObject({ showGrid: false, showGuides: false });
    });

    it("hides and shows the reference image on the slash", () => {
      const { store } = setup();
      store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);

      press("/", { ctrlKey: true });
      expect(store.getState().prefs.showReference).toBe(false);
      press("/", { ctrlKey: true });
      expect(store.getState().prefs.showReference).toBe(true);
    });

    it("hides the layer mask on the backslash", () => {
      const { store } = setup();

      press("\\", { ctrlKey: true });

      expect(store.getState().prefs.showMask).toBe(false);
    });

    it("opens and shuts the preview on Shift+P", () => {
      const { store } = setup();

      expect(press("P", { ctrlKey: true, shiftKey: true })).toBe(false);
      expect(store.getState().prefs.showPreview).toBe(true);
      press("P", { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.showPreview).toBe(false);
    });

    it("steps through the canvas views on Shift+G, round to Color", () => {
      const { store } = setup();

      expect(press("G", { ctrlKey: true, shiftKey: true })).toBe(false);
      expect(store.getState().prefs.canvasView).toBe("grayscale");
      press("G", { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.canvasView).toBe("plaintext");
      press("G", { ctrlKey: true, shiftKey: true });
      expect(store.getState().prefs.canvasView).toBe("color");
    });

    it("turns to the other of light and dark on Alt+Shift+D, by the key's place", () => {
      const { store } = setup();
      document.documentElement.dataset.appearance = "light";

      // Option and Shift on a Mac make D another letter.
      expect(press("Î", { code: "KeyD", metaKey: true, altKey: true, shiftKey: true })).toBe(false);
      expect(store.getState().prefs.appearance).toBe("dark");
      expect(store.getState().selection).toBeNull();

      document.documentElement.dataset.appearance = "dark";
      press("D", { code: "KeyD", ctrlKey: true, altKey: true, shiftKey: true });
      expect(store.getState().prefs.appearance).toBe("light");
      delete document.documentElement.dataset.appearance;
    });

    it("leaves Cmd+P without Shift alone", () => {
      const { store } = setup();

      expect(press("p", { ctrlKey: true })).toBe(true);
      expect(store.getState().prefs.showPreview).toBe(false);
    });

    it("adds, duplicates and merges layers where Photoshop has them", () => {
      const { store, actions } = setup();
      const count = () => store.getState().plate.layers.length;
      const start = count();

      press("N", { ctrlKey: true, shiftKey: true });
      expect(count()).toBe(start + 1);
      expect(actions.newDocument).not.toHaveBeenCalled();

      press("j", { metaKey: true });
      expect(count()).toBe(start + 2);

      press("e", { ctrlKey: true });
      expect(count()).toBe(start + 1);
      expect(actions.exportPng).not.toHaveBeenCalled();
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

  describe("outside the Text tool", () => {
    it("writes nothing at the cursor", () => {
      const { store } = setup();
      drawAnywhere();
      store.setTool("brush");
      store.setCursor(0, 0);

      press("a");
      press("#");
      press(" ");

      expect(layerCharAt(0, 0)).toBe("");
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
    });

    it("keeps a bare key from reaching the canvas's entry field", () => {
      const { store } = setup();
      store.setTool("brush");

      // fireEvent returns false when preventDefault was called.
      expect(press("a")).toBe(false);
    });

    it("leaves Backspace and Delete alone when nothing is selected", () => {
      const { store } = setup();
      store.setCursor(1, 0);
      store.typeText("AB");
      store.setTool("brush");
      store.setCursor(2, 0);

      press("Backspace");
      press("Delete");

      expect(layerCharAt(1, 0)).toBe("A");
      expect(layerCharAt(2, 0)).toBe("B");
      expect(store.getState().cursor).toMatchObject({ x: 2, y: 0 });
    });

    it("clears the selection on E", () => {
      const { store } = setup();
      store.setCursor(1, 0);
      store.typeText("AB");
      store.setTool("brush");
      store.selectAll();

      press("e");

      expect(layerCharAt(1, 0)).toBe("");
      expect(layerCharAt(2, 0)).toBe("");
      expect(store.getState().selection).toBeNull();
    });

    it("loads a function key's binding into the brush instead of typing it", () => {
      const { store } = setup();
      store.setTool("line");
      store.setCursor(0, 0);
      const binding = HOTKEY_SETS[0]!.bindings[0]!;

      press("F1");

      expect(layerCharAt(0, 0)).toBe("");
      expect(store.getState().brush.char).toBe(binding);
      expect(store.getState().tool).toBe("line");
    });

    it("steps the nib size with the brackets", () => {
      const { store } = setup();
      store.setTool("brush");

      press("]");
      press("]");
      expect(store.getState().nib.size).toBe(3);

      press("[");
      expect(store.getState().nib.size).toBe(2);
    });

    it("steps the reference image's scale with the brackets under the Reference tool", () => {
      const { store } = setup();
      store.setReferenceImage("data:image/png;base64,AAAA", 100, 100, 0.5);
      const aspect = cellAspect(store.getState().plate.font);
      const box = referenceBox(store.getState().plate);
      store.setReferenceScale(52, aspect);
      const nib = store.getState().nib.size;

      press("]");
      press("]");
      expect(referenceScale(store.getState().plate.reference!, box, aspect)).toBeCloseTo(60);
      press("[");
      expect(referenceScale(store.getState().plate.reference!, box, aspect)).toBeCloseTo(55);
      expect(store.getState().nib.size).toBe(nib);
    });

    it("stops the nib size at each end", () => {
      const { store } = setup();
      store.setTool("brush");

      press("[");
      expect(store.getState().nib.size).toBe(1);

      store.setNibSize(16);
      press("]");
      expect(store.getState().nib.size).toBe(16);
    });

    it("leaves the nib alone under a tool that has none", () => {
      const { store } = setup();
      store.setTool("fill");

      press("]");

      expect(store.getState().nib.size).toBe(1);
    });

    it("swaps the colours on X and resets them on D", () => {
      const { store } = setup();
      store.setTool("brush");
      store.set({ brush: { ...store.getState().brush, fg: 3, bg: 5 } });

      press("x");
      expect(store.getState().brush).toMatchObject({ fg: 5, bg: 3 });

      press("d");
      expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
    });

    it("says why X cannot swap onto a transparent foreground", () => {
      const { store } = setup();
      store.setTool("brush");
      store.resetBrushColors();

      press("x");

      expect(store.getState().brush).toMatchObject({ fg: COLOR_DEFAULT, bg: COLOR_INHERIT });
      expect(store.getState().message).toMatch(/Cannot swap/);
    });

    it.each(["select", "lasso"] as const)("picks the paste mode on T, O and U under %s", (tool) => {
      const { store } = setup();
      store.setTool(tool);

      press("o");
      expect(store.getState().prefs.pasteMode).toBe("over");
      press("U");
      expect(store.getState().prefs.pasteMode).toBe("under");
      press("t");
      expect(store.getState().prefs.pasteMode).toBe("transparent");
    });

    it("sets a held paste down in the mode picked while it was held", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      store.typeText("A");
      const { width, height } = store.getState().plate;
      store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 1 }, width, height));
      store.copy();
      store.setSelection(null);
      store.setCursor(5, 0);
      store.typeText("B");

      // The block is the A and a blank, landing with the blank on the B:
      // only Over writes it.
      store.paste({ x: 4, y: 0 });
      press("o");
      press("Enter");

      expect(layerCharAt(4, 0)).toBe("A");
      expect(layerCharAt(5, 0)).toBe("");
    });

    it("leaves the paste mode alone under a tool that does not paste", () => {
      const { store } = setup();
      store.setTool("brush");

      press("o");

      expect(store.getState().prefs.pasteMode).toBe("transparent");
    });
  });

  describe("in the Text tool", () => {
    it("types the brackets, X, D and O rather than acting on them", () => {
      const { store } = setup();
      store.set({ brush: { ...store.getState().brush, fg: 3, bg: 5 } });
      store.setCursor(0, 0);

      press("]");
      press("x");
      press("d");
      press("o");

      expect(store.getState().nib.size).toBe(1);
      expect(store.getState().brush).toMatchObject({ fg: 3, bg: 5 });
      expect(store.getState().prefs.pasteMode).toBe("transparent");
      expect(layerCharAt(0, 0)).toBe("]");
      expect(layerCharAt(1, 0)).toBe("x");
      expect(layerCharAt(2, 0)).toBe("d");
      expect(layerCharAt(3, 0)).toBe("o");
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

    it("numbers only the first eight tools", () => {
      const { store } = setup();
      store.setTool("brush");

      press("8", { ctrlKey: true });
      expect(store.getState().tool).toBe(TOOLS[NUMBERED_TOOLS - 1]!.id);
      expect(TOOLS.length).toBeGreaterThan(NUMBERED_TOOLS);
    });

    it("leaves Ctrl+9 to Fit to Window, as the View menu says", () => {
      const { store } = setup();
      store.setTool("brush");
      const before = store.getState().viewRequest.id;

      press("9", { ctrlKey: true });

      expect(store.getState().tool).toBe("brush");
      expect(store.getState().viewRequest).toMatchObject({ kind: "fit", id: before + 1 });
    });

    it("types the letter instead while the Type tool is active", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      press("e");

      expect(store.getState().tool).toBe("type");
      expect(layerCharAt(0, 0)).toBe("e");
    });

    it("picks no tool with a bare letter", () => {
      const { store } = setup();
      store.setTool("brush");

      // E was the Erase tool's letter, and H the Pan's.
      press("e");
      press("h");

      expect(store.getState().tool).toBe("brush");
    });
  });

  describe("zoom", () => {
    it("leaves the zoom keys to the browser, which zooms the page", () => {
      const { store } = setup();

      expect(press("=", { ctrlKey: true })).toBe(true);
      expect(press("-", { ctrlKey: true })).toBe(true);
      expect(press("0", { ctrlKey: true })).toBe(true);
      expect(store.getState().viewport.zoom).toBe(1);
    });

    it("zooms in, out and back to actual size on the desktop", () => {
      installDesktopBridge();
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
      const binding = HOTKEY_SETS[0]!.bindings[0]!;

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
  });

  it("chooses the layer above and below on Alt and the brackets", () => {
    const { store } = setup();
    store.addLayer();
    const [bottom, top] = store.getState().plate.layers;

    // By the key's place: on a Mac, Option and [ make a quote mark.
    press("“", { altKey: true, code: "BracketLeft" });
    expect(store.getState().plate.activeLayerId).toBe(bottom!.id);
    press("“", { altKey: true, code: "BracketLeft" });
    expect(store.getState().plate.activeLayerId).toBe(bottom!.id);

    press("‘", { altKey: true, code: "BracketRight" });
    expect(store.getState().plate.activeLayerId).toBe(top!.id);
  });

  describe("a focused button", () => {
    it("is pressed by Enter and Space rather than the canvas answering them", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      const button = screen.getByRole("button", { name: "A button" });

      expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
      expect(fireEvent.keyDown(button, { key: " " })).toBe(true);

      expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
      expect(layerCharAt(0, 0)).toBe("");
    });

    it("still lets letters through to the canvas", () => {
      const { store } = setup();
      store.setCursor(0, 0);

      fireEvent.keyDown(screen.getByRole("button", { name: "A button" }), { key: "A" });

      expect(layerCharAt(0, 0)).toBe("A");
    });

    it("hands the focus back to the canvas after a click that took it from there", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const button = screen.getByRole("button", { name: "A button" });
      entry.focus();

      fireEvent.pointerDown(button);
      button.focus();
      fireEvent.click(button, { detail: 1 });

      expect(document.activeElement).toBe(entry);
    });

    it("keeps the focus after a click when it has keys of its own", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const button = screen.getByRole("button", { name: "Keeps focus" });
      entry.focus();

      fireEvent.pointerDown(button);
      button.focus();
      fireEvent.click(button, { detail: 1 });

      expect(document.activeElement).toBe(button);
    });

    it("keeps the focus when it was pressed from the keyboard", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const button = screen.getByRole("button", { name: "A button" });
      // A press on the canvas earlier, then Tab to the button and Enter.
      entry.focus();
      fireEvent.pointerDown(entry);
      button.focus();

      fireEvent.click(button, { detail: 0 });

      expect(document.activeElement).toBe(button);
    });
  });

  describe("a focused checkbox or dropdown", () => {
    it("leaves the editor's accelerators working", () => {
      const { store } = setup();
      screen.getByRole("checkbox", { name: "A checkbox" }).focus();

      press("a", { ctrlKey: true });

      expect(store.getState().selection).not.toBeNull();
    });

    it("keeps its own bare keys when reached from the keyboard", () => {
      const { store } = setup();
      store.setCursor(0, 0);
      const checkbox = screen.getByRole("checkbox", { name: "A checkbox" });

      fireEvent.keyDown(checkbox, { key: " " });
      fireEvent.keyDown(checkbox, { key: "A" });
      fireEvent.keyDown(screen.getByRole("combobox", { name: "A dropdown" }), {
        key: "ArrowDown",
      });

      expect(layerCharAt(0, 0)).toBe("");
      expect(store.getState().cursor).toMatchObject({ x: 0, y: 0 });
    });

    it("hands the focus back to the canvas after a click that ticked it", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const checkbox = screen.getByRole("checkbox", { name: "A checkbox" });
      entry.focus();

      fireEvent.pointerDown(checkbox);
      checkbox.focus();
      fireEvent.click(checkbox, { detail: 1 });

      expect(checkbox).toBeChecked();
      expect(document.activeElement).toBe(entry);
    });

    it("hands the focus back once a dropdown opened with the pointer is changed", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const dropdown = screen.getByRole("combobox", { name: "A dropdown" });
      entry.focus();

      fireEvent.pointerDown(dropdown);
      dropdown.focus();
      fireEvent.click(dropdown, { detail: 1 });
      // Still open: the click that opens it is not the choice.
      expect(document.activeElement).toBe(dropdown);
      fireEvent.change(dropdown, { target: { value: "Two" } });

      expect(document.activeElement).toBe(entry);
    });

    it("keeps the focus when it was changed from the keyboard", () => {
      setup();
      const entry = screen.getByLabelText("Canvas entry");
      const checkbox = screen.getByRole("checkbox", { name: "A checkbox" });
      entry.focus();
      fireEvent.pointerDown(entry);
      checkbox.focus();

      fireEvent.keyDown(checkbox, { key: " " });
      fireEvent.click(checkbox, { detail: 0 });

      expect(checkbox).toBeChecked();
      expect(document.activeElement).toBe(checkbox);
    });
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

  it("leaves the cursor alone as a held Enter repeats after finishing", () => {
    const store = drafting();
    const cursor = store.getState().cursor;
    press("Enter");
    press("Enter", { repeat: true });
    press("Enter", { repeat: true });

    expect(store.getState().plate.splines).toHaveLength(1);
    expect(store.getState().cursor).toEqual(cursor);
    expect(store.getState().cursorShown).toBe(false);
  });

  it("waits on Enter for a second point, since one is not a line", () => {
    const { store } = setup();
    store.setTool("spline");
    store.startDraft({ x: 2, y: 2 });
    press("Enter");

    expect(store.getState().draft?.points).toHaveLength(1);
    expect(store.getState().plate.splines).toHaveLength(0);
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

  it("deselects a finished spline on Escape, point and all", () => {
    const store = drafting();
    store.finishDraft();
    const id = store.getState().plate.splines[0]!.id;
    store.selectSpline(id, 1);
    press("Escape");

    expect(store.getState().activeSpline).toBeNull();
    expect(store.getState().plate.splines).toHaveLength(1);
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
