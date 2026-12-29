import { describe, expect, it, vi } from "vitest";
import { EditorStore } from "@/state/store";
import type { MenuActions } from "@/ui/MenuBar";
import { commandMap } from "@/ui/useDesktopMenu";
import {
  DEFAULT_MENU_STATE,
  type MenuNode,
  menuCommands,
  menuTemplate,
  THEME_COMMAND,
} from "../../electron/menu";

function stubActions(): MenuActions {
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

function allTemplates(): MenuNode[] {
  return [
    ...menuTemplate({ appName: "Ascii Plates", isMac: true, isDev: true }),
    ...menuTemplate({ appName: "Ascii Plates", isMac: false, isDev: false }),
    ...menuTemplate({ appName: "Ascii Plates", isMac: false, isDev: false, web: true }),
  ];
}

describe("menuTemplate", () => {
  it("offers Rename… in the browser's File menu, and not on the desktop", () => {
    const fileCommands = (web: boolean) =>
      menuCommands(
        menuTemplate({ appName: "x", isMac: false, isDev: false, web }).filter(
          (menu) => menu.label === "File",
        ),
      );
    expect(fileCommands(true)).toContain("renameDocument");
    expect(fileCommands(false)).not.toContain("renameDocument");
  });

  it("leaves out of the browser's bar what a browser cannot do", () => {
    const web = menuTemplate({ appName: "x", isMac: false, isDev: false, web: true });
    const commands = menuCommands(web);
    for (const desktopOnly of ["openHere", "revert", "showReferenceImages"]) {
      expect(commands).not.toContain(desktopOnly);
    }
    const roles = (nodes: readonly MenuNode[]): string[] =>
      nodes.flatMap((node) => [...(node.role ? [node.role] : []), ...roles(node.submenu ?? [])]);
    expect(roles(web)).toEqual([]);
    expect(commands).toEqual(expect.arrayContaining(["cut", "copy", "paste"]));
  });

  it("puts the application menu first on macOS only", () => {
    expect(menuTemplate({ appName: "Ascii Plates", isMac: true, isDev: false })[0]!.label).toBe(
      "Ascii Plates",
    );
    expect(menuTemplate({ appName: "Ascii Plates", isMac: false, isDev: false })[0]!.label).toBe(
      "File",
    );
  });

  it("carries the standard macOS application menu roles", () => {
    const app = menuTemplate({ appName: "x", isMac: true, isDev: false })[0]!;
    const roles = app.submenu!.map((item) => item.role).filter(Boolean);
    expect(roles).toEqual(["services", "hide", "hideOthers", "unhide", "quit"]);
  });

  it("puts Settings in the application menu on a Mac and at the foot of Edit elsewhere", () => {
    const settingsIn = (isMac: boolean, menu: string) =>
      menuTemplate({ appName: "x", isMac, isDev: false })
        .find((m) => m.label === menu)
        ?.submenu?.find((item) => item.command === "settings");

    expect(settingsIn(true, "x")).toMatchObject({ label: "Settings…", accelerator: "CmdOrCtrl+," });
    expect(settingsIn(true, "Edit")).toBeUndefined();
    expect(settingsIn(false, "Edit")).toMatchObject({
      label: "Settings…",
      accelerator: "CmdOrCtrl+,",
    });
    expect(
      menuTemplate({ appName: "x", isMac: false, isDev: false })
        .find((m) => m.label === "Edit")
        ?.submenu?.at(-1)?.command,
    ).toBe("settings");
  });

  it("greys out Undo and Redo with nothing to take back", () => {
    const edit = (state: typeof DEFAULT_MENU_STATE) =>
      menuTemplate({ appName: "x", isMac: false, isDev: false, state }).find(
        (menu) => menu.label === "Edit",
      )!.submenu!;
    const undoRedo = (state: typeof DEFAULT_MENU_STATE) =>
      edit(state)
        .filter((node) => node.command === "undo" || node.command === "redo")
        .map((node) => node.enabled);

    expect(undoRedo(DEFAULT_MENU_STATE)).toEqual([false, false]);
    expect(undoRedo({ ...DEFAULT_MENU_STATE, canUndo: true })).toEqual([true, false]);
  });

  it("names the steps Undo and Redo would take", () => {
    const edit = (state = DEFAULT_MENU_STATE) =>
      menuTemplate({ appName: "x", isMac: true, isDev: false, state }).find(
        (menu) => menu.label === "Edit",
      )!.submenu!;
    expect(edit()[0]!.label).toBe("Undo");
    expect(edit()[1]!.label).toBe("Redo");

    const named = edit({ ...DEFAULT_MENU_STATE, undoLabel: "Paint", redoLabel: "Erase" });
    expect(named[0]!.label).toBe("Undo Paint");
    expect(named[1]!.label).toBe("Redo Erase");
  });

  it("includes a Window menu, so Minimize and Zoom are present", () => {
    const labels = menuTemplate({ appName: "x", isMac: true, isDev: false }).map((m) => m.label);
    expect(labels).toContain("Window");
    const window = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Window",
    );
    expect(window!.role).toBe("windowMenu");
  });

  it("leaves the character palette to macOS, which adds its own to Edit", () => {
    const edit = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Edit",
    );
    expect(edit!.submenu!.some((item) => item.role === "emoji")).toBe(false);
    expect(edit!.submenu!.at(-1)!.label).toBe("Invert Selection");
  });

  it("keeps clipboard roles in Edit so text fields work", () => {
    const edit = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Edit",
    );
    const roles = edit!.submenu!.map((item) => item.role);
    expect(roles).toContain("cut");
    expect(roles).toContain("copy");
    expect(roles).toContain("paste");
  });

  it("offers Open Recent", () => {
    const file = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "File",
    );
    const recent = file!.submenu!.find((item) => item.role === "recentDocuments");
    expect(recent?.label).toBe("Open Recent");
  });

  it("leaves full screen to macOS and supplies it everywhere else", () => {
    const view = (isMac: boolean) =>
      menuTemplate({ appName: "x", isMac, isDev: false }).find((m) => m.label === "View")!;

    // AppKit inserts an "Enter Full Screen" of its own into any menu named
    // View and cannot be talked out of it, so on macOS the template adds
    // none and the system's is the only row. Windows and Linux insert
    // nothing, so there the template is the only one supplying it.
    expect(view(true).submenu!.filter((i) => i.role === "togglefullscreen")).toHaveLength(0);
    expect(view(false).submenu!.filter((i) => i.role === "togglefullscreen")).toHaveLength(1);
  });

  it("shows developer items only in a dev build", () => {
    const roles = (isDev: boolean) =>
      menuCommandsAndRoles(menuTemplate({ appName: "x", isMac: true, isDev }));
    expect(roles(true)).toContain("toggleDevTools");
    expect(roles(false)).not.toContain("toggleDevTools");
  });

  it("ends with Quit on Windows and Linux, where there is no app menu", () => {
    const file = menuTemplate({ appName: "x", isMac: false, isDev: false })[0]!;
    expect(file.submenu!.at(-1)!.role).toBe("quit");
  });

  it("closes a window alone on every platform, since a window is a document", () => {
    for (const isMac of [true, false]) {
      const file = menuTemplate({ appName: "x", isMac, isDev: false }).find(
        (menu) => menu.label === "File",
      )!;
      expect(file.submenu!.map((item) => item.role)).toContain("close");
    }
  });
});

