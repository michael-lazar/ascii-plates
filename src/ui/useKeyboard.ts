/**
 * Global key handling.
 *
 * In the Text tool, typing goes to the canvas whenever focus is not in a
 * text field, so the editor behaves like a terminal: click a cell and
 * start typing. Under every other tool nothing is written at the cursor,
 * and a few bare keys are the tool's own: X and D swap and reset the
 * colours, the brackets step the nib, and T, O and U pick the paste mode. Shortcuts are matched before
 * any of that, and anything a text field should see is left alone.
 *
 * A focused button keeps Enter and Space, which press it, and Tab moves
 * the focus on from everywhere, the canvas included. A click on a button does not
 * take the focus from the canvas, so typing carries on where it was going.
 */

import { useEffect } from "react";
import { COLOR_INHERIT } from "@/core/colors";
import { hotkeyIndex } from "@/core/hotkeys";
import type { PasteMode } from "@/core/paint";
import { layerIndex } from "@/core/plate";
import { REFERENCE_SCALE_STEP, referenceBox, referenceScale } from "@/core/reference";
import { cancelDrag, commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import {
  ATTRS,
  draftCanFinish,
  NUMBERED_TOOLS,
  PASTE_MODE_KEYS,
  pastes,
  TOOLS,
  typesText,
  usesNib,
} from "@/state/types";
import { currentAppearance } from "@/ui/appearanceChange";
import {
  CLICK_FOCUS_ATTR,
  controlTakesKey,
  dialogOpen,
  focusCanvas,
  isCanvasEntry,
  isFormControl,
  isPressable,
  isTextEntry,
} from "@/ui/dom";
import { snapStep } from "@/ui/NumberField";
import { cellAspect } from "@/ui/reference";
import { webPress } from "@/ui/webKeys";

export interface KeyboardActions {
  save: () => void;
  saveAs: () => void;
  open: () => void;
  openHere: () => void;
  newDocument: () => void;
  exportPng: () => void;
  copyToSystem: () => void;
  cutToSystem: () => void;
  pasteFromSystem: () => void;
  /** Paste this text from the clipboard, as a paste event carries it. */
  pasteText: (text: string) => void;
  showSettings: () => void;
}

/**
 * True when a key event carries a character the canvas should type.
 * Modifier combinations and named keys are not characters.
 */
function isTypedCharacter(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  // Named keys ("Enter", "ArrowLeft") are longer than one code unit; a typed
  // character is one code point, which may be a surrogate pair.
  return [...event.key].length === 1;
}

/**
 * The bare keys a tool other than Text answers to, as they are in every
 * paint program. Any other key means nothing outside the Text tool.
 */
function toolKey(store: EditorStore, key: string): void {
  const state = store.getState();
  if ((key === "[" || key === "]") && usesNib(state.tool, state.shapeStyle)) {
    store.setNibSize(state.nib.size + (key === "[" ? -1 : 1));
    return;
  }
  // Under the Reference tool they step the picture's scale instead, as the
  // options bar's buttons do: by 5, onto a multiple of 5, from the whole
  // number the bar shows.
  if ((key === "[" || key === "]") && state.tool === "reference" && state.plate.reference) {
    const aspect = cellAspect(state.plate.font);
    const box = referenceBox(state.plate);
    const shown = Math.round(referenceScale(state.plate.reference, box, aspect));
    const next = snapStep(shown, key === "[" ? -1 : 1, REFERENCE_SCALE_STEP);
    store.setReferenceScale(Math.max(REFERENCE_SCALE_STEP, next), aspect);
    return;
  }
  // Where the mode shows on the options bar, which includes a paste held
  // waiting for Enter: the preview follows, so the three can be compared
  // in place before the block is set down.
  const mode = pastes(state.tool) ? pasteModeFor(key) : null;
  if (mode) {
    store.setPasteMode(mode);
    return;
  }
  const letter = key.toLowerCase();
  // E for the eraser, as in most paint programs: with cells selected it
  // clears them, as Delete does.
  if (letter === "e") {
    if (state.selection) store.deleteSelection();
    return;
  }
  if (letter === "x") {
    // Said, because the key cannot be greyed out the way the Colors
    // panel's Swap is.
    if (state.brush.bg === COLOR_INHERIT) {
      store.setMessage("Cannot swap. The foreground cannot be transparent.");
    } else store.swapBrushColors();
    return;
  }
  if (letter === "d") store.resetBrushColors();
}

/** The paste mode a bare key picks, if it picks one. */
function pasteModeFor(key: string): PasteMode | null {
  const upper = key.toUpperCase();
  for (const [mode, modeKey] of Object.entries(PASTE_MODE_KEYS)) {
    if (modeKey === upper) return mode as PasteMode;
  }
  return null;
}

/** Which way each arrow key goes, in cells across and down. */
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * How far Alt and an arrow nudge the reference image, in cells.
 *
 * A fraction of a cell rather than a pixel: the picture's place is kept
 * in cells, and a pixel is a different fraction of one at every zoom.
 */
const REFERENCE_FINE_STEP = 0.1;

/**
 * What Delete and Backspace do under the Spline tool.
 *
 * The same thing, which is not a convenience: on a Mac keyboard the key
 * labelled Delete is the one that sends Backspace, and forward delete is
 * Fn and that key. A tool whose only destructive key was the one most
 * keyboards do not have is a tool nothing can be deleted in.
 *
 * Mid-path it takes back the point just placed. Otherwise it removes
 * whatever is selected: the point, or the whole guide when the guide was
 * taken hold of by its curve rather than by one of its handles.
 */
function removeFromSpline(store: EditorStore): void {
  const state = store.getState();
  if (state.draft) {
    store.popDraftPoint();
    return;
  }
  const target = store.targetSpline();
  if (!target) return;
  const point = state.activeSpline?.point;
  if (point === null || point === undefined) store.deleteSpline(target.id);
  else store.deleteSplinePoint(target.id, point);
}

/**
 * Where Cmd and an arrow take the cursor: the row's ends across, and down
 * the plate to the start of the first row or the end of the last.
 */
function jumpCursor(store: EditorStore, key: string): void {
  const { cursor, plate } = store.getState();
  if (key === "ArrowLeft") store.moveCursorTo(0, cursor.y);
  else if (key === "ArrowRight") store.moveCursorTo(plate.width - 1, cursor.y);
  else if (key === "ArrowUp") store.moveCursorTo(0, 0);
  else store.moveCursorTo(plate.width - 1, plate.height - 1);
}

/** How far Shift and an arrow carry a held block. */
const SHIFT_NUDGE = 10;

export function useKeyboard(store: EditorStore, actions: KeyboardActions): void {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (isTextEntry(event.target) || dialogOpen()) return;
      // An input method or a dead key is composing a character: its keys
      // -- Enter to choose, the arrows to move between candidates,
      // Backspace -- are its own until it finishes. 229 is what a browser
      // reports for a key the input method took.
      if (event.isComposing || event.keyCode === 229) return;
      // Pressed by the control that has the focus, as in any window.
      if ((event.key === "Enter" || event.key === " ") && isPressable(event.target)) return;
      // A checkbox, slider or dropdown reached with Tab keeps its own
      // keys; with Cmd or Ctrl a key is still the editor's.
      if (controlTakesKey(event.target, event)) return;

      const accel = event.metaKey || event.ctrlKey;
      const state = store.getState();

      if (accel) {
        // In a browser some keys are moved to Alt, and zoom is left to the
        // browser (see webKeys.ts). A moved key reads as the one it stands
        // for, with the Alt it was moved by spent.
        const web = webPress(event);
        if (web === "browser") return;
        const key = web ? web.key : event.key.toLowerCase();
        const alt = web ? false : event.altKey;

        // The other of light and dark. By the key's place, since on a Mac
        // Option and Shift turn D into another letter. Before Cmd+D, which
        // a Ctrl+Alt+Shift+D would otherwise reach as d.
        if (alt && event.shiftKey && event.code === "KeyD") {
          event.preventDefault();
          store.nextAppearance(currentAppearance());
          return;
        }

        // Tools are always reachable by number, because in the Type tool
        // every bare letter is a character rather than a shortcut.
        const toolNumber = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
        if (toolNumber >= 0 && toolNumber < NUMBERED_TOOLS) {
          event.preventDefault();
          store.chooseTool(TOOLS[toolNumber]!.id);
          return;
        }

        // Before the clipboard: Cmd+X cuts, and only with Shift is it
        // strikethrough. Cmd+V pastes, and nothing is on V with Shift,
        // which every other program spends on a paste of some kind.
        const style = ATTRS.find((def) => def.key === key && def.shift === event.shiftKey);
        if (style) {
          event.preventDefault();
          store.toggleAttr(style);
          return;
        }

        switch (key) {
          case "z":
            event.preventDefault();
            if (event.shiftKey) store.redo();
            else store.undo();
            return;
          case "y":
            event.preventDefault();
            store.redo();
            return;
          case "a":
            event.preventDefault();
            store.selectAll();
            return;
          // Shift+Cmd+D, where Photoshop has Reselect. Cmd+D alone is
          // nothing here: Esc and a click off the selection deselect.
          case "d":
            if (!event.shiftKey) return;
            event.preventDefault();
            store.reselect();
            return;
          // Shift+Cmd+I, where Photoshop has it. Cmd+I alone is italic.
          case "i":
            if (!event.shiftKey) return;
            event.preventDefault();
            store.invertSelection();
            return;
          case "c":
            event.preventDefault();
            actions.copyToSystem();
            return;
          case "x":
            event.preventDefault();
            actions.cutToSystem();
            return;
          // Left to the browser, which answers it with a paste event that
          // carries the clipboard, handled below. Reading the clipboard
          // instead would have the browser ask for permission first.
          case "v":
            return;
          case "s":
            event.preventDefault();
            if (event.shiftKey) actions.saveAs();
            else actions.save();
            return;
          // With Option, Open in Current Window. On a Mac, Option turns the
          // key into another letter, and the menu's shortcut takes it.
          case "o":
            event.preventDefault();
            if (alt) actions.openHere();
            else actions.open();
            return;
          case ",":
            event.preventDefault();
            actions.showSettings();
            return;
          case "n":
            event.preventDefault();
            if (event.shiftKey) store.addLayer();
            else actions.newDocument();
            return;
          // Merge Down where Photoshop, Krita and Aseprite all have it, and
          // export beside it on Shift, where Figma has it.
          case "e":
            event.preventDefault();
            if (event.shiftKey) actions.exportPng();
            else store.mergeLayerDown(state.plate.activeLayerId);
            return;
          case "j":
            event.preventDefault();
            store.duplicateLayer(state.plate.activeLayerId);
            return;
          case "=":
          case "+":
            event.preventDefault();
            store.zoomBy(1.25);
            return;
          case "-":
            event.preventDefault();
            store.zoomBy(1 / 1.25);
            return;
          case "0":
            event.preventDefault();
            store.setZoom(1);
            return;
          case "9":
            event.preventDefault();
            store.requestFit();
            return;
          // The switches the native menu also binds, so the web build has
          // them too. With Shift, the other line on the same key: splines
          // beside the grid, ruler marks beside the guides. Shift turns the
          // key into the character above it on a US keyboard, so both are
          // listed.
          case "'":
          case '"':
            event.preventDefault();
            if (event.shiftKey) store.toggleSplines();
            else store.toggleGrid();
            return;
          case ";":
          case ":":
            event.preventDefault();
            if (event.shiftKey) store.toggleRulerMarks();
            else store.toggleGuides();
            return;
          // Beside them on the keyboard, as it is in the tool column. With
          // no picture it does nothing, as its greyed menu item does.
          case "/":
            event.preventDefault();
            store.toggleReference();
            return;
          // Photoshop's key for its mask overlay is a bare backslash, but a
          // bare key here is typed.
          case "\\":
            event.preventDefault();
            store.toggleMask();
            return;
          case "p":
            if (!event.shiftKey) return;
            event.preventDefault();
            store.togglePreview();
            return;
          case ".":
            event.preventDefault();
            store.toggleSidebar();
            return;
          // G for gray, the view it is mostly reached for.
          case "g":
            if (!event.shiftKey) return;
            event.preventDefault();
            store.nextCanvasView();
            return;
          // Layer order, on the brackets every paint program uses for it.
          case "]":
          case "[": {
            event.preventDefault();
            const id = state.plate.activeLayerId;
            const index = layerIndex(state.plate, id);
            store.moveLayer(id, key === "]" ? index + 1 : index - 1);
            return;
          }
          // The ends of the plate, as the ends of a document are in a Mac
          // text field. Home and End have no key of their own on a Mac
          // laptop, so the row's ends are here too.
          case "arrowleft":
          case "arrowright":
          case "arrowup":
          case "arrowdown":
            if (!event.metaKey) return;
            event.preventDefault();
            jumpCursor(store, event.key);
            return;
          // And as they are everywhere else, with Ctrl.
          case "home":
            event.preventDefault();
            store.moveCursorTo(0, 0);
            return;
          case "end":
            event.preventDefault();
            store.moveCursorTo(state.plate.width - 1, state.plate.height - 1);
            return;
          default:
            return;
        }
      }

      // The layer above and below, on Alt and the brackets, as in
      // Photoshop. By the key's place, since on a Mac Option turns the
      // bracket into a quote mark.
      if (event.altKey && (event.code === "BracketLeft" || event.code === "BracketRight")) {
        event.preventDefault();
        const { layers, activeLayerId } = state.plate;
        const next =
          layers[layerIndex(state.plate, activeLayerId) + (event.code === "BracketRight" ? 1 : -1)];
        if (next) store.selectLayer(next.id);
        return;
      }

      // Function keys type whatever the active set binds them to, or load
      // it into the brush outside the Text tool.
      const hotkey = hotkeyIndex(event.key);
      if (hotkey >= 0) {
        event.preventDefault();
        store.pressHotkey(hotkey);
        return;
      }

      switch (event.key) {
        case "Escape":
          event.preventDefault();
          // A held block goes back where it was lifted from, which is the
          // only way out of a move that has gone wrong: it has not landed
          // yet, so there is nothing to undo. A crop frame goes back around
          // the whole canvas, which is the same thing for a framing: it has
          // not been applied, so there is nothing to undo there either.
          if (state.floating) {
            store.cancelFloating();
            // A paste thrown away leaves nothing selected, so it goes back
            // to the Text tool as deselecting does. A lifted block goes
            // back with its selection round it, and keeps the tool.
            if (state.floating.pasted && (state.tool === "select" || state.tool === "lasso")) {
              store.setTool("type");
            }
          } else if (state.drag) cancelDrag(store);
          // A selected ruler mark is let go before anything on the canvas:
          // it was the last thing pressed, and the canvas clears it.
          else if (store.selectedRulerMark() !== null) store.selectRulerMark(null);
          // A path in hand is abandoned, because that is what this key
          // means everywhere else here: it cancels the gesture in flight.
          // Enter and a double-click are how one is finished instead.
          else if (state.draft) store.cancelDraft();
          else if (state.crop) store.resetCrop();
          // The Stamp is emptied, ready to pick up something else.
          else if (state.tool === "stamp" && state.stamp) store.clearStamp();
          // A selected spline, or a point of one, is let go, as a
          // selection is.
          else if (state.tool === "spline" && state.activeSpline) store.selectSpline(null);
          else store.clearSelection();
          return;

        case "Enter":
          // Enter is how a gesture that is waiting on it is finished, and
          // a move waiting to be committed is one of those.
          if (state.floating) {
            event.preventDefault();
            store.commitFloating();
            return;
          }
          if (commitCrop(store)) {
            event.preventDefault();
            return;
          }
          // With one point there is no line to keep yet, and Enter waits
          // for a second, as Finish does.
          if (state.draft) {
            event.preventDefault();
            if (draftCanFinish(state.draft)) store.finishDraft();
            return;
          }
          event.preventDefault();
          // A new line is the Text tool's. Under any other tool a held
          // Enter that has just finished a spline or applied a crop would
          // go on repeating, and bring the cursor out and walk it down.
          if (typesText(state.tool)) store.moveCursorTo(state.cursor.x, state.cursor.y + 1);
          return;

        case "Backspace":
          event.preventDefault();
          // This is the delete key, because on a Mac it is the one so
          // labelled: it deletes a selected ruler mark first, as Delete
          // does; under the Spline tool it removes what is selected
          // there, and with cells selected it clears them, as Delete does.
          // Otherwise, in the Text tool, it is still the key that erases a
          // cell and steps back.
          if (store.deleteSelectedRulerMark()) return;
          if (state.tool === "spline") removeFromSpline(store);
          else if (state.selection || state.floating) store.deleteSelection();
          else if (typesText(state.tool)) store.backspace();
          return;

        case "Delete":
          event.preventDefault();
          // A selected ruler mark goes first: it was the last thing
          // pressed, since a press on the canvas lets it go. Under the
          // Spline tool this is about the spline in hand. Under every other
          // tool it clears the selection, and in the Text tool the cell at
          // the cursor when nothing is selected.
          if (store.deleteSelectedRulerMark()) return;
          if (state.tool === "spline") {
            removeFromSpline(store);
            return;
          }
          if (state.selection || state.floating) store.deleteSelection();
          else if (typesText(state.tool)) store.deleteAtCursor();
          return;

        case "ArrowLeft":
        case "ArrowRight":
        case "ArrowUp":
        case "ArrowDown": {
          event.preventDefault();
          const [dx, dy] = ARROWS[event.key]!;
          // A lifted block goes with them, a cell at a time, the way the
          // move tool nudges in every other editor, or ten with Shift.
          if (state.floating) {
            const step = event.shiftKey ? SHIFT_NUDGE : 1;
            store.nudgeFloating(dx * step, dy * step);
            return;
          }
          // Under the Reference tool the arrows carry the picture: a cell
          // at a time, or a tenth of one with Alt for the last nudge into
          // line. Everywhere else they move the cursor, as they always have.
          if (state.tool === "reference" && state.plate.reference) {
            const step = event.altKey ? REFERENCE_FINE_STEP : 1;
            store.nudgeReference(dx * step, dy * step);
            return;
          }
          // Under the selection tools, with a selection up, they carry its
          // cells, lifting them first if Enter has set them down: a cell at
          // a time, or ten with Shift, as when they are held. Shift goes
          // on growing a selection it is making from the cursor.
          if (
            state.selection &&
            (state.tool === "select" || state.tool === "lasso") &&
            !(event.shiftKey && store.selectingByKeys())
          ) {
            const step = event.shiftKey ? SHIFT_NUDGE : 1;
            store.carrySelection(dx * step, dy * step);
            return;
          }
          // With Shift they select from the cursor, as in a text editor.
          if (event.shiftKey) {
            store.extendSelection(dx, dy);
            return;
          }
          store.moveCursor(dx, dy);
          return;
        }
        case "Home":
          event.preventDefault();
          store.moveCursorTo(0, state.cursor.y);
          return;
        case "End":
          event.preventDefault();
          store.moveCursorTo(state.plate.width - 1, state.cursor.y);
          return;
        default:
          break;
      }

      if (!isTypedCharacter(event)) return;

      // Prevented either way, so the key does not go on to the canvas's
      // entry field and arrive as an insertion.
      event.preventDefault();
      if (typesText(state.tool)) store.typeGrapheme(event.key);
      else toolKey(store, event.key);
    };

    window.addEventListener("keydown", handler);
    // Cmd+V, and the system's own Paste, on the canvas. A field of its
    // own, or one in a dialog, takes its paste as any field does.
    const paste = (event: ClipboardEvent) => {
      if (isTextEntry(event.target) || dialogOpen()) return;
      event.preventDefault();
      actions.pasteText(event.clipboardData?.getData("text/plain") ?? "");
    };
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("paste", paste);
    };
  }, [store, actions]);

  useEffect(() => {
    // Whether the canvas had the keyboard when the press began. Asked on
    // the way down, before the press can move the focus.
    let fromCanvas = false;
    // The same, kept for a checkbox, slider or dropdown until it changes,
    // and dropped at the first key, which makes the change the keyboard's.
    let controlFromCanvas = false;
    const down = () => {
      const active = document.activeElement;
      fromCanvas = active === null || active === document.body || isCanvasEntry(active);
      controlFromCanvas = fromCanvas;
    };
    const key = () => {
      controlFromCanvas = false;
    };
    // A checkbox, slider or dropdown set with the pointer gives the focus
    // back as a button does. On its change rather than its click: a
    // dropdown is clicked open and changes later, a slider changes when
    // the drag ends, and a checkbox's label clicks it a second time. One
    // reached with Tab and set from the keyboard keeps the focus, and its
    // own keys with it.
    const change = (event: Event) => {
      if (!controlFromCanvas) return;
      controlFromCanvas = false;
      const control = event.target;
      if (!isFormControl(control) || document.activeElement !== control) return;
      if ((control as Element).closest(`[${CLICK_FOCUS_ATTR}]`)) return;
      focusCanvas();
    };
    // After the click has done its work, a button that took the focus from
    // the canvas gives it back, as a Mac button never takes it: otherwise
    // the next Space would press Bold again instead of typing. A click that
    // opened a dialog has moved the focus into it, and that is left alone.
    const click = (event: MouseEvent) => {
      // A click from Enter or Space has no count, and is the keyboard's.
      if (!fromCanvas || event.detail === 0) return;
      fromCanvas = false;
      const active = document.activeElement;
      if (!active || !isPressable(active) || !active.contains(event.target as Node)) return;
      if (active.closest(`[${CLICK_FOCUS_ATTR}]`)) return;
      focusCanvas();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("click", click);
    window.addEventListener("change", change);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("click", click);
      window.removeEventListener("change", change);
    };
  }, []);
}
