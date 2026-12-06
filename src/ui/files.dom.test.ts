/**
 * Opening, saving and exporting.
 *
 * Each operation has two paths -- the Electron bridge and the plain browser
 * fallback -- and they are easy to get subtly different, so both are
 * exercised here against the same expectations.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serializePlate } from "@/core/format";
import { activeLayer, createPlate } from "@/core/plate";
import { getTheme } from "@/core/themes";
import { gridToText } from "@/core/transfer";
import { drawAnywhere, installDesktopBridge, store } from "@/test/utils";
import {
  baseName,
  confirmDiscard,
  copyToSystem,
  documentNameOf,
  exportPng,
  exportText,
  exportTheme,
  loadPlateText,
  loadTextAsPlate,
  newDocument,
  openDroppedFile,
  openFile,
  openHostFile,
  openInCurrentWindow,
  pasteClipboardText,
  pasteFromSystem,
  renameDocument,
  restoreSavedFile,
  revertPlate,
  savePlate,
} from "@/ui/files";

const FONT = {
  family: "monospace",
  size: 12,
  letterSpacing: 0,
  lineHeight: 1.2,
  ambiguousWidth: 1 as const,
  blocks: "font" as const,
};

/**
 * Replace document.createElement.
 * Electron's types add a `webview` overload, which makes the plain
 * string signature unassignable without going through the base type.
 */
function spyOnCreateElement(implementation: (tag: string) => HTMLElement): void {
  vi.spyOn(document, "createElement").mockImplementation(
    implementation as typeof document.createElement,
  );
}

/** A valid .plate document with one known cell. */
function plateFile(): string {
  const plate = createPlate(10, 4);
  plate.layers[0]!.grid.chars[0] = "Q";
  return serializePlate(plate);
}

/** Capture anchor clicks, which is how the browser path downloads. */
function captureDownloads(): Array<{ name: string; type: string }> {
  const downloads: Array<{ name: string; type: string }> = [];
  const create = document.createElement.bind(document);
  spyOnCreateElement((tag) => {
    const element = create(tag);
    if (tag === "a") {
      vi.spyOn(element as HTMLAnchorElement, "click").mockImplementation(() => {
        downloads.push({
          name: (element as HTMLAnchorElement).download,
          type: (element as HTMLAnchorElement).href,
        });
      });
    }
    return element;
  });
  return downloads;
}

/** Leave the document with an unsaved change. */
function makeDirty(): void {
  store.setCursor(0, 0);
  store.typeText("X");
}

/** A stub system clipboard, which jsdom does not provide. */
function stubClipboard(initial = ""): { text: string; readable: boolean; writable: boolean } {
  const state = { text: initial, readable: true, writable: true };
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      readText: async () => {
        if (!state.readable) throw new Error("denied");
        return state.text;
      },
      writeText: async (next: string) => {
        if (!state.writable) throw new Error("denied");
        state.text = next;
      },
    },
  });
  return state;
}

// Art is confined to the border interior; these tests are about
// other things, so they draw on an unbordered plate.
beforeEach(() => {
  drawAnywhere();
});

describe("baseName", () => {
  it.each([
    ["/home/a/b/plate.plate", "plate.plate"],
    ["C:\\Users\\a\\plate.plate", "plate.plate"],
    ["plate.plate", "plate.plate"],
  ])("takes the last segment of %s", (input, expected) => {
    expect(baseName(input)).toBe(expected);
  });
});

describe("documentNameOf", () => {
  it("takes off the extension of a file Open reads", () => {
    expect(documentNameOf("harbor.plate")).toBe("harbor");
    expect(documentNameOf("notes.TXT")).toBe("notes");
  });

  it("keeps the rest of a name after a dot", () => {
    expect(documentNameOf("harbor v1.2")).toBe("harbor v1.2");
    expect(documentNameOf("Untitled")).toBe("Untitled");
  });
});

describe("renameDocument", () => {
  it("names the document, which downloads under the new name", async () => {
    const downloads = captureDownloads();

    renameDocument(store, "  harbor v1.2 ");
    expect(store.getState().fileName).toBe("harbor v1.2");
    expect(store.getState().message).toBe("Renamed document to harbor v1.2");
    await savePlate(store, false);

    expect(downloads.map((d) => d.name)).toEqual(["harbor v1.2.plate"]);
  });

  it("leaves the document alone when the name is the same or empty", () => {
    store.openPlate(createPlate(), "harbor.plate", null);
    renameDocument(store, "harbor");
    renameDocument(store, " ");
    expect(store.getState().fileName).toBe("harbor.plate");
    expect(store.getState().message).not.toMatch(/Renamed/);
  });
});