function menuCommandsAndRoles(nodes: readonly MenuNode[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if (node.role) out.push(node.role);
    if (node.submenu) out.push(...menuCommandsAndRoles(node.submenu));
  }
  return out;
}

describe("menu and renderer stay paired", () => {
  it("handles every command the menu can send", () => {
    const handled = new Set(
      Object.keys(commandMap(new EditorStore({ storage: null }), stubActions())),
    );
    const unhandled = menuCommands(allTemplates()).filter((command) => !handled.has(command));
    expect(unhandled).toEqual([]);
  });

  it("sends every command the renderer knows how to handle", () => {
    // Kept, wired up, while out of the menu: Replace Default Colors…
    // was taken out as too fringe, and its row may come back.
    const sent = new Set([...menuCommands(allTemplates()), "replaceDefaultColors"]);
    const unreachable = Object.keys(
      commandMap(new EditorStore({ storage: null }), stubActions()),
    ).filter((command) => !sent.has(command));
    expect(unreachable).toEqual([]);
  });

  it("names each command only once", () => {
    const commands = menuCommands(menuTemplate({ appName: "x", isMac: true, isDev: true }));
    expect(new Set(commands).size).toBe(commands.length);
  });
});

describe("accelerators that would clash with text fields", () => {
  it("does not bind Return, which would be consumed everywhere", () => {
    // A menu accelerator is taken before the page sees the key, so binding
    // Return would steal it from the caption field and from the canvas.
    const accelerators = allAccelerators(allTemplates());
    expect(accelerators).not.toContain("Return");
    expect(accelerators).not.toContain("Enter");
  });

  it("offers no Apply Crop at all: it is the crop tool's Enter", () => {
    expect(menuCommands(allTemplates())).not.toContain("applyCrop");
  });

  it("binds no bare key as an accelerator", () => {
    // Every accelerator needs a modifier, or it would swallow typing.
    for (const accelerator of allAccelerators(allTemplates())) {
      expect(accelerator).toMatch(/CmdOrCtrl|Ctrl|Cmd|Alt|Shift/);
    }
  });

  it("shows Delete's key without binding it, and only where a menu can", () => {
    const deleteItem = (isMac: boolean) =>
      menuTemplate({ appName: "x", isMac, isDev: false })
        .find((menu) => menu.label === "Edit")!
        .submenu!.find((item) => item.command === "delete")!;
    expect(deleteItem(false)).toMatchObject({ accelerator: "Delete", registerAccelerator: false });
    // A Mac menu cannot show a key without taking it.
    expect(deleteItem(true).accelerator).toBeUndefined();
  });
});

