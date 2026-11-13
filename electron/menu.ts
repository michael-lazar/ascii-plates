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
  type?: "separator" | "checkbox" | "radio";
  /** For a checkbox or radio: whether it is on. */
  checked?: boolean;
  /** False for an item that cannot be chosen right now. */
  enabled?: boolean;
  accelerator?: string;
  /** A command sent to the renderer when the item is chosen. */
  command?: string;
  submenu?: MenuNode[];
}

/**
 * What the menu shows about the editor: which switches are on, and
 * whether there is a saved file to go back to.
 *
 * A native menu is a picture taken when it is built, so the renderer
 * sends this over whenever it changes and the menu is built again. The
 * alternative -- items that always say "Show Grid" whatever the grid is
 * doing -- was the menu lying about state it could have known.
 */
export interface MenuState {
  showGrid: boolean;
  showGuides: boolean;
  showSplines: boolean;
  showReference: boolean;
  showPreview: boolean;
  showRulers: boolean;
  backgroundVisible: boolean;
  pasteMode: "transparent" | "over" | "under";
  /** The styles the brush writes in. */
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  /** A file on disk, with changes since it was saved. */
  canRevert: boolean;
  /** The steps Undo and Redo would take, by their labels; null for none. */
  undoLabel: string | null;
  redoLabel: string | null;
}

export const DEFAULT_MENU_STATE: MenuState = {
  showGrid: false,
  showGuides: false,
  showSplines: true,
  showReference: true,
  showPreview: false,
  showRulers: true,
  backgroundVisible: true,
  pasteMode: "transparent",
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  canRevert: false,
  undoLabel: null,
  redoLabel: null,
};

export interface MenuContext {
  appName: string;
  isMac: boolean;
  /** Show the reload and devtools items only when running against Vite. */
  isDev: boolean;
  state?: MenuState;
}

const separator: MenuNode = { type: "separator" };