describe("newDocument", () => {
  it("replaces the document and says so", async () => {
    store.openPlate(createPlate(), "old.plate", "/tmp/old.plate");

    await newDocument(store);

    expect(store.getState().fileName).toBe("Untitled");
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().message).toBe("New document");
  });

  it("keeps unsaved changes when nothing has said to throw them away", async () => {
    store.openPlate(createPlate(), "old.plate", "/tmp/old.plate");
    makeDirty();

    await newDocument(store);

    expect(store.getState().fileName).toBe("old.plate");
    expect(store.getState().dirty).toBe(true);
  });

  it("opens a new window on the desktop, leaving this document alone", async () => {
    const newWindow = vi.fn();
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ newWindow, askToSave });
    makeDirty();
    const before = store.getState().plate;

    await newDocument(store);

    expect(newWindow).toHaveBeenCalledOnce();
    expect(askToSave).not.toHaveBeenCalled();
    expect(store.getState().plate).toBe(before);
  });
});

describe("confirmDiscard", () => {
  it("goes ahead without asking when there is nothing unsaved", async () => {
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ askToSave });

    expect(await confirmDiscard(store)).toBe(true);
    expect(askToSave).not.toHaveBeenCalled();
  });

  it("asks the host about the open document, and whether it has a file", async () => {
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ askToSave });
    store.openPlate(createPlate(), "harbor.plate", "/tmp/harbor.plate");
    makeDirty();

    expect(await confirmDiscard(store)).toBe(false);
    expect(askToSave).toHaveBeenCalledWith("harbor.plate", true);
  });

  it("goes ahead on Don't Save, without saving", async () => {
    const savePlate = vi.fn(async () => "/tmp/out.plate");
    installDesktopBridge({ askToSave: async () => "discard", savePlate });
    makeDirty();

    expect(await confirmDiscard(store)).toBe(true);
    expect(savePlate).not.toHaveBeenCalled();
  });

  it("saves first on Save, then goes ahead", async () => {
    installDesktopBridge({
      askToSave: async () => "save",
      savePlate: async () => "/tmp/out.plate",
    });
    makeDirty();

    expect(await confirmDiscard(store)).toBe(true);
    expect(store.getState().filePath).toBe("/tmp/out.plate");
  });

  it("stops when the save it asked for is cancelled", async () => {
    installDesktopBridge({ askToSave: async () => "save", savePlate: async () => null });
    makeDirty();

    expect(await confirmDiscard(store)).toBe(false);
  });

  it("stops in the browser when there is no dialog to ask in", async () => {
    makeDirty();

    expect(await confirmDiscard(store)).toBe(false);
  });
});

describe("loadPlateText", () => {
  it("opens a valid document", () => {
    const loaded = loadPlateText(store, plateFile(), "one.plate", "/tmp/one.plate");

    expect(loaded).toBe(true);
    expect(store.getState().fileName).toBe("one.plate");
    expect(store.getState().filePath).toBe("/tmp/one.plate");
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("Q");
  });

  it("reports a malformed document without disturbing the open one", () => {
    const before = store.getState().plate;

    const loaded = loadPlateText(store, "{ not json", "bad.plate", null);

    expect(loaded).toBe(false);
    expect(store.getState().plate).toBe(before);
    expect(store.getState().message).toBe(
      "Could not open bad.plate. It is damaged or is not an Ascii Plates document.",
    );
  });

  it("says when a document needs a newer version to open", () => {
    const newer = JSON.stringify({ ...JSON.parse(plateFile()), version: 999 });

    expect(loadPlateText(store, newer, "new.plate", null)).toBe(false);
    expect(store.getState().message).toBe(
      "Could not open new.plate. It was saved by a newer version of Ascii Plates.",
    );
  });
});