function allAccelerators(nodes: readonly MenuNode[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    // One that is only shown is not taken from anything.
    if (node.accelerator && node.registerAccelerator !== false) out.push(node.accelerator);
    if (node.submenu) out.push(...allAccelerators(node.submenu));
  }
  return out;
}

describe("menu state", () => {
  const ctx = { appName: "x", isMac: true, isDev: false };
  const find = (nodes: MenuNode[], label: string): MenuNode | undefined => {
    for (const node of nodes) {
      if (node.label === label) return node;
      const inner = node.submenu ? find(node.submenu, label) : undefined;
      if (inner) return inner;
    }
    return undefined;
  };

  it("names the PNG exports Animated while the plate blinks", () => {
    const labels = (blinks: boolean) =>
      find(menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, blinks } }), "Export")!
        .submenu!.map((item) => item.label)
        .filter((label) => label?.includes("PNG"));
    expect(labels(false)).toEqual(["PNG 1×…", "PNG 2×…", "PNG 3×…", "PNG 4×…"]);
    expect(labels(true)).toEqual([
      "Animated PNG 1×…",
      "Animated PNG 2×…",
      "Animated PNG 3×…",
      "Animated PNG 4×…",
    ]);
  });

  it("names the document menu for the panel it pairs with", () => {
    const labels = menuTemplate(ctx).map((m) => m.label);
    expect(labels).toContain("Document");
    expect(labels).not.toContain("Plate");
  });

  it("puts a Colors menu between Layer and View, with only Theme and Theme Editor…", () => {
    const template = menuTemplate(ctx);
    const labels = template.map((m) => m.label);
    expect(labels.indexOf("Colors")).toBe(labels.indexOf("Layer") + 1);
    expect(labels.indexOf("View")).toBe(labels.indexOf("Colors") + 1);
    const colors = template.find((m) => m.label === "Colors")!;
    expect(colors.submenu!.map((item) => item.label)).toEqual(["Theme", "Theme Editor…"]);
    expect(find(template, "Theme Editor…")).toMatchObject({ command: "showThemes" });
  });

  it("groups the whole-document edits after the crops, Clear Canvas on its own", () => {
    const template = menuTemplate(ctx);
    const items = template.find((m) => m.label === "Document")!.submenu!;
    const labels = items.map((item) => (item.type === "separator" ? "—" : item.label));
    const start = labels.indexOf("Remove Colors");
    expect(labels.slice(start - 2, start + 5)).toEqual([
      "Crop to Content",
      "—",
      "Remove Colors",
      "Remove Attributes",
      "—",
      "Clear Canvas",
      "—",
    ]);
    expect(find(template, "Remove Attributes")).toMatchObject({ command: "removeAttributes" });
  });

  it("puts Font Browser… in the Document menu, after Canvas Size…", () => {
    const template = menuTemplate(ctx);
    const labels = template.find((m) => m.label === "Document")!.submenu!.map((i) => i.label);
    expect(labels.slice(0, 2)).toEqual(["Canvas Size…", "Font Browser…"]);
    expect(find(template, "Font Browser…")).toMatchObject({ command: "showFonts" });
  });

  it("keeps the reference image's commands in Document and its switch in View, on Cmd+/", () => {
    const template = menuTemplate(ctx);
    const items = (label: string) => template.find((m) => m.label === label)!.submenu!;
    const file = items("File").map((i) => i.command);
    expect(file).not.toContain("openReference");
    expect(file).not.toContain("clearReference");
    const document = items("Document").map((i) => i.command);
    expect(document.slice(-2)).toEqual(["openReference", "clearReference"]);
    expect(find(template, "Reference Image")).toMatchObject({
      command: "toggleReference",
      accelerator: "CmdOrCtrl+/",
    });
  });

  it("lists the themes as radios, built-in then saved, with the one in use chosen", () => {
    const template = menuTemplate({
      ...ctx,
      state: {
        ...DEFAULT_MENU_STATE,
        builtInThemes: [
          { id: "ink", label: "Ink" },
          { id: "vga", label: "VGA · edited" },
        ],
        savedThemes: [{ id: "user:dusk", label: "Dusk" }],
        themeId: "vga",
      },
    });
    const items = find(template, "Theme")!.submenu!;
    expect(items.map((item) => item.label ?? item.type)).toEqual([
      "Ink",
      "VGA · edited",
      "separator",
      "Dusk",
    ]);
    expect(items[1]).toMatchObject({
      type: "radio",
      checked: true,
      command: `${THEME_COMMAND}vga`,
    });
    expect(items[0]).toMatchObject({ checked: false });
  });

  it("puts a theme this machine lacks at the top of the list, chosen", () => {
    const template = menuTemplate({
      ...ctx,
      state: {
        ...DEFAULT_MENU_STATE,
        builtInThemes: [{ id: "ink", label: "Ink" }],
        missingTheme: { id: "user:gone", label: "Gone · not saved" },
        themeId: "user:gone",
      },
    });
    const items = find(template, "Theme")!.submenu!;
    expect(items[0]).toMatchObject({ label: "Gone · not saved", checked: true });
    expect(items[1]!.type).toBe("separator");
  });

  it("offers the active layer's rename, eye and mask switch under Layer", () => {
    const masked = menuTemplate({
      ...ctx,
      state: { ...DEFAULT_MENU_STATE, layerVisible: false, layerHasMask: true, maskEnabled: true },
    });
    expect(find(masked, "Rename Layer…")).toMatchObject({ command: "renameLayer" });
    expect(find(masked, "Rename Layer…")!.accelerator).toBeUndefined();
    expect(find(masked, "Show Layer")).toMatchObject({ type: "checkbox", checked: false });
    expect(find(masked, "Use Mask")).toMatchObject({ type: "checkbox", checked: true });

    const bare = menuTemplate(ctx);
    expect(find(bare, "Use Mask")).toMatchObject({ checked: false, enabled: false });
  });

  it("draws the view switches as checkboxes that say what is on", () => {
    const off = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, showGrid: false } });
    const on = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, showGrid: true } });
    expect(find(off, "Cell Grid")).toMatchObject({ type: "checkbox", checked: false });
    expect(find(on, "Cell Grid")).toMatchObject({ type: "checkbox", checked: true });
    expect(find(on, "Show Background")).toMatchObject({ type: "checkbox", checked: true });
  });

  it("gives Fancy Text a group of its own in Edit, after the clipboard's", () => {
    const edit = menuTemplate(ctx).find((m) => m.label === "Edit")!.submenu!;
    const at = edit.findIndex((item) => item.label === "Insert Fancy Text…");
    expect(edit[at]).toMatchObject({ command: "showTextStyles" });
    expect(edit[at - 1]?.type).toBe("separator");
    expect(edit[at - 2]?.label).toBe("Delete");
    expect(edit[at + 1]?.type).toBe("separator");
    expect(edit[at + 2]?.label).toBe("Select All");
  });

  it("sorts View into zoom, what is on the sheet, the windows and the appearance", () => {
    const view = menuTemplate(ctx).find((m) => m.label === "View")!;
    const groups: string[][] = [[]];
    for (const item of view.submenu!) {
      if (item.type === "separator") groups.push([]);
      else groups.at(-1)!.push(item.label!);
    }
    expect(groups).toEqual([
      ["Zoom In", "Zoom Out", "Actual Size", "Fit to Window", "Zoom Level"],
      ["Show", "Composition Guides", "Display Mode"],
      ["Show Preview Window", "Show Character Lookup", "Hide Sidebar"],
      ["Appearance", "Canvas Backdrop"],
    ]);
  });

  it("keeps the overlays in View > Show, the ruler marks and splines on Shift", () => {
    const show = find(menuTemplate(ctx), "Show")!.submenu!;
    expect(show.map((item) => [item.label, item.type, item.command, item.accelerator])).toEqual([
      ["Cell Grid", "checkbox", "toggleGrid", "CmdOrCtrl+'"],
      ["Composition Guides", "checkbox", "toggleGuides", "CmdOrCtrl+;"],
      ["Reference Image", "checkbox", "toggleReference", "CmdOrCtrl+/"],
      ["Ruler Marks", "checkbox", "toggleRulerMarks", "CmdOrCtrl+Shift+;"],
      ["Splines", "checkbox", "toggleSplines", "CmdOrCtrl+Shift+'"],
    ]);
  });

  it("lists the guide divisions as radios, the one drawn checked", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, guideDivisions: 4 } });
    const view = template.find((m) => m.label === "View")!.submenu!;
    const divisions = view.find((m) => m.label === "Composition Guides")!.submenu!;
    expect(divisions.map((item) => [item.label, item.type, item.checked, item.command])).toEqual([
      ["Grid (2 × 2)", "radio", false, "guides2"],
      ["Grid (3 × 3)", "radio", false, "guides3"],
      ["Grid (4 × 4)", "radio", true, "guides4"],
      ["Grid (5 × 5)", "radio", false, "guides5"],
    ]);
  });

  it("puts the layer mask's wash in Layer, beside the layer's other Show items", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, showMask: true } });
    const layer = template.find((m) => m.label === "Layer")!;
    expect(layer.submenu!.at(-1)).toMatchObject({
      label: "Show Layer Mask",
      type: "checkbox",
      checked: true,
      command: "toggleMask",
      accelerator: "CmdOrCtrl+\\",
    });
    expect(find(menuTemplate(ctx), "Layer Mask")).toBeUndefined();
    expect(find(menuTemplate(ctx), "Clear All Marks")).toBeUndefined();
    expect(find(menuTemplate(ctx), "Mask the Frame")).toBeUndefined();
  });

  it("names the windows for what choosing them does, Show or Hide", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, showSidebar: false } });
    expect(find(template, "Show Sidebar")).toMatchObject({
      command: "toggleSidebar",
      accelerator: "CmdOrCtrl+.",
    });
    expect(find(template, "Show Sidebar")!.type).toBeUndefined();
    expect(find(menuTemplate(ctx), "Hide Sidebar")).toMatchObject({ command: "toggleSidebar" });
  });

  it("lists the canvas views as radios, the one shown checked", () => {
    const template = menuTemplate({
      ...ctx,
      state: { ...DEFAULT_MENU_STATE, canvasView: "plaintext" },
    });
    const views = find(template, "Display Mode")!.submenu!;
    expect(views.map((item) => [item.label, item.type, item.checked, item.command])).toEqual([
      ["Standard", "radio", false, "viewColor"],
      ["Grayscale", "radio", false, "viewGrayscale"],
      ["Plain Text", "radio", true, "viewPlaintext"],
      [undefined, "separator", undefined, undefined],
      ["Next Display Mode", undefined, undefined, "nextCanvasView"],
    ]);
    expect(views.at(-1)!.accelerator).toBe("CmdOrCtrl+Shift+G");
  });

  it("lists the appearances as radios, the one set checked, then Next Appearance", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, appearance: "dark" } });
    const appearances = find(template, "Appearance")!.submenu!;
    expect(appearances.map((item) => [item.label, item.type, item.checked, item.command])).toEqual([
      ["Match System", "radio", false, "appearanceSystem"],
      ["Light", "radio", false, "appearanceLight"],
      ["Dark", "radio", true, "appearanceDark"],
      [undefined, "separator", undefined, undefined],
      ["Next Appearance", undefined, undefined, "nextAppearance"],
    ]);
    expect(appearances.at(-1)!.accelerator).toBe("CmdOrCtrl+Alt+Shift+D");
  });

  it("lists the canvas backdrops as radios, the one set checked", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, backdrop: "dark" } });
    const backdrops = find(template, "Canvas Backdrop")!.submenu!;
    expect(backdrops.map((item) => [item.label, item.type, item.checked, item.command])).toEqual([
      ["Match Canvas", "radio", false, "backdropPaper"],
      ["Dark", "radio", true, "backdropDark"],
      ["Light", "radio", false, "backdropLight"],
    ]);
  });

  it("keeps the settings out of View", () => {
    for (const gone of ["Text Cursor", "Animate Blinking"]) {
      expect(find(menuTemplate(ctx), gone)).toBeUndefined();
    }
  });

  it("puts the preview on Cmd+Shift+P, since the function keys type characters", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, showPreview: true } });
    expect(find(template, "Hide Preview Window")).toMatchObject({
      command: "togglePreview",
      accelerator: "CmdOrCtrl+Shift+P",
    });
  });

  it("draws the paste mode as radios, one of them chosen", () => {
    const template = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, pasteMode: "over" } });
    expect(find(template, "Transparent")).toMatchObject({ type: "radio", checked: false });
    expect(find(template, "Over")).toMatchObject({ type: "radio", checked: true });
  });

  it("shows the paste modes' bare keys without binding them, so the Text tool can type them", () => {
    const template = menuTemplate(ctx);
    expect(find(template, "Transparent")).toMatchObject({
      accelerator: "T",
      registerAccelerator: false,
    });
    expect(find(template, "Over")).toMatchObject({ accelerator: "O", registerAccelerator: false });
    expect(find(template, "Under")).toMatchObject({ accelerator: "U", registerAccelerator: false });
  });

  it("enables Revert to Saved only when there is something to go back to", () => {
    expect(find(menuTemplate(ctx), "Revert to Saved")?.enabled).toBe(false);
    const dirty = menuTemplate({ ...ctx, state: { ...DEFAULT_MENU_STATE, canRevert: true } });
    expect(find(dirty, "Revert to Saved")?.enabled).toBe(true);
  });

  it("keeps About in the application menu on a Mac, and in Help elsewhere", () => {
    const mac = menuTemplate(ctx);
    // The app's own dialog, not the system's panel.
    expect(mac[0]!.submenu![0]).toMatchObject({ label: "About x", command: "showAbout" });
    const macHelp = mac.find((m) => m.label === "Help")!.submenu!;
    expect(macHelp.map((item) => item.command ?? item.type)).toEqual([
      "reportIssue",
      "releaseNotes",
      "separator",
      "showReferenceImages",
      "clearCachedData",
    ]);
    expect(find(mac, "Show Reference Images in Finder")?.command).toBe("showReferenceImages");

    const other = menuTemplate({ ...ctx, isMac: false });
    const help = other.find((m) => m.label === "Help")!.submenu!;
    expect(help.map((item) => item.command ?? item.type)).toEqual([
      "reportIssue",
      "releaseNotes",
      "separator",
      "showReferenceImages",
      "clearCachedData",
      "separator",
      "showAbout",
    ]);
    expect(find(other, "Show Reference Images Folder")?.command).toBe("showReferenceImages");
  });
});

