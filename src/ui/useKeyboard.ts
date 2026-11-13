/**
 * Global key handling.
 *
 * Typing goes to the canvas whenever focus is not in a text field, so the
 * editor behaves like a terminal: click a cell and start typing. Shortcuts
 * are matched before that, and anything a text field should see is left
 * alone.
 */

import { useEffect } from "react";
import { hotkeyIndex } from "@/core/hotkeys";
import { layerIndex } from "@/core/plate";
import { cancelDrag, commitCrop } from "@/state/interactions";
import type { EditorStore } from "@/state/store";
import { STYLES, TOOLS } from "@/state/types";
import { isTextEntry } from "@/ui/dom";

export interface KeyboardActions {
  save: () => void;
  saveAs: () => void;
  open: () => void;
  newDocument: () => void;
  exportPng: () => void;
  copyToSystem: () => void;
  cutToSystem: () => void;
  pasteFromSystem: () => void;
  showShortcuts: () => void;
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

export function useKeyboard(store: EditorStore, actions: KeyboardActions): void {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return;

      const accel = event.metaKey || event.ctrlKey;
      const state = store.getState();

      if (accel) {
        const key = event.key.toLowerCase();

        // Tools are always reachable by number, because in the Type tool
        // every bare letter is a character rather than a shortcut.
        const toolNumber = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
        if (toolNumber >= 0 && toolNumber < TOOLS.length) {
          event.preventDefault();
          store.setTool(TOOLS[toolNumber]!.id);
          return;
        }

        // Before the clipboard: Cmd+X cuts, and only with Shift is it
        // strikethrough.
        const style = STYLES.find((def) => def.key === key && def.shift === event.shiftKey);
        if (style) {
          event.preventDefault();
          store.toggleStyle(style);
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
          case "d":
            event.preventDefault();
            store.clearSelection();
            return;
          case "c":
            event.preventDefault();
            actions.copyToSystem();
            return;
          case "x":
            event.preventDefault();
            actions.cutToSystem();
            return;
          case "v":
            event.preventDefault();
            actions.pasteFromSystem();
            return;
          case "s":
            event.preventDefault();
            if (event.shiftKey) actions.saveAs();
            else actions.save();
            return;
          case "o":
            event.preventDefault();
            actions.open();
            return;
          case "n":
            event.preventDefault();
            actions.newDocument();
            return;
          case "e":
            event.preventDefault();
            actions.exportPng();
            return;
          case "=":
          case "+":
            event.preventDefault();
            store.setViewport({ ...state.viewport, zoom: state.viewport.zoom * 1.25 });
            return;
          case "-":
            event.preventDefault();
            store.setViewport({ ...state.viewport, zoom: state.viewport.zoom / 1.25 });
            return;
          case "0":
            event.preventDefault();
            store.setViewport({ ...state.viewport, zoom: 1 });
            return;
          // The switches the native menu also binds, so the web build has
          // them too. Cmd+R is the browser's reload as well, which is why
          // it has to be prevented here rather than left to fall through.
          case "'":
            event.preventDefault();
            store.toggleGrid();
            return;
          case ";":
            event.preventDefault();
            store.toggleGuides();
            return;
          case "r":
            event.preventDefault();
            store.toggleRulers();
            return;
          case "p":
            if (!event.shiftKey) return;
            event.preventDefault();
            store.togglePreview();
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
          case "/":
            event.preventDefault();
            actions.showShortcuts();
            return;
          default:
            return;
        }
      }

      // Function keys type whatever the active set binds them to.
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
          if (state.floating) store.cancelFloating();
          else if (state.drag) cancelDrag(store);
          // A path in hand is abandoned, because that is what this key
          // means everywhere else here: it cancels the gesture in flight.
          // Enter and a double-click are how one is finished instead.
          else if (state.draft) store.cancelDraft();
          else if (state.crop) store.resetCrop();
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
          if (state.draft) {
            event.preventDefault();
            store.finishDraft();
            return;
          }
          event.preventDefault();
          store.setCursor(state.cursor.x, state.cursor.y + 1);
          return;

        case "Backspace":
          event.preventDefault();
          // Under the Spline tool this is the delete key, because on a
          // Mac it is the one so labelled. Everywhere else it is still
          // the key that erases a cell and steps back.
          if (state.tool === "spline") removeFromSpline(store);
          else store.backspace();
          return;

        case "Delete":
          event.preventDefault();
          // Under the Spline tool this is about the guide in hand. Under
          // every other tool it still clears cells.
          if (state.tool === "spline") {
            removeFromSpline(store);
            return;
          }
          if (state.selection) store.deleteSelection();
          else store.deleteAtCursor();
          return;

        case "ArrowLeft":
        case "ArrowRight":
        case "ArrowUp":
        case "ArrowDown": {
          event.preventDefault();
          const [dx, dy] = ARROWS[event.key]!;
          // Under the Reference tool the arrows carry the picture: a cell
          // at a time, or a tenth of one with Alt for the last nudge into
          // line. Everywhere else they move the cursor, as they always have.
          if (state.tool === "reference" && state.plate.reference) {
            const step = event.altKey ? REFERENCE_FINE_STEP : 1;
            store.nudgeReference(dx * step, dy * step);
            return;
          }
          store.moveCursor(dx, dy);
          return;
        }
        case "Home":
          event.preventDefault();
          store.setCursor(0, state.cursor.y);
          return;
        case "End":
          event.preventDefault();
          store.setCursor(state.plate.width - 1, state.cursor.y);
          return;
        case "Tab":
          event.preventDefault();
          store.moveCursor(event.shiftKey ? -4 : 4, 0);
          return;
        default:
          break;
      }

      if (!isTypedCharacter(event)) return;

      // A bare letter also picks a tool, and the brackets step the nib --
      // but only while a non-typing tool is active: once the Type tool is in
      // use every key is a character, brackets included.
      if (state.tool !== "type") {
        if (event.key === "[" || event.key === "]") {
          event.preventDefault();
          store.stepNib(event.key === "[" ? -1 : 1);
          return;
        }
        const tool = TOOLS.find((t) => t.key === event.key.toLowerCase());
        if (tool) {
          event.preventDefault();
          store.setTool(tool.id);
          return;
        }
      }

      event.preventDefault();
      store.typeGrapheme(event.key);
    };

    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [store, actions]);
}
