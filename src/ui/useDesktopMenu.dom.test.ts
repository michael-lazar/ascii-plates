import { act, renderHook } from "@testing-library/react";
/**
 * The native menu command map.
 *
 * Every command the OS menu can send has to land somewhere, and a command
 * that quietly does nothing is invisible until someone picks it. The menu
 * template is the source of truth for what can be sent, so the two are
 * checked against each other here.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serializePlate } from "@/core/format";
import type { Grid } from "@/core/grid";
import { createPlate } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { drawAnywhere, installDesktopBridge, store } from "@/test/utils";
import { AUTOSAVE_IDLE_MS, AUTOSAVE_MAX_MS } from "@/ui/autosave";
import type { MenuActions } from "@/ui/MenuBar";
import {
  chooseTheme,
  commandMap,
  isDesktop,
  menuStateOf,
  useAutosave,
  useKeptReference,
  useMenuState,
  useRecoveredDocument,
  useSharedClipboard,
} from "@/ui/useDesktopMenu";

function stubCommands(): MenuActions {
  return {
    newDocument: vi.fn(),
    open: vi.fn(),
    openHere: vi.fn(),
    openReference: vi.fn(),
    save: vi.fn(),
    saveAs: vi.fn(),
    exportText: vi.fn(),
    exportPng: vi.fn(),
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    revert: vi.fn(),
    showCanvasSize: vi.fn(),
    showReplaceDefaults: vi.fn(),
    renameLayer: vi.fn(),
    renameDocument: vi.fn(),
    showSettings: vi.fn(),
    showAbout: vi.fn(),
  };
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

function run(command: string, actions = stubCommands()): MenuActions {
  commandMap(store, actions)[command]?.();
  return actions;
}

describe("isDesktop", () => {
  it("is false without a bridge", () => {
    expect(isDesktop()).toBe(false);
  });

  it("is true once the bridge is present", () => {
    window.asciiPlates = {} as never;
    expect(isDesktop()).toBe(true);
  });
});

describe("commandMap", () => {
  it("forwards the file commands", () => {
    for (const [command, action] of [
      ["new", "newDocument"],
      ["open", "open"],
      ["openReference", "openReference"],
      ["save", "save"],
      ["saveAs", "saveAs"],
    ] as const) {
      const actions = run(command);
      expect(actions[action]).toHaveBeenCalledOnce();
    }
  });

  it("passes the format to the text exports", () => {
    expect(run("exportTxt").exportText).toHaveBeenCalledWith("txt");
    expect(run("exportAns").exportText).toHaveBeenCalledWith("ans");
    expect(run("exportAns24").exportText).toHaveBeenCalledWith("ans24");
  });

  it.each([1, 2, 3, 4])("passes scale %i to the PNG export", (scale) => {
    expect(run(`exportPng${scale}`).exportPng).toHaveBeenCalledWith(scale);
  });

  describe("edit", () => {
    it("undoes and redoes the document", () => {
      store.setCursor(0, 0);
      store.typeText("A");

      run("undo");
      expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("");

      run("redo");
      expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("A");
    });

    it("leaves a focused text field to the browser's own undo", () => {
      const field = document.createElement("input");
      document.body.append(field);
      field.focus();
      const execCommand = vi.fn();
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: execCommand,
      });
      store.setCursor(0, 0);
      store.typeText("A");

      run("undo");

      expect(execCommand).toHaveBeenCalledWith("undo");
      // The document is untouched, because the field absorbed the command.
      expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("A");
      field.remove();
    });

    it("selects everything, and deselects", () => {
      run("selectAll");
      expect(store.getState().selection).not.toBeNull();

      run("deselect");
      expect(store.getState().selection).toBeNull();
    });

    it("inverts the selection", () => {
      run("invertSelection");
      expect(store.getState().selection).not.toBeNull();

      run("invertSelection");
      expect(store.getState().selection).toBeNull();
    });

    it("deletes the selection, else the cell at the cursor", () => {
      store.setCursor(0, 0);
      store.typeText("AB");
      store.setCursor(0, 0);

      run("delete");
      expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("");

      store.selectAll();
      run("delete");
      expect(store.getState().plate.layers[0]!.grid.chars[1]).toBe("");
    });

    it("leaves Delete alone while a text field has focus", () => {
      const field = document.createElement("input");
      document.body.append(field);
      field.focus();
      store.setCursor(0, 0);
      store.typeText("A");
      store.setCursor(0, 0);

      run("delete");

      expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("A");
      field.remove();
    });

    it.each(["transparent", "over", "under"] as const)("sets the %s paste mode", (mode) => {
      run(`paste${mode[0]!.toUpperCase()}${mode.slice(1)}`);
      expect(store.getState().prefs.pasteMode).toBe(mode);
    });
  });

  describe("document", () => {
    it("crops to the selection, and does nothing without one", () => {
      store.setFrameEnabled(false);
      const before = store.getState().plate.width;
      run("cropSelection");
      expect(store.getState().plate.width).toBe(before);

      const { width, height } = store.getState().plate;
      store.setSelection(rectSelection({ x: 0, y: 0, width: 5, height: 3 }, width, height));
      run("cropSelection");
      expect(store.getState().plate).toMatchObject({ width: 5, height: 3 });
    });

    it("lays the frame round the selection it crops to", () => {
      store.setFrameEnabled(true);
      store.setBorderStyle("single");
      const { width, height } = store.getState().plate;
      const { x, y } = store.getState().plate.frame.inset;
      store.setSelection(rectSelection({ x: 10, y: 5, width: 5, height: 3 }, width, height));
      run("cropSelection");
      expect(store.getState().plate).toMatchObject({
        width: 5 + (x + 1) * 2,
        height: 3 + (y + 1) * 2,
      });
    });

    it("crops to the content", () => {
      store.setFrameEnabled(false);
      store.setCursor(2, 1);
      store.typeText("ab");
      run("cropContent");
      expect(store.getState().plate).toMatchObject({ width: 2, height: 1 });
    });

    it("forwards Revert to Saved", () => {
      expect(run("revert").revert).toHaveBeenCalledOnce();
    });

    it("switches the frame", () => {
      run("toggleFrame");
      expect(store.getState().plate.frame.enabled).toBe(true);

      run("toggleFrame");
      expect(store.getState().plate.frame.enabled).toBe(false);
    });

    it("forwards Canvas Size", () => {
      expect(run("canvasSize").showCanvasSize).toHaveBeenCalledOnce();
    });

    it("has no border toggle or canvas invert: those are the Background's now", () => {
      const commands = commandMap(store, stubCommands());
      expect(commands.toggleBorder).toBeUndefined();
      expect(commands.invertCanvas).toBeUndefined();
    });
  });

  describe("layer", () => {
    it("moves the active layer up and down", () => {
      store.addLayer();
      const upper = store.getState().plate.activeLayerId;

      run("moveLayerDown");
      expect(store.getState().plate.layers[0]!.id).toBe(upper);
      run("moveLayerUp");
      expect(store.getState().plate.layers[1]!.id).toBe(upper);
    });

    it("works the active layer's mask", () => {
      const { width, height, activeLayerId } = store.getState().plate;
      const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;
      store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 2 }, width, height));

      run("maskFromSelection");
      expect(layer().mask).not.toBeNull();
      expect(store.getState().selection).toBeNull();
      run("invertMask");
      expect(layer().mask![0]).toBe(0);
      run("maskToSelection");
      expect(store.getState().selection).not.toBeNull();
      run("clearMask");
      expect(layer().mask).toBeNull();
    });

    it("shows and hides the active layer", () => {
      const { activeLayerId } = store.getState().plate;
      const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;
      run("toggleLayerVisible");
      expect(layer().visible).toBe(false);
      run("toggleLayerVisible");
      expect(layer().visible).toBe(true);
    });

    it("switches the active layer's mask, and only once it has one", () => {
      const { width, height, activeLayerId } = store.getState().plate;
      const layer = () => store.getState().plate.layers.find((l) => l.id === activeLayerId)!;
      run("toggleLayerMask");
      expect(layer().mask).toBeNull();

      store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 2 }, width, height));
      run("maskFromSelection");
      run("toggleLayerMask");
      expect(layer().maskEnabled).toBe(false);
      run("toggleLayerMask");
      expect(layer().maskEnabled).toBe(true);
    });

    it("asks for the layer's new name", () => {
      expect(run("renameLayer").renameLayer).toHaveBeenCalled();
    });

    it("shows and hides the Background", () => {
      run("toggleBackground");
      expect(store.getState().plate.backgroundVisible).toBe(false);
      run("toggleBackground");
      expect(store.getState().plate.backgroundVisible).toBe(true);
    });

    it("adds, duplicates, merges and deletes", () => {
      run("newLayer");
      expect(store.getState().plate.layers).toHaveLength(2);

      run("duplicateLayer");
      expect(store.getState().plate.layers).toHaveLength(3);

      run("mergeDown");
      expect(store.getState().plate.layers).toHaveLength(2);

      run("deleteLayer");
      expect(store.getState().plate.layers).toHaveLength(1);
    });
  });

  describe("view", () => {
    it("zooms in, out and back", () => {
      run("zoomIn");
      expect(store.getState().viewport.zoom).toBeCloseTo(1.25);

      run("zoomOut");
      expect(store.getState().viewport.zoom).toBeCloseTo(1);

      run("zoomIn");
      run("zoomReset");
      expect(store.getState().viewport.zoom).toBe(1);
    });

    it("asks the canvas to fit", () => {
      const before = store.getState().viewRequest.id;

      run("zoomFit");

      expect(store.getState().viewRequest.id).toBe(before + 1);
    });

    it("toggles the grid and the guides", () => {
      run("toggleGrid");
      expect(store.getState().prefs.showGrid).toBe(true);

      run("toggleGuides");
      expect(store.getState().prefs.showGuides).toBe(true);

      run("toggleMask");
      expect(store.getState().prefs.showMask).toBe(false);
    });

    it("switches the canvas view", () => {
      run("viewPlaintext");
      expect(store.getState().prefs.canvasView).toBe("plaintext");

      run("viewGrayscale");
      expect(store.getState().prefs.canvasView).toBe("grayscale");

      run("viewColor");
      expect(store.getState().prefs.canvasView).toBe("color");

      run("nextCanvasView");
      expect(store.getState().prefs.canvasView).toBe("grayscale");
    });

    it("sets the appearance, and turns to the other of the one showing", () => {
      run("appearanceDark");
      expect(store.getState().prefs.appearance).toBe("dark");

      run("appearanceSystem");
      expect(store.getState().prefs.appearance).toBe("system");

      document.documentElement.dataset.appearance = "dark";
      run("nextAppearance");
      expect(store.getState().prefs.appearance).toBe("light");
      delete document.documentElement.dataset.appearance;
    });

    it("sets the canvas backdrop", () => {
      run("backdropDark");
      expect(store.getState().prefs.backdrop).toBe("dark");

      run("backdropPaper");
      expect(store.getState().prefs.backdrop).toBe("paper");
    });
  });

  it("forwards the help command", () => {
    expect(run("showAbout").showAbout).toHaveBeenCalledOnce();
  });
});

describe("document", () => {
  it("opens the Font Browser", () => {
    run("showFonts");
    expect(store.getState().fontsOpen).toBe(true);
  });
});

describe("colors", () => {
  it("opens the Theme Editor", () => {
    run("showThemes");
    expect(store.getState().themesOpen).toBe(true);
  });

  it("puts the chosen theme in the document", () => {
    chooseTheme(store, "vga");
    expect(store.getState().plate.themeId).toBe("vga");
  });

  it("tells the menu the themes, labelled as the panel labels them", () => {
    store.setTheme("vga");
    store.setPaletteColor(1, "#123456");
    const state = menuStateOf(store);
    expect(state.themeId).toBe("vga");
    expect(state.builtInThemes.find((t) => t.id === "vga")!.label).toBe("VGA · edited");
    expect(state.builtInThemes.find((t) => t.id === "ink")!.label).toBe("Ink");
    expect(state.missingTheme).toBeNull();
  });
});

describe("useMenuState", () => {
  it("keeps Undo and Redo on while a text field has the focus, for its own typing", () => {
    const host = installDesktopBridge();
    renderHook(() => useMenuState(store));
    expect(host.menuStates.at(-1)).toMatchObject({ canUndo: false, canRedo: false });

    const field = document.createElement("input");
    document.body.appendChild(field);
    act(() => {
      field.focus();
    });
    expect(host.menuStates.at(-1)).toMatchObject({ canUndo: true, canRedo: true });

    act(() => {
      field.blur();
    });
    expect(host.menuStates.at(-1)).toMatchObject({ canUndo: false, canRedo: false });
    field.remove();
  });

  it("tells the host which switches are on, and again when one changes", () => {
    const host = installDesktopBridge();
    renderHook(() => useMenuState(store));

    expect(host.menuStates.at(-1)).toMatchObject({
      showGrid: false,
      showGuides: false,
      pasteMode: "transparent",
      backgroundVisible: true,
      canRevert: false,
    });

    act(() => {
      store.toggleGrid();
      store.setPasteMode("over");
    });
    expect(host.menuStates.at(-1)).toMatchObject({
      showGrid: true,
      pasteMode: "over",
    });
  });

  it("says nothing to the host for a change the menu does not show", () => {
    const host = installDesktopBridge();
    renderHook(() => useMenuState(store));
    const sent = host.menuStates.length;

    act(() => {
      store.setCursor(3, 3);
    });

    expect(host.menuStates).toHaveLength(sent);
  });

  it("offers Revert once there is a saved file with changes", () => {
    const host = installDesktopBridge();
    renderHook(() => useMenuState(store));

    act(() => {
      store.set({ filePath: "/tmp/a.plate", dirty: true });
    });

    expect(host.menuStates.at(-1)?.canRevert).toBe(true);
  });
});

describe("useSharedClipboard", () => {
  /** A bridge that records what this window shares and can hand it another window's copy. */
  function clipboardHost() {
    const shared: Grid[] = [];
    let deliver: (grid: Grid) => void = () => {};
    installDesktopBridge({
      shareClipboard: (grid: Grid) => {
        shared.push(grid);
      },
      onClipboard: (handler: (grid: Grid) => void) => {
        deliver = handler;
        return () => {};
      },
    });
    return { shared, receive: (grid: Grid) => act(() => deliver(grid)) };
  }

  it("passes on what this window copies, colours and all", () => {
    const host = clipboardHost();
    renderHook(() => useSharedClipboard(store));
    store.setCursor(0, 0);
    store.typeText("ab");
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 1 }, width, height));

    act(() => {
      store.copy();
    });

    expect(host.shared).toHaveLength(1);
    expect(host.shared[0]).toBe(store.getState().clipboard);
  });

  it("puts another window's copy on this one, without sending it back", () => {
    const host = clipboardHost();
    renderHook(() => useSharedClipboard(store));
    store.setCursor(0, 0);
    store.typeText("xy");
    const { width, height } = store.getState().plate;
    store.setSelection(rectSelection({ x: 0, y: 0, width: 2, height: 1 }, width, height));
    act(() => {
      store.copy();
    });
    const theirs = store.getState().clipboard!;
    act(() => {
      store.set({ clipboard: null });
    });
    host.shared.length = 0;

    host.receive(theirs);

    expect(store.getState().clipboard).toBe(theirs);
    expect(host.shared).toEqual([]);
  });
});

