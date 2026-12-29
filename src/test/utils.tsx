/**
 * Shared helpers for the component suite.
 *
 * The editor store is a module-level singleton that every component reaches
 * through `useStore`, so tests have to put it back the way they found it.
 * `renderUI` does that, and returns the store alongside the usual Testing
 * Library result so a test can arrange state and then assert on it.
 */

import { act, type RenderResult, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { getCell } from "@/core/grid";
import { gridToText } from "@/core/transfer";
import { store } from "@/state/store";
import { drawableGlyphs } from "@/ui/drawableGlyphs";
import type { DesktopBridge } from "@/ui/files";
import { forgetSavedFile } from "@/ui/files";
import type { MenuState } from "../../electron/menu";

export { store };

/**
 * Put the shared store back to a just-launched state before every test,
 * with the sidebar expanded whatever Settings says, since nearly every
 * test here is of a panel docked in it.
 */
beforeEach(() => {
  window.localStorage.clear();
  store.reset();
  store.setSidebarCollapsed(false);
});

afterEach(() => {
  delete window.asciiPlates;
  Reflect.deleteProperty(window, "queryLocalFonts");
  Reflect.deleteProperty(navigator, "permissions");
  drawableGlyphs.reset();
  forgetSavedFile();
  restoreGlyphCanvas();
  store.reset();
});

/**
 * Say how the browser stands on listing fonts for this site: `prompt`
 * until it has been asked, then `granted` or `denied`. Left unset, the
 * permission cannot be looked up, as in jsdom.
 */
export function fontPermission(state: PermissionState): ReturnType<typeof vi.fn> {
  const query = vi.fn().mockResolvedValue({ state });
  Object.defineProperty(navigator, "permissions", { configurable: true, value: { query } });
  return query;
}

/** Code points no font has a glyph for, as a real machine reports them. */
const UNDRAWABLE = ["\u0E7F", "\u05FF", "\u{EFFFF}"];

const SUITE_GET_CONTEXT = HTMLCanvasElement.prototype.getContext;

export interface GlyphCanvasOptions {
  /** Characters this machine has no glyph for, beyond the unassigned ones. */
  missing?: Iterable<string>;
  /** Draw everything, including unassigned code points, as its own mark. */
  everythingDrawn?: boolean;
  /** Report a bounding box from measureText, as a real canvas does. */
  metrics?: boolean;
  /** Drawn characters whose box happens to measure exactly like the tofu's. */
  boxSized?: readonly string[];
}

/** What a test can ask the installed glyph canvas about afterwards. */
export interface GlyphCanvas {
  /** How many times the pixels were read back -- the slow part of a probe. */
  reads(): number;
}

/**
 * A canvas that can tell one character from another.
 *
 * The suite's own stub reports the same empty bitmap for everything, which
 * is exactly the case the glyph probe refuses to conclude anything from --
 * so a test about coverage has to say what this machine can draw.
 */
export function installGlyphCanvas(options: GlyphCanvasOptions = {}): GlyphCanvas {
  const missing = new Set(
    options.everythingDrawn ? [] : [...(options.missing ?? []), ...UNDRAWABLE],
  );
  let drawn = "";
  let reads = 0;
  const context = {
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    fillStyle: "#000000",
    clearRect() {},
    fillText(text: string) {
      drawn = text;
    },
    // The advance alone, as the suite's own stub reports it, unless asked
    // for the bounding box too: then a missing character measures as the
    // tofu box, a drawn one as a box of its own, and a character listed as
    // measuring like tofu gets the box's metrics while still drawing.
    measureText(text: string) {
      const metrics: Record<string, number> = { width: 9.6 };
      if (options.metrics) {
        const boxed = missing.has(text) || options.boxSized?.includes(text);
        const code = boxed ? 0 : (text.codePointAt(0) ?? 0);
        metrics.actualBoundingBoxLeft = 0;
        metrics.actualBoundingBoxRight = 8 + (code % 5);
        metrics.actualBoundingBoxAscent = 10 + (code % 3);
        metrics.actualBoundingBoxDescent = 2;
      }
      return metrics as unknown as TextMetrics;
    },
    getImageData() {
      reads++;
      // One pixel is enough: the probe hashes the alpha channel, so two
      // different alphas are two different marks.
      const alpha = missing.has(drawn) ? 7 : ((drawn.codePointAt(0) ?? 0) % 200) + 50;
      return { data: new Uint8ClampedArray([0, 0, 0, alpha]), width: 1, height: 1 };
    },
  };
  HTMLCanvasElement.prototype.getContext = (() =>
    context) as unknown as HTMLCanvasElement["getContext"];
  return { reads: () => reads };
}

/** Put the suite's own canvas stub back. */
export function restoreGlyphCanvas(): void {
  HTMLCanvasElement.prototype.getContext = SUITE_GET_CONTEXT;
}

export interface RenderUIResult extends RenderResult {
  store: typeof store;
  user: ReturnType<typeof userEvent.setup>;
}

/**
 * The store with every call wrapped in `act`.
 *
 * Components read the store through `useSyncExternalStore`, so a mutation
 * made straight from a test schedules a React update that has not been
 * flushed by the time the next assertion runs. Wrapping here keeps that
 * detail out of the tests, which would otherwise need `act` around every
 * line of arrangement.
 */
function actStore(target: typeof store): typeof store {
  return new Proxy(target, {
    get(object, property) {
      // `object` is the receiver so getters like canUndo resolve normally.
      const value = Reflect.get(object, property, object);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        let result: unknown;
        act(() => {
          result = (value as (...a: unknown[]) => unknown).apply(object, args);
        });
        return result;
      };
    },
  });
}