describe("commandMap", () => {
  it("routes file commands to the supplied actions", () => {
    const actions = stubActions();
    const commands = commandMap(new EditorStore({ storage: null }), actions);
    commands.save!();
    expect(actions.save).toHaveBeenCalled();
    commands.exportPng3!();
    expect(actions.exportPng).toHaveBeenCalledWith(3);
    commands.exportTxt!();
    expect(actions.exportText).toHaveBeenCalledWith("txt");
  });

  it("acts on the store for editing commands", () => {
    const store = new EditorStore({ storage: null });
    store.newDocument(8, 4);
    const commands = commandMap(store, stubActions());

    commands.newLayer!();
    expect(store.getState().plate.layers).toHaveLength(2);

    commands.selectAll!();
    expect(store.getState().selection).not.toBeNull();
    commands.deselect!();
    expect(store.getState().selection).toBeNull();
    commands.invertSelection!();
    expect(store.getState().selection?.bounds).toEqual({ x: 0, y: 0, width: 8, height: 4 });

    commands.zoomReset!();
    expect(store.getState().viewport.zoom).toBe(1);
    commands.zoomIn!();
    expect(store.getState().viewport.zoom).toBeCloseTo(1.25);
    commands.zoom200!();
    expect(store.getState().viewport.zoom).toBe(2);
  });
});