describe("loadTextAsPlate", () => {
  it("imports plain text as a plate with no frame", async () => {
    await loadTextAsPlate(store, "ab\ncde", "art.txt");

    const { plate, fileName, message } = store.getState();
    expect(fileName).toBe("art.txt");
    expect(plate.frame.enabled).toBe(false);
    expect(plate.width).toBe(3);
    expect(plate.height).toBe(2);
    expect(message).toBe("Imported art.txt");
  });

  it("detects ANSI by its escapes, whatever the file is called", async () => {
    await loadTextAsPlate(store, "\u001b[31mred\u001b[0m", "notes.txt");

    // Imported ANSI assumes the dark terminal it was drawn for.
    const { plate } = store.getState();
    expect(plate.themeId).toBe("vga");
    expect(plate.palette).toEqual(getTheme("vga").palette);
    expect(plate.defaultColors).toMatchObject(getTheme("vga").defaultColors);
    expect(store.getState().message).toBe("Imported notes.txt as ANSI");
  });

  it("lays the text out at the new plate's ambiguous width, not the open one's", async () => {
    const { prefs } = store.getState();
    store.applySettings({
      ...prefs,
      newDocument: { ...prefs.newDocument, font: { ...prefs.newDocument.font, ambiguousWidth: 2 } },
    });
    expect(store.getState().plate.font.ambiguousWidth).toBe(1);

    await loadTextAsPlate(store, "┌─┐\n│x│\n└─┘", "box.txt");
    const { plate } = store.getState();
    expect(plate.font.ambiguousWidth).toBe(2);
    expect(plate.width).toBe(6);
    expect(plate.layers[0]!.grid.chars.slice(0, 6)).toEqual([
      "┌",
      "\u0000",
      "─",
      "\u0000",
      "┐",
      "\u0000",
    ]);

    await loadTextAsPlate(store, "\u001b[31m┌─┐\u001b[0m", "box.ans");
    expect(store.getState().plate.width).toBe(6);
  });

  it("wraps an ANSI file with no newline at 80 columns", async () => {
    await loadTextAsPlate(store, `\u001b[44m${"x".repeat(100)}`, "bbs.ans");
    expect(store.getState().plate.width).toBe(80);
    expect(store.getState().plate.height).toBe(2);
  });

  it("asks before cutting text wider than a canvas, and opens it cut", async () => {
    const confirmCut = vi.fn(async () => true);
    installDesktopBridge({ confirmCut });

    await loadTextAsPlate(store, `${"x".repeat(1200)}\nshort`, "page.md");

    expect(confirmCut).toHaveBeenCalledWith("page.md", {
      width: 1200,
      height: 2,
      cutWidth: 1000,
      cutHeight: 2,
    });
    const { plate, message } = store.getState();
    expect(plate.width).toBe(1000);
    expect(message).toBe("Imported page.md. Cut to 1000 × 2 from 1200 × 2.");
  });

  it("asks about rows past the limit too", async () => {
    const confirmCut = vi.fn(async () => true);
    installDesktopBridge({ confirmCut });

    await loadTextAsPlate(store, "y\n".repeat(5200), "scroll.txt");

    expect(store.getState().plate.height).toBe(5000);
  });

  it("opens nothing when the cut is turned down", async () => {
    store.typeText("q");
    const before = store.getState().plate;

    await loadTextAsPlate(store, "x".repeat(1001), "wide.txt");

    expect(store.getState().plate).toBe(before);
    expect(store.getState().message).toBe("Did not open wide.txt");
  });
});

describe("openHostFile", () => {
  it("reads a .plate file as a document", async () => {
    await openHostFile(store, { path: "/tmp/a.plate", contents: plateFile() });

    expect(store.getState().fileName).toBe("a.plate");
    expect(store.getState().filePath).toBe("/tmp/a.plate");
  });

  it("reads anything else as imported text", async () => {
    await openHostFile(store, { path: "/tmp/a.ans", contents: "\u001b[32mhi" });

    expect(store.getState().fileName).toBe("a.ans");
    // An import has no path to save back over.
    expect(store.getState().filePath).toBeNull();
  });

  it("matches the extension regardless of case", async () => {
    await openHostFile(store, { path: "/tmp/A.PLATE", contents: plateFile() });

    expect(store.getState().filePath).toBe("/tmp/A.PLATE");
  });

  it("asks before replacing unsaved changes", async () => {
    installDesktopBridge({ askToSave: async () => "cancel" });
    makeDirty();
    const before = store.getState().plate;

    await openHostFile(store, { path: "/tmp/a.plate", contents: plateFile() });

    expect(store.getState().plate).toBe(before);
  });

  it("does not ask again when the window has already asked", async () => {
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ askToSave });
    makeDirty();

    await openHostFile(store, { path: "/tmp/a.plate", contents: plateFile(), asked: true });

    expect(askToSave).not.toHaveBeenCalled();
    expect(store.getState().fileName).toBe("a.plate");
  });
});