/** Render a component against the shared store, with user-event wired up. */
export function renderUI(ui: React.ReactElement): RenderUIResult {
  // `pointerEventsCheck` is off because jsdom reports no computed styles for
  // our stylesheet, so every control looks unclickable to the default check.
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  return { ...render(ui), store: actStore(store), user };
}

/**
 * Install a fake Electron bridge, which is what `isDesktop()` keys off.
 * Returns the recorded calls so a test can assert the host was told.
 */
export function installDesktopBridge(overrides: Partial<DesktopBridge> = {}): {
  documentStates: Array<{ fileName: string; filePath: string | null; dirty: boolean }>;
  /** Every picture of its switches the renderer sent the menu. */
  menuStates: MenuState[];
  menuHandlers: Array<(command: string) => void>;
  fileHandlers: Array<(file: { path: string; contents: string }) => void>;
  sendMenu: (command: string) => void;
  sendFile: (file: { path: string; contents: string }) => void;
} {
  const documentStates: Array<{ fileName: string; filePath: string | null; dirty: boolean }> = [];
  const menuStates: MenuState[] = [];
  const menuHandlers: Array<(command: string) => void> = [];
  const fileHandlers: Array<(file: { path: string; contents: string }) => void> = [];

  const bridge = {
    openPlate: async () => {},
    readPlate: async () => null,
    savePlate: async () => null,
    saveText: async () => null,
    saveBinary: async () => null,
    // Unanswered, nothing is thrown away. A test about the question says
    // what the person chose.
    askToSave: async () => "cancel",
    newWindow: () => {},
    shareClipboard: () => {},
    onClipboard: () => () => {},
    openDropped: async () => true,
    untitledName: "Untitled",
    confirmRevert: async () => false,
    // Unanswered, nothing too big is opened.
    confirmCut: async () => false,
    // No picture is kept, and none can be read back: a test about the
    // folder says what is in it.
    // Cancelled: no picture is picked unless a test says which.
    chooseReference: async () => null,
    keepReference: async () => {
      throw new Error("No folder in this test");
    },
    readReference: async () => null,
    showReferences: () => {},
    // Reopen documents from last session, on, as the host starts it.
    reopenDocuments: async () => true,
    setReopenDocuments: () => {},
    // Allow control from other programs, off, as the host starts it.
    agentBridge: async () => false,
    setAgentBridge: () => {},
    setAppearance: () => {},
    writeRecovery: () => {},
    abandonRecovery: () => {},
    onRecover: () => () => {},
    setDocumentState: (next: { fileName: string; filePath: string | null; dirty: boolean }) => {
      documentStates.push(next);
    },
    setMenuState: (next: MenuState) => {
      menuStates.push(next);
    },
    onMenuAccelerator: () => () => {},
    onMenu: (handler: (command: string) => void) => {
      menuHandlers.push(handler);
      return () => {
        menuHandlers.splice(menuHandlers.indexOf(handler), 1);
      };
    },
    onOpenFile: (handler: (file: { path: string; contents: string }) => void) => {
      fileHandlers.push(handler);
      return () => {
        fileHandlers.splice(fileHandlers.indexOf(handler), 1);
      };
    },
    ...overrides,
  } as unknown as DesktopBridge;

  window.asciiPlates = bridge;

  return {
    documentStates,
    menuStates,
    menuHandlers,
    fileHandlers,
    sendMenu: (command) => {
      for (const handler of [...menuHandlers]) handler(command);
    },
    sendFile: (file) => {
      for (const handler of [...fileHandlers]) handler(file);
    },
  };
}

/**
 * Turn the border off, so a test can draw anywhere on the plate.
 *
 * The border shows wherever nothing is drawn over it, so with it on a
 * test asserting on what the eye sees at a cell has to know where the
 * frame falls. Tests that are actually about the border turn it back on
 * and say so.
 */
export function drawAnywhere(): void {
  store.setBorderStyle(BORDER_NONE_ID);
  // Arranging the plate is not an edit, so the document stays clean and
  // tests about the dirty flag still start from a clean slate.
  store.set({ dirty: false });
}

/** The visible text of the plate, flattened, for asserting on what was drawn. */
export function plateText(): string[] {
  return gridToText(store.composited(), { trimTrailing: true }).split("\n");
}

/**
 * The character at one cell of the flattened plate.
 * This includes the border and the title, so it is what the eye would see.
 */
export function charAt(x: number, y: number): string {
  return getCell(store.composited(), x, y).char;
}

/**
 * The character written to the active layer at one cell.
 * Use this to assert on what an edit wrote, rather than what is composited
 * over it -- a plate with its frame on draws a border in from every side.
 */
export function layerCharAt(x: number, y: number): string {
  return getCell(store.activeLayer().grid, x, y).char;
}

/** Assert a control exists and is a button, narrowing the type for callers. */
export function expectButton(element: HTMLElement | null): HTMLButtonElement {
  expect(element).toBeInstanceOf(HTMLButtonElement);
  return element as HTMLButtonElement;
}
