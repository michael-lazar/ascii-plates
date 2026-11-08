import { describe, expect, it, vi } from "vitest";
import { EditorStore } from "@/state/store";
import { commandMap, type DesktopCommands } from "@/ui/useDesktopMenu";
import { type MenuNode, menuCommands, menuTemplate } from "../../electron/menu";

function stubActions(): DesktopCommands {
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

function allTemplates(): MenuNode[] {
  return [
    ...menuTemplate({ appName: "Ascii Plates", isMac: true, isDev: true }),
    ...menuTemplate({ appName: "Ascii Plates", isMac: false, isDev: false }),
  ];
}

describe("menuTemplate", () => {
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
    expect(roles).toEqual(["about", "services", "hide", "hideOthers", "unhide", "quit"]);
  });

  it("includes a Window menu, so Minimize and Zoom are present", () => {
    const labels = menuTemplate({ appName: "x", isMac: true, isDev: false }).map((m) => m.label);
    expect(labels).toContain("Window");
    const window = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Window",
    );
    expect(window!.role).toBe("windowMenu");
  });

  it("offers the system character palette on macOS", () => {
    const edit = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Edit",
    );
    const emoji = edit!.submenu!.find((item) => item.label === "Emoji & Symbols");
    expect(emoji?.accelerator).toBe("Ctrl+Cmd+Space");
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
    const sent = new Set(menuCommands(allTemplates()));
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

  it("still offers Apply Crop as a clickable item", () => {
    const plate = menuTemplate({ appName: "x", isMac: true, isDev: false }).find(
      (m) => m.label === "Plate",
    );
    const apply = plate!.submenu!.find((item) => item.label === "Apply Crop");
    expect(apply?.command).toBe("applyCrop");
    expect(apply?.accelerator).toBeUndefined();
  });

  it("binds no bare key as an accelerator", () => {
    // Every accelerator needs a modifier, or it would swallow typing.
    for (const accelerator of allAccelerators(allTemplates())) {
      expect(accelerator).toMatch(/CmdOrCtrl|Ctrl|Cmd|Alt|Shift/);
    }
  });
});

function allAccelerators(nodes: readonly MenuNode[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if (node.accelerator) out.push(node.accelerator);
    if (node.submenu) out.push(...allAccelerators(node.submenu));
  }
  return out;
}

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

    commands.zoomReset!();
    expect(store.getState().viewport.zoom).toBe(1);
    commands.zoomIn!();
    expect(store.getState().viewport.zoom).toBeCloseTo(1.25);
  });

  it("toggles the border rather than always enabling it", () => {
    const store = new EditorStore({ storage: null });
    const commands = commandMap(store, stubActions());
    const before = store.getState().plate.border.enabled;
    commands.toggleBorder!();
    expect(store.getState().plate.border.enabled).toBe(!before);
    commands.toggleBorder!();
    expect(store.getState().plate.border.enabled).toBe(before);
  });
});
