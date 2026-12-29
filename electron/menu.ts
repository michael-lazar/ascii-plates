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
  /**
   * False to show the accelerator without binding it, for a bare key the
   * page handles itself. Bound, it would be taken from every text field.
   * Honoured on Windows and Linux only; a Mac menu shows none of these.
   */
  registerAccelerator?: false;
  /** A command sent to the renderer when the item is chosen. */
  command?: string;
  /** A page the item opens in a new tab. The browser's bar only. */
  href?: string;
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
  /** Which of GUIDE_DIVISIONS the guides are drawn at. */
  guideDivisions: number;
  showSplines: boolean;
  showRulerMarks: boolean;
  showMask: boolean;
  /** Which of CANVAS_VIEWS the canvas is shown in. */
  canvasView: string;
  /** Which of APPEARANCES Settings has: the system's, light or dark. */
  appearance: string;
  /** Which of BACKDROPS Settings has: the canvas's, dark or light. */
  backdrop: string;
  showReference: boolean;
  showPreview: boolean;
  showLookup: boolean;
  /** The sidebar at its full width, rather than collapsed to its slots. */
  showSidebar: boolean;
  backgroundVisible: boolean;
  /** The active layer's eye, and its mask's switch when it has a mask. */
  layerVisible: boolean;
  layerHasMask: boolean;
  maskEnabled: boolean;
  frameEnabled: boolean;
  pasteMode: "transparent" | "over" | "under";
  /** Something visible blinks, so a PNG export will be animated. */
  blinks: boolean;
  /** A file on disk, with changes since it was saved. */
  canRevert: boolean;
  /** A reference image laid over the plate, for Clear Reference Image. */
  hasReference: boolean;
  /** A selection, for the commands that act on one. */
  hasSelection: boolean;
  /** A selection that went away, for Reselect to bring back. */
  canReselect: boolean;
  /** More than one layer, so the active one can go. */
  canDeleteLayer: boolean;
  /** Room above and below the active layer, to move it or merge it down. */
  canMoveLayerUp: boolean;
  canMoveLayerDown: boolean;
  /**
   * Whether Undo and Redo have anything to do: a step in the history, or
   * a text field with the focus, which keeps its own.
   */
  canUndo: boolean;
  canRedo: boolean;
  /** The steps Undo and Redo would take, by their labels; null for none. */
  undoLabel: string | null;
  redoLabel: string | null;
  /**
   * The themes Colors > Theme lists, as the Colors panel's list does:
   * the built-in ones, then the saved ones, each labelled as the panel
   * labels it, so the one in use carries its asterisk.
   */
  builtInThemes: MenuTheme[];
  savedThemes: MenuTheme[];
  /** The theme the document names, when this machine has no such theme. */
  missingTheme: MenuTheme | null;
  themeId: string;
}

export interface MenuTheme {
  id: string;
  label: string;
}

/**
 * Colors > Theme sends this and the theme's id, as `theme:ink`. The
 * saved themes come and go, so their commands cannot be listed ahead of
 * time as the zoom levels' are.
 */
export const THEME_COMMAND = "theme:";

export const DEFAULT_MENU_STATE: MenuState = {
  showGrid: false,
  showGuides: false,
  guideDivisions: 3,
  showSplines: true,
  showRulerMarks: true,
  showMask: false,
  canvasView: "color",
  appearance: "system",
  backdrop: "paper",
  showReference: true,
  showPreview: false,
  showLookup: false,
  showSidebar: true,
  backgroundVisible: true,
  layerVisible: true,
  layerHasMask: false,
  maskEnabled: true,
  frameEnabled: true,
  pasteMode: "transparent",
  blinks: false,
  canRevert: false,
  hasReference: false,
  hasSelection: false,
  canReselect: false,
  canDeleteLayer: false,
  canMoveLayerUp: false,
  canMoveLayerDown: false,
  canUndo: false,
  canRedo: false,
  undoLabel: null,
  redoLabel: null,
  builtInThemes: [],
  savedThemes: [],
  missingTheme: null,
  themeId: "ink",
};