describe("openDroppedFile", () => {
  it("opens a dropped document", async () => {
    await openDroppedFile(store, new File([plateFile()], "drop.plate"));

    expect(store.getState().fileName).toBe("drop.plate");
  });

  it("imports dropped text", async () => {
    await openDroppedFile(store, new File(["xy"], "drop.txt"));

    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("x");
  });

  it("asks before replacing unsaved changes", async () => {
    makeDirty();

    await openDroppedFile(store, new File([plateFile()], "drop.plate"));

    expect(store.getState().fileName).not.toBe("drop.plate");
  });

  it("hands the drop to the host on the desktop, which decides the window", async () => {
    const openDropped = vi.fn(async () => true);
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ openDropped, askToSave });
    makeDirty();

    await openDroppedFile(store, new File([plateFile()], "drop.plate"));

    expect(openDropped).toHaveBeenCalledOnce();
    expect(askToSave).not.toHaveBeenCalled();
    expect(store.getState().fileName).not.toBe("drop.plate");
  });

  it("reads a drop with no path itself, asking first", async () => {
    const askToSave = vi.fn(async () => "discard" as const);
    installDesktopBridge({ openDropped: async () => false, askToSave });
    makeDirty();

    await openDroppedFile(store, new File([plateFile()], "drop.plate"));

    expect(askToSave).toHaveBeenCalledOnce();
    expect(store.getState().fileName).toBe("drop.plate");
  });

  it("asks first with Option held, then has the host open it in this window", async () => {
    const openDropped = vi.fn(async () => true);
    const askToSave = vi.fn(async () => "discard" as const);
    installDesktopBridge({ openDropped, askToSave });
    makeDirty();
    const file = new File([plateFile()], "drop.plate");

    await openDroppedFile(store, file, true);

    expect(askToSave).toHaveBeenCalledOnce();
    expect(openDropped).toHaveBeenCalledWith(file, true);
  });

  it("drops nothing with Option held when the question is cancelled", async () => {
    const openDropped = vi.fn(async () => true);
    installDesktopBridge({ openDropped, askToSave: async () => "cancel" });
    makeDirty();

    await openDroppedFile(store, new File([plateFile()], "drop.plate"), true);

    expect(openDropped).not.toHaveBeenCalled();
  });

  it("reads a drop with no path itself with Option held, asking only once", async () => {
    const askToSave = vi.fn(async () => "discard" as const);
    installDesktopBridge({ openDropped: async () => false, askToSave });
    makeDirty();

    await openDroppedFile(store, new File([plateFile()], "drop.plate"), true);

    expect(askToSave).toHaveBeenCalledOnce();
    expect(store.getState().fileName).toBe("drop.plate");
  });
});

describe("openInCurrentWindow", () => {
  it("asks about unsaved changes, then has the host show Open for this window", async () => {
    const openPlate = vi.fn(async () => {});
    const askToSave = vi.fn(async () => "discard" as const);
    installDesktopBridge({ openPlate, askToSave });
    makeDirty();

    await openInCurrentWindow(store);

    expect(askToSave).toHaveBeenCalledOnce();
    expect(openPlate).toHaveBeenCalledWith(true);
  });

  it("shows no dialog when the question is cancelled", async () => {
    const openPlate = vi.fn(async () => {});
    installDesktopBridge({ openPlate, askToSave: async () => "cancel" });
    makeDirty();

    await openInCurrentWindow(store);

    expect(openPlate).not.toHaveBeenCalled();
  });

  it("is Open in the browser, which already opens in place", async () => {
    const create = vi.spyOn(document, "createElement");
    makeDirty();

    await openInCurrentWindow(store);

    // Asked, and cancelled by default, so no file input.
    expect(create).not.toHaveBeenCalledWith("input");
  });
});

describe("openFile", () => {
  it("leaves the dialog, and where the file goes, to the host on the desktop", async () => {
    const openPlate = vi.fn(async () => {});
    const askToSave = vi.fn(async () => "cancel" as const);
    installDesktopBridge({ openPlate, askToSave });
    makeDirty();
    const before = store.getState().plate;

    await openFile(store);

    expect(openPlate).toHaveBeenCalledOnce();
    // Unsaved work is never in the way: a file only replaces an empty window.
    expect(askToSave).not.toHaveBeenCalled();
    expect(store.getState().plate).toBe(before);
  });

  it("asks about unsaved changes before showing the file input in the browser", async () => {
    const create = vi.spyOn(document, "createElement");
    makeDirty();

    await openFile(store);

    expect(create).not.toHaveBeenCalledWith("input");
    expect(store.getState().dirty).toBe(true);
  });

  it("uses a file input in the browser", async () => {
    const create = document.createElement.bind(document);
    let input: HTMLInputElement | null = null;
    spyOnCreateElement((tag) => {
      const element = create(tag);
      if (tag === "input") {
        input = element as HTMLInputElement;
        vi.spyOn(element as HTMLInputElement, "click").mockImplementation(() => {});
      }
      return element;
    });

    await openFile(store);

    expect(input).not.toBeNull();
    expect(input!.type).toBe("file");
    // Any file: what is picked is read as text, whatever it is called.
    expect(input!.accept).toBe("");
  });

  it("reads any file picked as text, but turns an image away", async () => {
    const create = document.createElement.bind(document);
    let input: HTMLInputElement | null = null;
    spyOnCreateElement((tag) => {
      const element = create(tag);
      if (tag === "input") {
        input = element as HTMLInputElement;
        vi.spyOn(element as HTMLInputElement, "click").mockImplementation(() => {});
      }
      return element;
    });
    const pick = async (file: File) => {
      await openFile(store);
      Object.defineProperty(input!, "files", { value: [file] });
      input!.dispatchEvent(new Event("change"));
    };

    await pick(new File(["<p>hi</p>"], "page.htm"));
    await vi.waitFor(() => {
      expect(store.getState().fileName).toBe("page.htm");
    });

    await pick(new File(["png"], "sketch.png", { type: "image/png" }));
    await vi.waitFor(() => {
      expect(store.getState().message).toBe("Could not open sketch.png");
    });
    expect(store.getState().fileName).toBe("page.htm");
  });
});