describe("useKeptReference", () => {
  const SRC = "data:image/png;base64,iVBORw0KGgo=";
  const KEPT = `sha256-${"c".repeat(64)}.png`;

  it("keeps a picture set from a file, and carries it by name from then on", async () => {
    const kept: Array<{ bytes: Uint8Array; type: string }> = [];
    installDesktopBridge({
      keepReference: async (bytes: Uint8Array, type: string) => {
        kept.push({ bytes, type });
        return KEPT;
      },
    });
    renderHook(() => useKeptReference(store));

    await act(async () => {
      store.setReferenceImage(SRC, 10, 10, 0.5);
    });
    await vi.waitFor(() => expect(store.getState().plate.reference?.src).toBe(KEPT));

    expect(kept).toHaveLength(1);
    expect(kept[0]!.type).toBe("image/png");
    expect([...kept[0]!.bytes]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it("leaves a plate just opened clean when it takes the name", async () => {
    installDesktopBridge({ keepReference: async () => KEPT });
    store.setReferenceImage(SRC, 10, 10, 0.5);
    store.markSaved("old.plate", "/tmp/old.plate");
    renderHook(() => useKeptReference(store));

    await vi.waitFor(() => expect(store.getState().plate.reference?.src).toBe(KEPT));
    expect(store.getState().dirty).toBe(false);
  });

  it("leaves the picture carried whole when it cannot be kept, and does not try again", async () => {
    const keep = vi.fn(async () => {
      throw new Error("disk full");
    });
    installDesktopBridge({ keepReference: keep });
    renderHook(() => useKeptReference(store));

    await act(async () => {
      store.setReferenceImage(SRC, 10, 10, 0.5);
    });
    await vi.waitFor(() => expect(keep).toHaveBeenCalledOnce());
    act(() => {
      store.setReferenceOpacity(0.7);
    });

    expect(store.getState().plate.reference?.src).toBe(SRC);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("does nothing in the browser, which has no folder", () => {
    renderHook(() => useKeptReference(store));
    store.setReferenceImage(SRC, 10, 10, 0.5);
    expect(store.getState().plate.reference?.src).toBe(SRC);
  });
});

describe("Show Reference Images in Finder", () => {
  it("asks the host to show the folder", () => {
    const showReferences = vi.fn();
    installDesktopBridge({ showReferences });
    run("showReferenceImages");
    expect(showReferences).toHaveBeenCalledOnce();
  });
});

describe("useAutosave", () => {
  type Entry = { fileName: string; filePath: string | null; plate: string };

  function autosaveHost(): Entry[] {
    const written: Entry[] = [];
    installDesktopBridge({
      writeRecovery: (entry: Entry) => {
        written.push(entry);
      },
    });
    return written;
  }

  function edit(text = "a") {
    act(() => {
      store.setCursor(0, 0);
      store.typeText(text);
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes a copy a moment after editing stops", () => {
    const written = autosaveHost();
    renderHook(() => useAutosave(store));
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS - 1);
    expect(written).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(written).toHaveLength(1);
    expect(written[0]!.plate).toBe(serializePlate(store.getState().plate));
    expect(written[0]!.fileName).toBe(store.getState().fileName);
  });

  it("writes at least every half minute while the changes keep coming", () => {
    const written = autosaveHost();
    renderHook(() => useAutosave(store));
    for (let elapsed = 0; elapsed < AUTOSAVE_MAX_MS; elapsed += AUTOSAVE_IDLE_MS / 2) {
      edit(String.fromCharCode(97 + ((elapsed / 1000) % 26)));
      vi.advanceTimersByTime(AUTOSAVE_IDLE_MS / 2);
    }
    expect(written).toHaveLength(1);
  });

  it("writes nothing for a document without changes", () => {
    const written = autosaveHost();
    renderHook(() => useAutosave(store));
    act(() => {
      store.setTool("pan");
    });
    vi.advanceTimersByTime(AUTOSAVE_MAX_MS);
    expect(written).toEqual([]);
  });

  it("does not write the same changes twice", () => {
    const written = autosaveHost();
    renderHook(() => useAutosave(store));
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    act(() => {
      store.setMessage("Something else");
    });
    vi.advanceTimersByTime(AUTOSAVE_MAX_MS);
    expect(written).toHaveLength(1);
  });

  it("drops a pending copy once the document is saved", () => {
    const written = autosaveHost();
    renderHook(() => useAutosave(store));
    edit();
    act(() => {
      store.markSaved("a.plate", "/tmp/a.plate");
    });
    vi.advanceTimersByTime(AUTOSAVE_MAX_MS);
    expect(written).toEqual([]);
  });

  describe("on a large plate", () => {
    // Each look at the clock a few milliseconds on, so a slice holds only
    // a step or two and the copy takes many of them.
    beforeEach(() => {
      let now = 0;
      vi.spyOn(performance, "now").mockImplementation(() => (now += 3));
      act(() => {
        store.newDocument(1000, 100);
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("writes the copy a slice at a time, with the editor free between", () => {
      const written = autosaveHost();
      renderHook(() => useAutosave(store));
      edit();
      vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
      expect(written).toHaveLength(0);
      vi.runOnlyPendingTimers();
      expect(written).toHaveLength(0);
      vi.runAllTimers();
      expect(written).toHaveLength(1);
      expect(written[0]!.plate).toBe(serializePlate(store.getState().plate));
    });

    it("drops a copy the plate changed under, and writes the plate as it is now", () => {
      const written = autosaveHost();
      renderHook(() => useAutosave(store));
      edit("a");
      vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
      vi.runOnlyPendingTimers();
      edit("b");
      vi.runAllTimers();
      expect(written).toHaveLength(1);
      expect(written[0]!.plate).toBe(serializePlate(store.getState().plate));
    });

    it("writes the half-minute copy in one go, when editing never pauses", () => {
      const written = autosaveHost();
      renderHook(() => useAutosave(store));
      for (let elapsed = 0; elapsed < AUTOSAVE_MAX_MS; elapsed += AUTOSAVE_IDLE_MS / 2) {
        edit(String.fromCharCode(97 + ((elapsed / 1000) % 26)));
        vi.advanceTimersByTime(AUTOSAVE_IDLE_MS / 2);
      }
      expect(written).toHaveLength(1);
    });
  });

  it("writes nothing in the browser", () => {
    renderHook(() => useAutosave(store));
    edit();
    expect(() => vi.advanceTimersByTime(AUTOSAVE_MAX_MS)).not.toThrow();
  });
});

describe("useRecoveredDocument", () => {
  function recoverHost() {
    let deliver: (document: {
      fileName: string;
      filePath: string | null;
      contents: string;
      crashed: boolean;
    }) => void = () => {};
    const abandon = vi.fn();
    installDesktopBridge({
      onRecover: (handler) => {
        deliver = handler;
        return () => {};
      },
      abandonRecovery: abandon,
    });
    renderHook(() => useRecoveredDocument(store));
    return { deliver: (d: Parameters<typeof deliver>[0]) => act(() => deliver(d)), abandon };
  }

  it("shows the recovered changes, still unsaved, under their file's name", () => {
    const host = recoverHost();
    const plate = createPlate(12, 3);
    host.deliver({
      fileName: "harbor.plate",
      filePath: "/Users/me/Desktop/harbor.plate",
      contents: serializePlate(plate),
      crashed: false,
    });
    const state = store.getState();
    expect(state.plate.width).toBe(12);
    expect(state.fileName).toBe("harbor.plate");
    expect(state.filePath).toBe("/Users/me/Desktop/harbor.plate");
    expect(state.dirty).toBe(true);
    expect(state.message).toBe("Recovered unsaved changes to harbor.plate");
    expect(host.abandon).not.toHaveBeenCalled();
  });

  it("says so when it is the window's page that crashed", () => {
    const host = recoverHost();
    host.deliver({
      fileName: "Untitled",
      filePath: null,
      contents: serializePlate(createPlate(4, 4)),
      crashed: true,
    });
    expect(store.getState().message).toBe(
      "The window stopped responding and was reopened. Recovered unsaved changes to Untitled",
    );
  });

  it("hands back a copy it cannot read, and says so", () => {
    const host = recoverHost();
    host.deliver({ fileName: "harbor.plate", filePath: null, contents: "{ half", crashed: false });
    expect(host.abandon).toHaveBeenCalledOnce();
    expect(store.getState().message).toBe(
      "Could not recover harbor.plate. Its recovery copy is damaged or from a newer version.",
    );
    expect(store.getState().dirty).toBe(false);
  });
});