export interface MenuContext {
  appName: string;
  isMac: boolean;
  /** Show the reload and devtools items only when running against Vite. */
  isDev: boolean;
  /**
   * The browser's own menu bar, drawn by the page: without what a browser
   * cannot do -- open a second window, revert to a file on disk, close or
   * quit -- and without the system's roles, which have no browser
   * equivalent, so the clipboard items are commands of their own.
   */
  web?: boolean;
  /**
   * For the browser's bar: whether Save writes the file in place, as it
   * does where the browser has file pickers. Without them the one way to
   * keep the document is to download it, and the bar says so.
   */
  saveInPlace?: boolean;
  state?: MenuState;
}

const separator: MenuNode = { type: "separator" };

/**
 * The zoom levels View > Zoom Level offers, in percent.
 *
 * Inside the range the view clamps to, and spaced so each is a visible
 * step from the last. Each sends `zoom` and its level, as `zoom200`.
 * They are plain items rather than radios: a tick would need the menu
 * rebuilt on every wheel step, and the status bar already says the level.
 */
export const ZOOM_LEVELS: readonly number[] = [25, 50, 100, 150, 200, 300, 400];

/**
 * View > Display Mode, in order: each view and the name it is listed
 * under. The same three as CANVAS_VIEWS in src/state/types.ts, which this
 * file cannot import.
 */
export const CANVAS_VIEWS: readonly { view: string; label: string }[] = [
  { view: "color", label: "Standard" },
  { view: "grayscale", label: "Grayscale" },
  { view: "plaintext", label: "Plain Text" },
];

/** The command a canvas view's item sends: `view` and the view, as `viewPlaintext`. */
export function canvasViewCommand(view: string): string {
  return `view${view.charAt(0).toUpperCase()}${view.slice(1)}`;
}

/**
 * View > Appearance, in order: each setting and the name it is listed
 * under. The same three as APPEARANCE_SETTINGS in src/state/types.ts,
 * named as Settings names them, in the menu's Title Case.
 */
export const APPEARANCES: readonly { appearance: string; label: string }[] = [
  { appearance: "system", label: "Match System" },
  { appearance: "light", label: "Light" },
  { appearance: "dark", label: "Dark" },
];

/** The command an appearance's item sends: `appearance` and the setting, as `appearanceDark`. */
export function appearanceCommand(appearance: string): string {
  return `appearance${appearance.charAt(0).toUpperCase()}${appearance.slice(1)}`;
}

/**
 * View > Canvas Backdrop, in order: each setting and the name it is
 * listed under. The same three as BACKDROPS in src/render/renderer.ts,
 * named as Settings names them, in the menu's Title Case.
 */
export const BACKDROPS: readonly { backdrop: string; label: string }[] = [
  { backdrop: "paper", label: "Match Canvas" },
  { backdrop: "dark", label: "Dark" },
  { backdrop: "light", label: "Light" },
];

/** The command a backdrop's item sends: `backdrop` and the setting, as `backdropPaper`. */
export function backdropCommand(backdrop: string): string {
  return `backdrop${backdrop.charAt(0).toUpperCase()}${backdrop.slice(1)}`;
}

/**
 * View > Composition Guides, in order: each count and the name it is listed
 * under. The same four as GUIDE_DIVISIONS and GUIDE_DIVISION_LABELS in
 * src/state/types.ts, which this file cannot import. Each sends `guides`
 * and its count, as `guides3`.
 */
export const GUIDE_DIVISIONS: readonly { divisions: number; label: string }[] = [
  { divisions: 2, label: "Grid (2 × 2)" },
  { divisions: 3, label: "Grid (3 × 3)" },
  { divisions: 4, label: "Grid (4 × 4)" },
  { divisions: 5, label: "Grid (5 × 5)" },
];

/** The command a division's item sends. */
export function guideDivisionsCommand(divisions: number): string {
  return `guides${divisions}`;
}