describe("savePlate", () => {
  it("writes through the host and records where it went", async () => {
    const saved: Array<{ contents: string; name: string; path: string | null }> = [];
    installDesktopBridge({
      savePlate: async (contents: string, name: string, path: string | null) => {
        saved.push({ contents, name, path });
        return "/tmp/out.plate";
      },
    });

    await savePlate(store, false);

    expect(saved[0]!.name).toBe("Untitled.plate");
    expect(JSON.parse(saved[0]!.contents)).toHaveProperty("layers");
    expect(store.getState().fileName).toBe("out.plate");
    expect(store.getState().filePath).toBe("/tmp/out.plate");
    expect(store.getState().dirty).toBe(false);
  });

  it("saves over the open path, and forces a dialog for Save As", async () => {
    const paths: Array<string | null> = [];
    installDesktopBridge({
      savePlate: async (_contents: string, _name: string, path: string | null) => {
        paths.push(path);
        return "/tmp/out.plate";
      },
    });
    store.openPlate(createPlate(), "out.plate", "/tmp/out.plate");

    await savePlate(store, false);
    expect(paths.at(-1)).toBe("/tmp/out.plate");

    await savePlate(store, true);
    // Save As must not offer the current path, or it would overwrite in place.
    expect(paths.at(-1)).toBeNull();
  });

  it("stays dirty when the host dialog is cancelled", async () => {
    installDesktopBridge({ savePlate: async () => null });
    store.setCursor(0, 0);
    store.typeText("X");

    await savePlate(store, false);

    expect(store.getState().dirty).toBe(true);
  });

  it("downloads in the browser", async () => {
    const downloads = captureDownloads();

    await savePlate(store, false);

    expect(downloads.map((d) => d.name)).toEqual(["Untitled.plate"]);
    expect(store.getState().dirty).toBe(false);
  });

  it("says so when the write fails, and stays dirty", async () => {
    installDesktopBridge({
      savePlate: async () => {
        throw new Error("EACCES");
      },
    });
    store.openPlate(createPlate(), "harbor.plate", "/tmp/harbor.plate");
    makeDirty();

    await savePlate(store, false);

    expect(store.getState().dirty).toBe(true);
    expect(store.getState().message).toBe(
      "Could not save harbor.plate. Use Save As to save it somewhere else.",
    );
  });
});

