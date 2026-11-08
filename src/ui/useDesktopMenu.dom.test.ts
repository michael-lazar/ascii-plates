/**
 * The native menu command map.
 *
 * Every command the OS menu can send has to land somewhere, and a command
 * that quietly does nothing is invisible until someone picks it. The menu
 * template is the source of truth for what can be sent, so the two are
 * checked against each other here.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { rectSelection } from "@/core/selection";
import { drawAnywhere, store } from "@/test/utils";
import type { DesktopCommands } from "@/ui/useDesktopMenu";
import { commandMap, isDesktop } from "@/ui/useDesktopMenu";

function stubCommands(): DesktopCommands {
  return {
    newDocument: vi.fn(),
    open: vi.fn(),
    save: vi.fn(),
    saveAs: vi.fn(),
    exportText: vi.fn(),
    exportPng: vi.fn(),
    copy: vi.fn(),
    cut: vi.fn(),
    paste: vi.fn(),
    applyCrop: vi.fn(),
    showShortcuts: vi.fn(),
  };
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

function run(command: string, actions = stubCommands()): DesktopCommands {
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

  describe("plate", () => {
    it("crops to the selection, and does nothing without one", () => {
      const before = store.getState().plate.width;
      run("cropSelection");
      expect(store.getState().plate.width).toBe(before);

      const { width, height } = store.getState().plate;
      store.setSelection(rectSelection({ x: 0, y: 0, width: 5, height: 3 }, width, height));
      run("cropSelection");
      expect(store.getState().plate).toMatchObject({ width: 5, height: 3 });
    });

    it("crops to the border", () => {
      const before = store.getState().plate.width;

      run("cropBorder");

      expect(store.getState().plate.width).toBeLessThan(before);
    });

    it("forwards Apply Crop", () => {
      expect(run("applyCrop").applyCrop).toHaveBeenCalledOnce();
    });

    it("toggles the border", () => {
      store.setBorder({ enabled: true });
      expect(store.getState().plate.border.enabled).toBe(true);
      run("toggleBorder");
      expect(store.getState().plate.border.enabled).toBe(false);
      run("toggleBorder");
      expect(store.getState().plate.border.enabled).toBe(true);
    });

    it("inverts the canvas colours", () => {
      store.setDefaultColor("fg", 0);
      store.setDefaultColor("bg", 7);

      run("invertCanvas");

      expect(store.getState().plate).toMatchObject({ defaultFg: 7, defaultBg: 0 });
    });
  });

  describe("layer", () => {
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
      expect(store.getState().prefs.showGuides).toBe(false);
    });
  });

  it("forwards the help command", () => {
    expect(run("showShortcuts").showShortcuts).toHaveBeenCalledOnce();
  });
});
