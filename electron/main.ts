/**
 * Electron main process.
 *
 * The renderer is the same build the browser gets. Everything the desktop
 * adds -- real file dialogs, overwrite-in-place saving, a native menu --
 * arrives through the narrow bridge in preload.ts.
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  type MenuItemConstructorOptions,
} from "electron";

const isMac = process.platform === "darwin";
const devServerUrl = process.env.VITE_DEV_SERVER_URL;

const PLATE_FILTER = { name: "Ascii Plate", extensions: ["plate"] };
const TEXT_FILTERS = [
  { name: "Text", extensions: ["txt", "ans", "asc"] },
  { name: "All Files", extensions: ["*"] },
];

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#c0c0c0",
    title: "Ascii Plates",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (devServerUrl) void mainWindow.loadURL(devServerUrl);
  else void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

/** Ask the renderer to run one of its own menu commands. */
function send(command: string): void {
  mainWindow?.webContents.send("menu", command);
}

function buildMenu(): void {
  const fileMenu: MenuItemConstructorOptions = {
    label: "File",
    submenu: [
      {
        label: "New",
        accelerator: "CmdOrCtrl+N",
        click: () => {
          send("new");
        },
      },
      {
        label: "Open…",
        accelerator: "CmdOrCtrl+O",
        click: () => {
          send("open");
        },
      },
      { type: "separator" },
      {
        label: "Save",
        accelerator: "CmdOrCtrl+S",
        click: () => {
          send("save");
        },
      },
      {
        label: "Save As…",
        accelerator: "CmdOrCtrl+Shift+S",
        click: () => {
          send("saveAs");
        },
      },
      { type: "separator" },
      {
        label: "Export Text…",
        click: () => {
          send("exportTxt");
        },
      },
      {
        label: "Export ANSI…",
        click: () => {
          send("exportAns");
        },
      },
      {
        label: "Export PNG…",
        accelerator: "CmdOrCtrl+E",
        click: () => {
          send("exportPng");
        },
      },
      { type: "separator" },
      isMac ? { role: "close" } : { role: "quit" },
    ],
  };

  // Standard roles so clipboard shortcuts work inside text fields; the
  // canvas has its own handling and sees these keys first.
  const editMenu: MenuItemConstructorOptions = {
    label: "Edit",
    submenu: [
      {
        label: "Undo",
        accelerator: "CmdOrCtrl+Z",
        click: () => {
          send("undo");
        },
      },
      {
        label: "Redo",
        accelerator: "CmdOrCtrl+Shift+Z",
        click: () => {
          send("redo");
        },
      },
      { type: "separator" },
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      { type: "separator" },
      {
        label: "Select All",
        accelerator: "CmdOrCtrl+A",
        click: () => {
          send("selectAll");
        },
      },
      {
        label: "Deselect",
        accelerator: "CmdOrCtrl+D",
        click: () => {
          send("deselect");
        },
      },
    ],
  };

  const viewMenu: MenuItemConstructorOptions = {
    label: "View",
    submenu: [
      {
        label: "Zoom In",
        accelerator: "CmdOrCtrl+Plus",
        click: () => {
          send("zoomIn");
        },
      },
      {
        label: "Zoom Out",
        accelerator: "CmdOrCtrl+-",
        click: () => {
          send("zoomOut");
        },
      },
      {
        label: "Actual Size",
        accelerator: "CmdOrCtrl+0",
        click: () => {
          send("zoomReset");
        },
      },
      { type: "separator" },
      {
        label: "Toggle Grid",
        click: () => {
          send("toggleGrid");
        },
      },
      {
        label: "Toggle Guides",
        click: () => {
          send("toggleGuides");
        },
      },
      { type: "separator" },
      { role: "reload" },
      { role: "toggleDevTools" },
      { role: "togglefullscreen" },
    ],
  };

  const template: MenuItemConstructorOptions[] = [fileMenu, editMenu, viewMenu];
  if (isMac) template.unshift({ role: "appMenu" });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle(
  "plate:save",
  async (_event, contents: string, suggestedName: string, currentPath: string | null) => {
    let target = currentPath;
    if (!target) {
      const result = await dialog.showSaveDialog({
        defaultPath: suggestedName,
        filters: [PLATE_FILTER],
      });
      if (result.canceled || !result.filePath) return null;
      target = result.filePath;
    }
    await writeFile(target, contents, "utf8");
    return target;
  },
);

ipcMain.handle("plate:open", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [PLATE_FILTER, ...TEXT_FILTERS],
  });
  const target = result.filePaths[0];
  if (result.canceled || !target) return null;
  return { path: target, contents: await readFile(target, "utf8") };
});

ipcMain.handle("plate:saveText", async (_event, contents: string, suggestedName: string) => {
  const result = await dialog.showSaveDialog({
    defaultPath: suggestedName,
    filters: TEXT_FILTERS,
  });
  if (result.canceled || !result.filePath) return null;
  await writeFile(result.filePath, contents, "utf8");
  return result.filePath;
});

ipcMain.handle("plate:saveBinary", async (_event, data: Uint8Array, suggestedName: string) => {
  const result = await dialog.showSaveDialog({
    defaultPath: suggestedName,
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (result.canceled || !result.filePath) return null;
  await writeFile(result.filePath, Buffer.from(data));
  return result.filePath;
});

void app.whenReady().then(() => {
  buildMenu();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