export function menuTemplate(ctx: MenuContext): MenuNode[] {
  const { isMac, isDev } = ctx;
  const state = ctx.state ?? DEFAULT_MENU_STATE;
  const checkbox = (label: string, checked: boolean, command: string, accelerator?: string) => {
    const node: MenuNode = { label, type: "checkbox", checked, command };
    if (accelerator) node.accelerator = accelerator;
    return node;
  };
  const radio = (label: string, checked: boolean, command: string): MenuNode => ({
    label,
    type: "radio",
    checked,
    command,
  });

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
      { label: "Revert to Saved", command: "revert", enabled: state.canRevert },
      separator,
      {
        label: "Export",
        submenu: [
          { label: "Plain Text…", command: "exportTxt" },
          { label: "ANSI…", command: "exportAns" },
          { label: "ANSI (24-bit color)…", command: "exportAns24" },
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
      // Named for the step, and never disabled: Cmd+Z with nothing left
      // still reaches the editor, which says so in the footer.
      {
        label: state.undoLabel ? `Undo ${state.undoLabel}` : "Undo",
        accelerator: "CmdOrCtrl+Z",
        command: "undo",
      },
      {
        label: state.redoLabel ? `Redo ${state.redoLabel}` : "Redo",
        accelerator: "CmdOrCtrl+Shift+Z",
        command: "redo",
      },
      separator,
      // Standard roles, so clipboard shortcuts work inside the text fields.
      // The canvas handles these keys itself and sees them first.
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      // A setting rather than an action, so it sits by Paste as the way
      // Paste and the stamp will land, and shows which way is chosen.
      {
        label: "Paste Mode",
        submenu: [
          radio("Transparent", state.pasteMode === "transparent", "pasteTransparent"),
          radio("Over", state.pasteMode === "over", "pasteOver"),
          radio("Underneath", state.pasteMode === "under", "pasteUnder"),
        ],
      },
      { label: "Delete", command: "delete" },
      separator,
      { label: "Select All", accelerator: "CmdOrCtrl+A", command: "selectAll" },
      { label: "Deselect", accelerator: "CmdOrCtrl+D", command: "deselect" },
      // The system character palette, which is how most emoji get picked.
      ...(isMac
        ? [separator, { label: "Emoji & Symbols", accelerator: "Ctrl+Cmd+Space", role: "emoji" }]
        : []),
    ],
  };

  /*
   * Named for the panel it pairs with: what is in here is what is in
   * there, the whole sheet. Apply Crop is not: it was the crop tool's
   * Enter, which is also its Apply button, and a tool's gesture is not a
   * command on the document.
   */
  const document: MenuNode = {
    label: "Document",
    submenu: [
      { label: "Canvas Size…", command: "canvasSize" },
      separator,
      { label: "Crop to Selection", command: "cropSelection" },
      { label: "Crop to Border", command: "cropBorder" },
      separator,
      { label: "Erase Outside Border", command: "eraseMargin" },
    ],
  };

  const layer: MenuNode = {
    label: "Layer",
    submenu: [
      { label: "New Layer", accelerator: "CmdOrCtrl+Shift+N", command: "newLayer" },
      { label: "Duplicate Layer", command: "duplicateLayer" },
      { label: "Delete Layer", command: "deleteLayer" },
      separator,
      { label: "Move Layer Up", accelerator: "CmdOrCtrl+]", command: "moveLayerUp" },
      { label: "Move Layer Down", accelerator: "CmdOrCtrl+[", command: "moveLayerDown" },
      { label: "Merge Down", accelerator: "CmdOrCtrl+Shift+M", command: "mergeDown" },
      separator,
      {
        label: "Mask",
        submenu: [
          { label: "From Selection", command: "maskFromSelection" },
          { label: "To Selection", command: "maskToSelection" },
          separator,
          { label: "Invert Mask", command: "invertMask" },
          { label: "Clear Mask", command: "clearMask" },
        ],
      },
      separator,
      // The Background's eye, which is also the transparency view: with it off
      // the art stands on a checker.
      checkbox("Show Background", state.backgroundVisible, "toggleBackground"),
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
      // The tool column's four switches, then Splines, which the Spline
      // tool shows in any case, and Rulers, which have no button. The
      // preview cannot have F7, as other editors give it: the function
      // keys are the character hotkeys.
      checkbox("Grid", state.showGrid, "toggleGrid", "CmdOrCtrl+'"),
      checkbox("Guides", state.showGuides, "toggleGuides", "CmdOrCtrl+;"),
      checkbox("Reference Image", state.showReference, "toggleReference"),
      checkbox("Preview", state.showPreview, "togglePreview", "CmdOrCtrl+Shift+P"),
      checkbox("Splines", state.showSplines, "toggleSplines"),
      checkbox("Rulers", state.showRulers, "toggleRulers", "CmdOrCtrl+R"),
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
      // Reload moves to the shifted chord in development: its own default is
      // the rulers' Cmd+R, which every drawing program gives the rulers.
      ...(isDev
        ? [
            separator,
            { role: "reload", accelerator: "CmdOrCtrl+Shift+R" },
            { role: "toggleDevTools" },
          ]
        : []),
    ],
  };

  /*
   * The four switches beside the tools, which are also what a selection
   * is restyled with. Checkboxes, since each says how the brush is set.
   */
  const format: MenuNode = {
    label: "Format",
    submenu: [
      checkbox("Bold", state.bold, "toggleBold", "CmdOrCtrl+B"),
      checkbox("Italic", state.italic, "toggleItalic", "CmdOrCtrl+I"),
      checkbox("Underline", state.underline, "toggleUnderline", "CmdOrCtrl+U"),
      checkbox("Strikethrough", state.strike, "toggleStrike", "CmdOrCtrl+Shift+X"),
    ],
  };

  const template: MenuNode[] = [
    file,
    edit,
    format,
    document,
    layer,
    view,
    { label: "Window", role: "windowMenu" },
    {
      label: "Help",
      role: "help",
      submenu: [
        { label: "Keyboard Shortcuts", accelerator: "CmdOrCtrl+/", command: "showShortcuts" },
        // On a Mac, About lives in the application menu, as the system's
        // own panel. Everywhere else it is the last thing in Help.
        ...(isMac ? [] : [separator, { label: `About ${ctx.appName}`, command: "showAbout" }]),
      ],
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