describe("saving in place, where the browser has file pickers", () => {
  /** A file as the File System Access API hands it over, writable in place. */
  function fakeFile(name: string, contents = "", permission: PermissionState = "granted") {
    const file = {
      kind: "file",
      name,
      contents,
      writes: 0,
      getFile: async () => new File([file.contents], name),
      createWritable: async () => ({
        write: async (data: string) => {
          file.contents = data;
          file.writes++;
        },
        close: async () => {},
      }),
      queryPermission: vi.fn(async () => permission),
      requestPermission: vi.fn(async () => "granted" as PermissionState),
    };
    return file;
  }

  function installPickers(file: ReturnType<typeof fakeFile>) {
    const showSaveFilePicker = vi.fn(async () => file);
    const showOpenFilePicker = vi.fn(async () => [file]);
    Object.assign(window, { showSaveFilePicker, showOpenFilePicker });
    return { showSaveFilePicker, showOpenFilePicker };
  }

  afterEach(() => {
    Reflect.deleteProperty(window, "showSaveFilePicker");
    Reflect.deleteProperty(window, "showOpenFilePicker");
    restoreSavedFile(null);
  });

  it("asks where the first time, then saves over the same file, and asks again for Save As", async () => {
    const file = fakeFile("harbor.plate");
    const { showSaveFilePicker } = installPickers(file);

    await savePlate(store, false);
    expect(showSaveFilePicker).toHaveBeenCalledOnce();
    expect(JSON.parse(file.contents)).toHaveProperty("layers");
    expect(store.getState().fileName).toBe("harbor.plate");
    expect(store.getState().dirty).toBe(false);

    makeDirty();
    await savePlate(store, false);
    expect(showSaveFilePicker).toHaveBeenCalledOnce();
    expect(file.writes).toBe(2);

    await savePlate(store, true);
    expect(showSaveFilePicker).toHaveBeenCalledTimes(2);
  });

  it("saves over a file chosen in Open, asking leave to write it first", async () => {
    const file = fakeFile("harbor.plate", plateFile(), "prompt");
    const { showSaveFilePicker } = installPickers(file);

    await openFile(store);
    expect(store.getState().fileName).toBe("harbor.plate");
    makeDirty();
    await savePlate(store, false);

    expect(showSaveFilePicker).not.toHaveBeenCalled();
    expect(file.requestPermission).toHaveBeenCalledWith({ mode: "readwrite" });
    expect(file.writes).toBe(1);
  });

  it("says so when the browser will not let the file be written", async () => {
    const file = fakeFile("harbor.plate", "", "prompt");
    file.requestPermission.mockResolvedValue("denied");
    installPickers(file);

    await savePlate(store, false);

    expect(file.writes).toBe(0);
    expect(store.getState().message).toBe(
      "Could not save harbor.plate. Use Save As to save it somewhere else.",
    );
  });

  it("reverts to the file as it now is", async () => {
    const file = fakeFile("harbor.plate", plateFile());
    installPickers(file);
    await openFile(store);
    const width = store.getState().plate.width;
    file.contents = serializePlate(createPlate(width + 3, 4));

    await revertPlate(store);

    expect(store.getState().plate.width).toBe(width + 3);
    expect(store.getState().message).toBe("Reverted to the saved harbor.plate");
  });

  it("asks leave to read a file kept from before a reload, then reverts to it", async () => {
    // A file taken back out of browser storage has lost the leave it was given.
    const file = fakeFile("harbor.plate", plateFile(), "prompt");
    const getFile = file.getFile;
    file.getFile = async () => {
      if (file.requestPermission.mock.calls.length === 0)
        throw new DOMException("", "NotAllowedError");
      return getFile();
    };
    store.openPlate(createPlate(), "harbor.plate", null);
    restoreSavedFile(file as unknown as FileSystemFileHandle);

    await revertPlate(store);

    expect(file.requestPermission).toHaveBeenCalledWith({ mode: "read" });
    expect(store.getState().message).toBe("Reverted to the saved harbor.plate");
  });

  it("says so when the browser will not let the file be read back", async () => {
    const file = fakeFile("harbor.plate", plateFile(), "prompt");
    file.requestPermission.mockResolvedValue("denied");
    store.openPlate(createPlate(), "harbor.plate", null);
    restoreSavedFile(file as unknown as FileSystemFileHandle);

    await revertPlate(store);

    expect(store.getState().message).toBe(
      "Could not revert. harbor.plate is missing or cannot be read.",
    );
  });

  it("lets the file go on a rename, so the next Save asks where", async () => {
    const file = fakeFile("harbor.plate", plateFile());
    const { showSaveFilePicker } = installPickers(file);
    await openFile(store);

    renameDocument(store, "boats");
    makeDirty();
    await savePlate(store, false);

    expect(showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: "boats.plate" }),
    );
  });
});

describe("revertPlate", () => {
  /** A saved document with an unsaved change on top, and a host to read it back from. */
  function editedSavedDocument(confirm: boolean) {
    const confirmRevert = vi.fn(async () => confirm);
    const readPlate = vi.fn(async (path: string) => ({ path, contents: plateFile() }));
    installDesktopBridge({ confirmRevert, readPlate });
    store.openPlate(createPlate(), "harbor.plate", "/tmp/harbor.plate");
    makeDirty();
    return { confirmRevert, readPlate };
  }

  it("asks first, and reads the file back when told to go ahead", async () => {
    const { confirmRevert } = editedSavedDocument(true);

    await revertPlate(store);

    expect(confirmRevert).toHaveBeenCalledWith("harbor.plate");
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("Q");
  });

  it("keeps the changes when the question is cancelled", async () => {
    const { readPlate } = editedSavedDocument(false);

    await revertPlate(store);

    expect(readPlate).not.toHaveBeenCalled();
    expect(store.getState().dirty).toBe(true);
  });

  it("says the file would not open rather than that it was reverted, when it is damaged", async () => {
    const { readPlate } = editedSavedDocument(true);
    readPlate.mockResolvedValue({ path: "/tmp/harbor.plate", contents: "{ damaged" });

    await revertPlate(store);

    expect(store.getState().dirty).toBe(true);
    expect(store.getState().message).toBe(
      "Could not open harbor.plate. It is damaged or is not an Ascii Plates document.",
    );
  });
});

