/**
 * IPC channel names, shared by the main process and the preload script so
 * the two cannot drift apart.
 */

export const CHANNELS = {
  savePlate: "plate:save",
  openPlate: "plate:open",
  saveText: "plate:saveText",
  saveBinary: "plate:saveBinary",
  documentState: "plate:documentState",
  menu: "menu",
  /** The renderer telling the menu which switches are on. */
  menuState: "menu:state",
  openFile: "open-file",
  readPlate: "plate:read",
  /** Ask whether to save unsaved changes before they would be replaced. */
  askToSave: "plate:askToSave",
  /** Ask before Revert to Saved throws changes away. */
  confirmRevert: "plate:confirmRevert",
  /** Which fonts Chromium drew an element with. */
  renderedFonts: "fonts:rendered",
} as const;
