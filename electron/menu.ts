/**
 * The native menu, as data.
 *
 * Items carry a `command` string rather than a callback, so the template is
 * a plain value: the main process turns commands into clicks, and a test can
 * check that every command the menu can send is one the renderer handles.
 * That pairing is easy to break by hand and silent when broken.
 */

export interface MenuNode {
  label?: string;
  /** An Electron role, for items the system implements. */
  role?: string;
  type?: "separator";
  accelerator?: string;
  /** A command sent to the renderer when the item is chosen. */
  command?: string;
  submenu?: MenuNode[];
}

export interface MenuContext {
  appName: string;
  isMac: boolean;
  /** Show the reload and devtools items only when running against Vite. */
  isDev: boolean;
}

const separator: MenuNode = { type: "separator" };

export function menuTemplate(ctx: MenuContext): MenuNode[] {
  const { isMac, isDev } = ctx;

  const file: MenuNode = {
    label: "File",
    submenu: [
      { label: "New", accelerator: "CmdOrCtrl+N", command: "new" },
      { label: "Open…", accelerator: "CmdOrCtrl+O", command: "open" },
      {
        label: "Open Recent",
        role: "recentDocuments",
        submenu: [{ label: "Clear Menu", role: "clearRecentDocuments" }],
      },
      separator,
      { label: "Save", accelerator: "CmdOrCtrl+S", command: "save" },
      { label: "Save As…", accelerator: "CmdOrCtrl+Shift+S", command: "saveAs" },
      separator,
      {
        label: "Export",
        submenu: [
          { label: "Plain Text…", command: "exportTxt" },
          { label: "ANSI…", command: "exportAns" },
          separator,
          { label: "PNG 1×…", command: "exportPng1" },
          { label: "PNG 2×…", accelerator: "CmdOrCtrl+E", command: "exportPng2" },
          { label: "PNG 3×…", command: "exportPng3" },
          { label: "PNG 4×…", command: "exportPng4" },
        ],
      },
      separator,
      isMac ? { role: "close" } : { role: "quit" },
    ],
  };

  const edit: MenuNode = {
    label: "Edit",
    submenu: [
      { label: "Undo", accelerator: "CmdOrCtrl+Z", command: "undo" },
      { label: "Redo", accelerator: "CmdOrCtrl+Shift+Z", command: "redo" },
      separator,
      // Standard roles, so clipboard shortcuts work inside the text fields.
      // The canvas handles these keys itself and sees them first.
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      { label: "Delete", command: "delete" },
      separator,
      { label: "Select All", accelerator: "CmdOrCtrl+A", command: "selectAll" },
      { label: "Deselect", accelerator: "CmdOrCtrl+D", command: "deselect" },
      separator,
      {
        label: "Paste As",
        submenu: [
          { label: "Transparent", command: "pasteTransparent" },
          { label: "Over", command: "pasteOver" },
          { label: "Underneath", command: "pasteUnder" },
        ],
      },
      // The system character palette, which is how most emoji get picked.
      ...(isMac
        ? [separator, { label: "Emoji & Symbols", accelerator: "Ctrl+Cmd+Space", role: "emoji" }]
        : []),
    ],
  };

  const plate: MenuNode = {
    label: "Plate",
    submenu: [
      { label: "Crop to Selection", command: "cropSelection" },
      { label: "Crop to Border", command: "cropBorder" },
      // No accelerator: an accelerator would consume Return everywhere,
      // including in the caption field. The renderer handles the key.
      { label: "Apply Crop", command: "applyCrop" },
      separator,
      { label: "Toggle Border", command: "toggleBorder" },
      { label: "Invert Canvas Colors", command: "invertCanvas" },
    ],
  };

  const layer: MenuNode = {
    label: "Layer",
    submenu: [
      { label: "New Layer", accelerator: "CmdOrCtrl+Shift+N", command: "newLayer" },
      { label: "Duplicate Layer", command: "duplicateLayer" },
      { label: "Delete Layer", command: "deleteLayer" },
      { label: "Merge Down", accelerator: "CmdOrCtrl+Shift+M", command: "mergeDown" },
    ],
  };

  const view: MenuNode = {
    label: "View",
    submenu: [
      { label: "Zoom In", accelerator: "CmdOrCtrl+Plus", command: "zoomIn" },
      { label: "Zoom Out", accelerator: "CmdOrCtrl+-", command: "zoomOut" },
      { label: "Actual Size", accelerator: "CmdOrCtrl+0", command: "zoomReset" },
      { label: "Fit to Window", accelerator: "CmdOrCtrl+9", command: "zoomFit" },
      separator,
      { label: "Show Grid", accelerator: "CmdOrCtrl+'", command: "toggleGrid" },
      { label: "Show Guides", accelerator: "CmdOrCtrl+;", command: "toggleGuides" },
      { label: "Show Splines", command: "toggleSplines" },
      // Full screen, from whoever is going to supply it anyway.
      //
      // AppKit puts an "Enter Full Screen" of its own into whichever menu
      // is named View, and nothing an app can do stops it: the user default
      // that used to -- `NSFullScreenMenuItemEverywhere` -- is not honoured
      // by a current macOS, which is how two rows survived both of the
      // previous attempts at this. The system's row is the better of the
      // two in any case. It says Enter or Exit rather than Toggle, which is
      // the state the window is actually in; it sits at the foot of the
      // menu, where every Mac app keeps it; and it carries Globe-F, which
      // is the shortcut this version of macOS has settled on. So macOS
      // supplies the only one there, and the template supplies the only one
      // everywhere else, where nothing is inserted and F11 is the custom.
      ...(isMac ? [] : [separator, { role: "togglefullscreen" }]),
      ...(isDev ? [separator, { role: "reload" }, { role: "toggleDevTools" }] : []),
    ],
  };

  const template: MenuNode[] = [
    file,
    edit,
    plate,
    layer,
    view,
    { label: "Window", role: "windowMenu" },
    {
      label: "Help",
      role: "help",
      submenu: [{ label: "Keyboard Shortcuts", command: "showShortcuts" }],
    },
  ];

  if (isMac) {
    template.unshift({
      label: ctx.appName,
      submenu: [
        { role: "about" },
        separator,
        { role: "services" },
        separator,
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        separator,
        { role: "quit" },
      ],
    });
  }
  return template;
}

/** Every command the menu can send, for checking against the renderer. */
export function menuCommands(nodes: readonly MenuNode[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if (node.command) out.push(node.command);
    if (node.submenu) out.push(...menuCommands(node.submenu));
  }
  return out;
}