describe("exportText", () => {
  it("exports plain text through the host", async () => {
    const written: string[] = [];
    installDesktopBridge({
      saveText: async (contents: string, name: string) => {
        written.push(contents);
        expect(name).toBe("Untitled.txt");
        return "/tmp/Untitled.txt";
      },
    });

    await exportText(store, "txt");

    expect(written[0]).not.toContain("\u001b[");
    expect(store.getState().message).toBe("Exported Untitled.txt");
  });

  it("exports ANSI with escapes", async () => {
    const written: string[] = [];
    installDesktopBridge({
      saveText: async (contents: string, name: string) => {
        written.push(contents);
        expect(name).toBe("Untitled.ans");
        return "/tmp/Untitled.ans";
      },
    });
    // A cell in a palette colour: a plate drawn only in Default exports
    // as the terminal's own colours, which is no escape at all.
    store.setBrushColor("fg", 1);
    store.setCursor(0, 0);
    store.typeText("a");

    await exportText(store, "ans");

    expect(written[0]).toContain("\u001b[");
  });

  it("exports ANSI with every colour as 24-bit, under the same extension", async () => {
    const written: string[] = [];
    installDesktopBridge({
      saveText: async (contents: string, name: string) => {
        written.push(contents);
        expect(name).toBe("Untitled.ans");
        return "/tmp/Untitled.ans";
      },
    });
    store.setBrushColor("fg", 1);
    store.setCursor(0, 0);
    store.typeText("a");

    await exportText(store, "ans24");

    expect(written[0]).toContain("\u001b[38;2;");
    expect(written[0]).not.toContain("\u001b[31");
  });

  it("downloads in the browser", async () => {
    const downloads = captureDownloads();

    await exportText(store, "txt");

    expect(downloads[0]!.name).toBe("Untitled.txt");
    expect(store.getState().message).toBe("Exported Untitled.txt");
  });

  it("says nothing when the host dialog is cancelled", async () => {
    installDesktopBridge({ saveText: async () => null });

    await exportText(store, "txt");

    expect(store.getState().message).toBe("");
  });
});

describe("exportTheme", () => {
  it("writes the palette as a Windows Terminal scheme, named after its theme", async () => {
    const written: Array<{ contents: string; name: string }> = [];
    installDesktopBridge({
      saveTheme: async (contents: string, name: string) => {
        written.push({ contents, name });
        return "/tmp/xterm.json";
      },
    });
    store.setTheme("xterm");
    store.setPaletteColor(1, "#c2452d");

    await exportTheme(store);

    expect(written[0]!.name).toBe("xterm.json");
    expect(JSON.parse(written[0]!.contents)).toMatchObject({
      name: "XTerm",
      red: "#c2452d",
      foreground: "#000000",
      background: "#ffffff",
    });
    expect(store.getState().message).toBe("Exported xterm.json");
  });

  it("downloads in the browser", async () => {
    const downloads = captureDownloads();

    await exportTheme(store);

    expect(downloads[0]!.name).toBe("ink.json");
    expect(store.getState().message).toBe("Exported ink.json");
  });

  it("says nothing when the host dialog is cancelled", async () => {
    installDesktopBridge({ saveTheme: async () => null });

    await exportTheme(store);

    expect(store.getState().message).toBe("");
  });
});

describe("exportPng", () => {
  it("reports a render failure rather than throwing", async () => {
    // jsdom has no real canvas, so the PNG encoder cannot produce a bitmap.
    // What matters is that the failure surfaces as a message.
    HTMLCanvasElement.prototype.toBlob = function toBlob(callback: BlobCallback) {
      callback(null);
    };

    await exportPng(store, FONT, 2);

    expect(store.getState().message).toBe("Could not export the PNG");
  });
});

