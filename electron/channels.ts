/**
 * IPC channel names, shared by the main process and the preload script so
 * the two cannot drift apart.
 */

export const CHANNELS = {
  savePlate: "plate:save",
  /** Show the Open dialog. The main process decides which window the file goes to. */
  openPlate: "plate:open",
  /** Open a file by its path, as a drop on the window does. */
  openPath: "plate:openPath",
  /** Open a new, empty window. */
  newWindow: "window:new",
  saveText: "plate:saveText",
  saveBinary: "plate:saveBinary",
  /** Choose a theme to import, in the Open dialog with its own file type. */
  chooseTheme: "theme:choose",
  /** Save an exported theme, in the Save dialog with its own file type. */
  saveTheme: "theme:save",
  documentState: "plate:documentState",
  /** The host telling a page whether its window is full screen. */
  fullScreen: "window:fullScreen",
  menu: "menu",
  /** The keys that just chose a menu command, so the page can show them on a button. */
  menuAccelerator: "menu:accelerator",
  /** The renderer telling the menu which switches are on. */
  menuState: "menu:state",
  openFile: "open-file",
  readPlate: "plate:read",
  /** Ask whether to save unsaved changes before they would be replaced. */
  askToSave: "plate:askToSave",
  /** Ask before Revert to Saved throws changes away. */
  confirmRevert: "plate:confirmRevert",
  /** Pick a reference image in the system's Open dialog. */
  chooseReference: "reference:choose",
  /** Ask before opening text cut down to the largest canvas. */
  confirmCut: "plate:confirmCut",
  /** A window's unsaved changes, to be kept on disk in case of a crash. */
  writeRecovery: "recovery:write",
  /** A window that could not read the recovery copy it was handed. */
  abandonRecovery: "recovery:abandon",
  /** Unsaved changes brought back from a recovery copy, for a window to show. */
  recover: "recovery:recovered",
  /** A window telling the host what it copied, for the others. */
  shareClipboard: "clipboard:share",
  /** The host passing on what another window copied. */
  clipboard: "clipboard:copied",
  /** Keep a reference image in the app's folder, and learn its name. */
  keepReference: "reference:keep",
  /** A kept reference image's bytes, by its name. */
  readReference: "reference:read",
  /** Open the folder the reference images are kept in. */
  showReferences: "reference:show",
  /** Which fonts Chromium drew an element with. */
  renderedFonts: "fonts:rendered",
  /** Open the system's own place for adding and removing fonts. */
  openFontManager: "fonts:manage",
  /** Whether the next launch reopens the documents open at quit. */
  getReopenDocuments: "settings:getReopenDocuments",
  setReopenDocuments: "settings:setReopenDocuments",
  /** Whether the agent bridge is listening, asked and set from Settings. */
  getAgentBridge: "settings:getAgentBridge",
  setAgentBridge: "settings:setAgentBridge",
  /** Appearance (system, light or dark), from the page, for the native chrome. */
  setAppearance: "settings:setAppearance",
} as const;

/**
 * How tall the strip is that the page draws for a title bar on macOS. The
 * native one is this tall on macOS 26, and a little shorter before it.
 */
export const MAC_TITLE_BAR_HEIGHT = 32;

/**
 * The command-line switch a window's page is told its Untitled name by:
 * Untitled, Untitled 2 and on, so two empty windows can be told apart.
 */
export const UNTITLED_ARG = "--ascii-plates-untitled=";