/** Settings, under the shortcut every platform gives it. */
const SETTINGS: MenuNode = { label: "Settings…", accelerator: "CmdOrCtrl+,", command: "settings" };

export function menuTemplate(ctx: MenuContext): MenuNode[] {
  const { isMac, isDev } = ctx;
  const web = ctx.web === true;
  /** Only on the desktop, where there is a file system and windows. */
  const desktop = (...nodes: MenuNode[]): MenuNode[] => (web ? [] : nodes);
  const state = ctx.state ?? DEFAULT_MENU_STATE;
  const checkbox = (label: string, checked: boolean, command: string, accelerator?: string) => {
    const node: MenuNode = { label, type: "checkbox", checked, command };
    if (accelerator) node.accelerator = accelerator;
    return node;
  };
  // A window's item, named for what choosing it will do.
  const showHide = (name: string, shown: boolean, command: string, accelerator?: string) => {
    const node: MenuNode = { label: `${shown ? "Hide" : "Show"} ${name}`, command };
    if (accelerator) node.accelerator = accelerator;
    return node;
  };
  // A key is shown but not bound: the paste modes' letters are bare keys
  // the page answers only under the tools they mean something to, and a
  // bound accelerator would take the letter from the Text tool.
  const radio = (label: string, checked: boolean, command: string, key?: string): MenuNode => ({
    label,
    type: "radio",
    checked,
    command,
    ...(key ? { accelerator: key, registerAccelerator: false } : {}),
  });

  // Named for the file they will write, so a plate that blinks says it
  // will animate before the file is chosen rather than after.
  const png = state.blinks ? "Animated PNG" : "PNG";

  const file: MenuNode = {
    label: "File",
    submenu: [
      { label: "New", accelerator: "CmdOrCtrl+N", command: "new" },
      { label: "Open…", accelerator: "CmdOrCtrl+O", command: "open" },
      // In place of this window's document, for going through a folder of
      // art one file at a time. The page asks about unsaved changes first.
      // A browser has the one window, so its Open already does this.
      ...desktop({
        label: "Open in Current Window…",
        accelerator: "CmdOrCtrl+Alt+O",
        command: "openHere",
      }),
      ...desktop({
        label: "Open Recent",
        role: "recentDocuments",
        submenu: [{ label: "Clear Recent Files", role: "clearRecentDocuments" }],
      }),
      separator,
      // Where a browser can only download, Save and Save As would do the
      // same thing under two names: one item, named for what it does.
      ...(web && ctx.saveInPlace !== true
        ? [{ label: "Download", accelerator: "CmdOrCtrl+S", command: "save" }]
        : [
            { label: "Save", accelerator: "CmdOrCtrl+S", command: "save" },
            { label: "Save As…", accelerator: "CmdOrCtrl+Shift+S", command: "saveAs" },
            { label: "Revert to Saved", command: "revert", enabled: state.canRevert },
          ]),
      // A browser's document has no file on disk to carry its name, so
      // the name is changed here. On the desktop the file is the name.
      ...(web ? [{ label: "Rename…", command: "renameDocument" }] : []),
      separator,
      {
        label: "Export",
        submenu: [
          { label: "Plain Text…", command: "exportTxt" },
          { label: "ANSI…", command: "exportAns" },
          { label: "ANSI (all colors as RGB)…", command: "exportAns24" },
          separator,
          { label: `${png} 1×…`, command: "exportPng1" },
          { label: `${png} 2×…`, accelerator: "CmdOrCtrl+Shift+E", command: "exportPng2" },
          { label: `${png} 3×…`, command: "exportPng3" },
          { label: `${png} 4×…`, command: "exportPng4" },
        ],
      },
      // A window is a document, so every platform can close one alone.
      ...desktop(separator, { role: "close" }, ...(isMac ? [] : [{ role: "quit" }])),
    ],
  };

  const edit: MenuNode = {
    label: "Edit",
    submenu: [
      // Named for the step, and greyed out with none to take, as other
      // programs do. A text field with the focus keeps them, for its own
      // typing: a greyed item's key is never sent, and the field would
      // lose its Cmd+Z.
      {
        label: state.undoLabel ? `Undo ${state.undoLabel}` : "Undo",
        accelerator: "CmdOrCtrl+Z",
        command: "undo",
        enabled: state.canUndo,
      },
      {
        label: state.redoLabel ? `Redo ${state.redoLabel}` : "Redo",
        accelerator: "CmdOrCtrl+Shift+Z",
        command: "redo",
        enabled: state.canRedo,
      },
      separator,
      // Standard roles, so clipboard shortcuts work inside the text fields.
      // The canvas handles these keys itself and sees them first. A
      // browser has no roles, and its text fields have the keys anyway.
      ...(web
        ? [
            { label: "Cut", accelerator: "CmdOrCtrl+X", command: "cut" },
            { label: "Copy", accelerator: "CmdOrCtrl+C", command: "copy" },
            { label: "Paste", accelerator: "CmdOrCtrl+V", command: "paste" },
          ]
        : [{ role: "cut" }, { role: "copy" }, { role: "paste" }]),
      // A setting rather than an action, so it sits by Paste as the way
      // Paste will land, and shows which way is chosen.
      {
        label: "Paste Mode",
        submenu: [
          radio("Transparent", state.pasteMode === "transparent", "pasteTransparent", "T"),
          radio("Over", state.pasteMode === "over", "pasteOver", "O"),
          radio("Under", state.pasteMode === "under", "pasteUnder", "U"),
        ],
      },
      // The key is the page's own: Backspace on a Mac, where it is the
      // one labelled Delete, and Delete elsewhere. Shown where a menu can
      // show a key it does not bind.
      isMac
        ? { label: "Delete", command: "delete" }
        : { label: "Delete", accelerator: "Delete", registerAccelerator: false, command: "delete" },
      separator,
      // A dialog whose end is a paste, held over the canvas as Paste's is:
      // next to the clipboard's commands, in a group of its own so it does
      // not come between Paste and Delete.
      { label: "Insert Fancy Text…", command: "showTextStyles" },
      separator,
      { label: "Select All", accelerator: "CmdOrCtrl+A", command: "selectAll" },
      {
        label: "Deselect",
        accelerator: "CmdOrCtrl+D",
        command: "deselect",
        enabled: state.hasSelection,
      },
      {
        label: "Reselect",
        accelerator: "CmdOrCtrl+Shift+D",
        command: "reselect",
        enabled: state.canReselect,
      },
      { label: "Invert Selection", accelerator: "CmdOrCtrl+Shift+I", command: "invertSelection" },
      // Settings, at the foot of Edit where Windows and Linux apps keep it.
      // A Mac has it in the application menu instead.
      //
      // On a Mac, AppKit ends any menu named Edit with rows of its own:
      // Writing Tools and AutoFill, which nothing an app does keeps out,
      // and Start Dictation and Emoji & Symbols, which a user default each
      // can keep out. The template adds no Emoji & Symbols of its own,
      // since the system's is the same palette under the same key, and
      // main.ts sets the default against Dictation, which has nothing
      // here to dictate into.
      ...(isMac ? [] : [separator, SETTINGS]),
    ],
  };

  /*
   * Named for the panel it pairs with: what is in here is what is in
   * there and in the Document panel, the whole sheet. Apply Crop is not: it was the crop tool's
   * Enter, which is also its Apply button, and a tool's gesture is not a
   * command on the document.
   */
  const document: MenuNode = {
    label: "Document",
    submenu: [
      { label: "Canvas Size…", command: "canvasSize" },
      { label: "Font Browser…", command: "showFonts" },
      { label: "Hotkey Editor…", command: "showHotkeys" },
      separator,
      { label: "Crop to Selection", command: "cropSelection", enabled: state.hasSelection },
      // Always on, as Clear Canvas is: whether there is art to crop to
      // would be a scan of every layer each time the menu state is sent,
      // which is every pointer move. It says so on the status bar instead.
      { label: "Crop to Content", command: "cropContent" },
      separator,
      // What is in the cells, every layer at once, least to most
      // destructive. Always on, as the crops are, for the same reason; each
      // says when it found nothing to change, on the status bar.
      // Replace Default Colors… stood first here, and is out of the menu
      // for now as too fringe; its command and dialog are kept, so
      // `{ label: "Replace Default Colors…", command: "replaceDefaultColors" }`
      // puts it back.
      { label: "Remove Colors", command: "removeColors" },
      { label: "Remove Attributes", command: "removeAttributes" },
      separator,
      // On its own: it is the one of these reached for often, and the one
      // that takes everything.
      { label: "Clear Canvas", command: "clearCanvas" },
      separator,
      // Masking the frame is the Frame panel's, beside the rest of the
      // frame's settings; as a menu row it was a second switch for a
      // setting only that panel explains.
      checkbox("Use Frame", state.frameEnabled, "toggleFrame"),
      separator,
      // A picture to trace from, kept in the plate, so with the rest of
      // the sheet rather than in File beside Open, which it is not: a
      // picture is not a document. Named as the Reference tool's options
      // bar names it; Remove is also there, and here for any other tool.
      // Showing it is a switch, and in View with the others.
      { label: "Open Reference Image…", command: "openReference" },
      { label: "Clear Reference Image", command: "clearReference", enabled: state.hasReference },
    ],
  };

  const layer: MenuNode = {
    label: "Layer",
    submenu: [
      { label: "New Layer", accelerator: "CmdOrCtrl+Shift+N", command: "newLayer" },
      { label: "Duplicate Layer", accelerator: "CmdOrCtrl+J", command: "duplicateLayer" },
      { label: "Delete Layer", command: "deleteLayer", enabled: state.canDeleteLayer },
      // A dialog rather than the panel's field, which a folded panel does
      // not have. Without F2: the function keys are the character hotkeys,
      // and F2 renames only from the layer's name in the panel.
      { label: "Rename Layer…", command: "renameLayer" },
      separator,
      {
        label: "Move Layer Up",
        accelerator: "CmdOrCtrl+]",
        command: "moveLayerUp",
        enabled: state.canMoveLayerUp,
      },
      {
        label: "Move Layer Down",
        accelerator: "CmdOrCtrl+[",
        command: "moveLayerDown",
        enabled: state.canMoveLayerDown,
      },
      {
        label: "Merge Down",
        accelerator: "CmdOrCtrl+E",
        command: "mergeDown",
        enabled: state.canMoveLayerDown,
      },
      separator,
      {
        label: "Mask",
        submenu: [
          { label: "From Selection", command: "maskFromSelection", enabled: state.hasSelection },
          { label: "To Selection", command: "maskToSelection", enabled: state.layerHasMask },
          separator,
          { label: "Invert Mask", command: "invertMask", enabled: state.layerHasMask },
          { label: "Clear Mask", command: "clearMask", enabled: state.layerHasMask },
          separator,
          // The mask button on the layer's row.
          {
            ...checkbox("Use Mask", state.layerHasMask && state.maskEnabled, "toggleLayerMask"),
            enabled: state.layerHasMask,
          },
        ],
      },
      separator,
      // The active layer's eye, then the Background's, which is also the
      // transparency view: with it off the art stands on a checker.
      checkbox("Show Layer", state.layerVisible, "toggleLayerVisible"),
      checkbox("Show Background", state.backgroundVisible, "toggleBackground"),
      // The red wash over what the active layer's mask hides. With the
      // layer's other Show items rather than View's overlays: it is about
      // this layer, as they are. Use Mask, in the Mask submenu, turns the
      // mask itself on and off; this only shows it.
      checkbox("Show Layer Mask", state.showMask, "toggleMask", "CmdOrCtrl+\\"),
    ],
  };

  /*
   * Named for the panel it pairs with, and only what can be done without
   * looking at it: choosing a theme and opening the window. Saving,
   * importing and exporting a theme are done in the Theme Editor, on
   * the theme in view, and the brush colours' Swap and Default are done
   * in the panel, where they are seen to change.
   */
  const themeItem = (theme: MenuTheme) =>
    radio(theme.label, theme.id === state.themeId, `${THEME_COMMAND}${theme.id}`);
  const colors: MenuNode = {
    label: "Colors",
    submenu: [
      {
        label: "Theme",
        submenu: [
          ...(state.missingTheme ? [themeItem(state.missingTheme), separator] : []),
          ...state.builtInThemes.map(themeItem),
          ...(state.savedThemes.length > 0 ? [separator, ...state.savedThemes.map(themeItem)] : []),
        ],
      },
      { label: "Theme Editor…", command: "showThemes" },
    ],
  };

  const view: MenuNode = {
    label: "View",
    submenu: [
      { label: "Zoom In", accelerator: "CmdOrCtrl+Plus", command: "zoomIn" },
      { label: "Zoom Out", accelerator: "CmdOrCtrl+-", command: "zoomOut" },
      { label: "Actual Size", accelerator: "CmdOrCtrl+0", command: "zoomReset" },
      { label: "Fit to Window", accelerator: "CmdOrCtrl+9", command: "zoomFit" },
      {
        label: "Zoom Level",
        submenu: ZOOM_LEVELS.map((level) => ({ label: `${level}%`, command: `zoom${level}` })),
      },
      separator,
      // What is drawn on the canvas without being part of it, one level
      // down, as Photoshop's and Aseprite's View > Show are: the tool
      // column has buttons for the ones reached for most, which show their
      // keys, and the submenu keeps View the same length however many
      // there are. Those with a button first, in the column's order. The
      // ruler marks and splines take Shift on the grid's and the guides'
      // keys, so the four kinds of line sit on two keys. Clear All Marks
      // is on the rulers' own menu, and the mask's wash in Layer.
      {
        label: "Show",
        submenu: [
          checkbox("Cell Grid", state.showGrid, "toggleGrid", "CmdOrCtrl+'"),
          checkbox("Composition Guides", state.showGuides, "toggleGuides", "CmdOrCtrl+;"),
          {
            ...checkbox("Reference Image", state.showReference, "toggleReference", "CmdOrCtrl+/"),
            enabled: state.hasReference,
          },
          checkbox("Ruler Marks", state.showRulerMarks, "toggleRulerMarks", "CmdOrCtrl+Shift+;"),
          checkbox("Splines", state.showSplines, "toggleSplines", "CmdOrCtrl+Shift+'"),
        ],
      },
      // Beside Show rather than in it: an item with a checkmark cannot
      // also open a submenu, and two levels down is too far. Named as its
      // switch in Show is, so the two are read as one thing; the Guides
      // button's right-click has the same list.
      {
        label: "Composition Guides",
        submenu: GUIDE_DIVISIONS.map(({ divisions, label }) =>
          radio(label, state.guideDivisions === divisions, guideDivisionsCommand(divisions)),
        ),
      },
      // How all of it is drawn, rather than something added to it: a
      // submenu, so the menu stays as long however many views there are.
      {
        label: "Display Mode",
        submenu: [
          ...CANVAS_VIEWS.map(({ view, label }) =>
            radio(label, state.canvasView === view, canvasViewCommand(view)),
          ),
          separator,
          {
            label: "Next Display Mode",
            accelerator: "CmdOrCtrl+Shift+G",
            command: "nextCanvasView",
          },
        ],
      },
      separator,
      // The two floating windows and the sidebar: what is shown beside
      // the canvas rather than on it. Named for what choosing them does,
      // Show or Hide, as a Mac app's View > Show Sidebar is, rather than a
      // bare name with a tick, which read as a heading. The preview cannot
      // have F7, as other editors give it: the function keys are the
      // character hotkeys. The Text tool's cursor and Animate Blinking are
      // not here: they are settings, and Settings has them.
      showHide("Preview Window", state.showPreview, "togglePreview", "CmdOrCtrl+Shift+P"),
      showHide("Character Lookup", state.showLookup, "toggleLookup"),
      showHide("Sidebar", state.showSidebar, "toggleSidebar", "CmdOrCtrl+."),
      separator,
      // The window's light or dark chrome. A setting, which View otherwise
      // leaves to Settings, but one reached for often enough to want a
      // key, laid out as Display Mode is. Next Appearance turns to the
      // other of light and dark from the one showing, Match System
      // included, rather than stepping the three settings, where a press
      // could change nothing on screen.
      {
        label: "Appearance",
        submenu: [
          ...APPEARANCES.map(({ appearance, label }) =>
            radio(label, state.appearance === appearance, appearanceCommand(appearance)),
          ),
          separator,
          {
            label: "Next Appearance",
            accelerator: "CmdOrCtrl+Alt+Shift+D",
            command: "nextAppearance",
          },
        ],
      },
      // The grey round the canvas, beside the chrome's appearance, as
      // Settings has the two.
      {
        label: "Canvas Backdrop",
        submenu: BACKDROPS.map(({ backdrop, label }) =>
          radio(label, state.backdrop === backdrop, backdropCommand(backdrop)),
        ),
      },
      // Full screen, from whoever is going to supply it anyway.
      //
      // AppKit puts an "Enter Full Screen" of its own into whichever menu
      // is named View. Two earlier attempts kept a row of the template's
      // and tried to suppress the system's with the
      // `NSFullScreenMenuItemEverywhere` user default, and both times two
      // rows survived. (The default does take when it is in the app's
      // domain before launch -- a dev run with it left over showed no
      // full-screen row at all -- so the attempts most likely set it too
      // late.) The system's row is the better of the two in any case. It
      // says Enter or Exit rather than Toggle, which is
      // the state the window is actually in; it sits at the foot of the
      // menu, where every Mac app keeps it; and it carries Globe-F, which
      // is the shortcut this version of macOS has settled on. So macOS
      // supplies the only one there, and the template supplies the only one
      // everywhere else, where nothing is inserted and F11 is the custom.
      // A browser has its own.
      ...(isMac || web ? [] : [separator, { role: "togglefullscreen" }]),
      ...(isDev ? [separator, { role: "reload" }, { role: "toggleDevTools" }] : []),
    ],
  };

  const template: MenuNode[] = [
    file,
    edit,
    document,
    layer,
    colors,
    view,
    ...desktop({ label: "Window", role: "windowMenu" }),
    {
      label: "Help",
      // The system's, which gives a Mac its search field. A page has none.
      ...(web ? {} : { role: "help" }),
      submenu: [
        // Out to the project on GitHub, in the browser.
        { label: "Report an Issue", command: "reportIssue" },
        { label: "Release Notes", command: "releaseNotes" },
        separator,
        // Where the reference images are kept, so the folder can be looked
        // at and tidied by hand: the app never deletes one itself. A browser
        // keeps them inside the plate.
        ...desktop({
          label: isMac ? "Show Reference Images in Finder" : "Show Reference Images Folder",
          command: "showReferenceImages",
        }),
        // For when something worked out from the machine has gone stale:
        // everything in src/ui/caches.ts, worked out again when next wanted.
        { label: "Clear Cached Data", command: "clearCachedData" },
        // On a Mac, About lives in the application menu. Everywhere else
        // it is here.
        ...(isMac ? [] : [separator, { label: `About ${ctx.appName}`, command: "showAbout" }]),
      ],
    },
  ];

  if (isMac) {
    template.unshift({
      label: ctx.appName,
      submenu: [
        // The app's own About rather than the system's panel, which set
        // the strings it was given in three sizes and two typefaces.
        { label: `About ${ctx.appName}`, command: "showAbout" },
        separator,
        SETTINGS,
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