describe("copyToSystem", () => {
  beforeEach(() => {
    store.setCursor(0, 0);
    store.typeText("AB");
    store.selectAll();
  });

  it("copies the selection to the system clipboard", async () => {
    const clipboard = stubClipboard();

    await copyToSystem(store, false);

    expect(clipboard.text).toContain("AB");
    expect(store.getState().clipboard).not.toBeNull();
  });

  it("cuts, clearing the cells it took", async () => {
    stubClipboard();

    await copyToSystem(store, true);

    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("");
  });

  it("keeps the internal copy when the system clipboard refuses", async () => {
    const clipboard = stubClipboard();
    clipboard.writable = false;

    await copyToSystem(store, false);

    expect(store.getState().clipboard).not.toBeNull();
    expect(store.getState().message).toContain("internal clipboard only");
  });

  it("copies nothing when there is no selection", async () => {
    const clipboard = stubClipboard("before");
    store.setTool("brush");
    store.clearSelection();
    store.setClipboard(null);

    await copyToSystem(store, false);

    expect(store.getState().clipboard).toBeNull();
    expect(clipboard.text).toBe("before");
    expect(store.getState().message).toBe("Nothing selected");
  });

  it("cuts nothing when there is no selection", async () => {
    const clipboard = stubClipboard("before");
    store.setTool("brush");
    store.clearSelection();
    store.setClipboard(null);
    const before = store.getState().plate;

    await copyToSystem(store, true);

    expect(store.getState().clipboard).toBeNull();
    expect(clipboard.text).toBe("before");
    expect(store.getState().plate).toBe(before);
  });

  it("copies the cell under the cursor with the Text tool and no selection", async () => {
    const clipboard = stubClipboard();
    store.setTool("type");
    store.clearSelection();
    store.setCursor(1, 0);

    await copyToSystem(store, false);

    expect(clipboard.text).toBe("B");
    expect(store.getState().clipboard?.width).toBe(1);
    expect(store.getState().message).toBe("Copied cell under cursor");
  });

  it("copies both cells of a wide glyph under the cursor", async () => {
    const clipboard = stubClipboard();
    store.setTool("type");
    store.clearSelection();
    store.setCursor(4, 0);
    store.typeText("日");
    store.setCursor(5, 0);

    await copyToSystem(store, false);

    expect(clipboard.text).toBe("日");
    expect(store.getState().clipboard?.width).toBe(2);
  });

  it("cuts the cell under the cursor with the Text tool, as one undo", async () => {
    const clipboard = stubClipboard();
    store.setTool("type");
    store.clearSelection();
    store.setCursor(0, 0);

    await copyToSystem(store, true);

    expect(clipboard.text).toBe("A");
    expect(store.getState().message).toBe("Cut cell under cursor");
    expect(gridToText(activeLayer(store.getState().plate).grid, { trimTrailing: true })).toMatch(
      /^ B/,
    );
    store.undo();
    expect(gridToText(activeLayer(store.getState().plate).grid, { trimTrailing: true })).toMatch(
      /^AB/,
    );
  });
});

describe("pasteClipboardText", () => {
  // What Cmd+V's paste event carries. The colours never go through the
  // system clipboard: they are in the internal copy, which windows share,
  // and the text says whether that copy is the one being pasted.
  it("keeps the colours of a copy made in the app", async () => {
    store.setBrushColor("fg", 3);
    store.setCursor(0, 0);
    store.typeText("AB");
    store.selectAll();
    const clipboard = stubClipboard();
    await copyToSystem(store, false);

    store.setBrushColor("fg", 1);
    pasteClipboardText(store, clipboard.text);

    expect(store.getState().floating?.grid.fg[0]).toBe(3);
  });

  it("pastes another application's text in the brush's colours", async () => {
    store.setBrushColor("fg", 1);
    store.setCursor(0, 0);
    store.typeText("AB");
    store.selectAll();
    stubClipboard();
    await copyToSystem(store, false);

    store.setBrushColor("fg", 5);
    pasteClipboardText(store, "ZZ");

    const floating = store.getState().floating!;
    expect(floating.grid.chars[0]).toBe("Z");
    expect(floating.grid.fg[0]).toBe(5);
  });
});

describe("pasteFromSystem", () => {
  it("prefers the internal grid when the clipboards agree", async () => {
    store.setCursor(0, 0);
    store.typeText("AB");
    store.selectAll();
    const clipboard = stubClipboard();
    await copyToSystem(store, false);
    const internal = store.getState().clipboard;

    store.setCursor(0, 2);
    await pasteFromSystem(store);

    // The internal grid carries colours that plain text would drop.
    expect(store.getState().clipboard).toBe(internal);
    expect(clipboard.text).toContain("AB");
  });

  it("pastes text that came from another application", async () => {
    stubClipboard("ZZ");
    store.setCursor(0, 0);

    await pasteFromSystem(store);
    // Held over the plate until it is set down.
    expect(store.getState().floating?.pasted).toBe(true);
    store.commitFloating();

    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("Z");
  });

  it("reports an empty clipboard", async () => {
    stubClipboard("");
    store.setClipboard(null);

    await pasteFromSystem(store);

    expect(store.getState().message).toBe("Clipboard is empty");
  });

  it("falls back to the internal grid when the system clipboard is unreadable", async () => {
    store.setCursor(0, 0);
    store.typeText("AB");
    store.selectAll();
    const clipboard = stubClipboard();
    await copyToSystem(store, false);
    clipboard.readable = false;

    store.setCursor(0, 2);
    await pasteFromSystem(store);
    store.commitFloating();

    expect(store.getState().plate.layers[0]!.grid.chars[2 * store.getState().plate.width]).toBe(
      "A",
    );
  });
});
