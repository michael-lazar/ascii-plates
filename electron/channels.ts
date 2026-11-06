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
  openFile: "open-file",
} as const;
