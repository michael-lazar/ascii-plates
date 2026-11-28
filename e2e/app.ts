/**
 * Launching the real desktop app for an end-to-end test.
 *
 * Three things make Electron awkward to drive, and all three are handled
 * here rather than in each test:
 *
 *  - The unsaved-changes alert is a *native* modal raised with
 *    `dialog.showMessageBoxSync`. Playwright cannot see it, and because it
 *    is synchronous it blocks the main process -- so a test that leaves the
 *    document dirty hangs on close rather than failing. Every dialog is
 *    stubbed in the main process before the window is touched.
 *  - `app.requestSingleInstanceLock()` means a second launch quits
 *    immediately instead of opening a window. A run that leaks a process
 *    therefore breaks the *next* run with a confusing "no window" timeout,
 *    so teardown kills the process rather than politely asking.
 *  - Window bounds and preferences are written to the user profile. Each
 *    run gets a throwaway profile so it cannot disturb a real install.
 */

import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type ElectronApplication, _electron as electron, type Page } from "@playwright/test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Where launched process ids are recorded.
 *
 * A test that fails before its teardown runs leaves an Electron behind,
 * and a leaked app outlives the run that made it. Global teardown reads
 * this and signals anything still alive -- by pid, so a copy of the app
 * the user happens to be running themselves is never touched.
 */
export const PID_LOG = path.join(tmpdir(), "ascii-plates-e2e-pids");

/**
 * The Electron binary, asked for rather than guessed at.
 *
 * The whole of what the `electron` package exports is the absolute path
 * to the binary it installed, so resolving the package finds it wherever
 * it actually is -- and takes the per-platform layout of that path with
 * it, which is three lines nobody here has to keep right.
 *
 * This was a path joined onto `ROOT`, which assumed the packages sit in
 * the directory the tests are being run from. In a git worktree they do
 * not: its own `node_modules` holds nothing but build caches, and
 * everything is resolved from the checkout above it. Every other import
 * in the suite already worked that way; only this one looked by hand,
 * and so only this one could not find Electron.
 */
const EXECUTABLE = createRequire(import.meta.url)("electron") as unknown as string;

/** What a stubbed native dialog should answer. */
export interface DialogPlan {
  /** Index of the button the unsaved-changes alert "clicks". Default 2, Don't Save. */
  messageBoxResponse?: number;
  /** Path the save dialog returns, or null to cancel. */
  savePath?: string | null;
  /** Paths the open dialog returns, or null to cancel. */
  openPaths?: string[] | null;
}

export interface LaunchedApp {
  app: ElectronApplication;
  window: Page;
  /** Console errors and uncaught exceptions seen since launch. */
  errors: string[];
  /** A scratch directory that is removed on close. */
  tempDir: string;
  /** Replace what the native dialogs answer, mid-test. */
  planDialogs: (plan: DialogPlan) => Promise<void>;
  close: () => Promise<void>;
  /**
   * Kill the app outright, as a crash or a force quit would: nothing in
   * it runs on the way out. The scratch directory, profile and all, is
   * kept, for `launchApp` to start again from.
   */
  crash: () => Promise<void>;
}

/** Install dialog stubs in the main process. */
async function installDialogStubs(app: ElectronApplication, plan: DialogPlan): Promise<void> {
  await app.evaluate(({ dialog }, options) => {
    const response = options.messageBoxResponse ?? 2;
    dialog.showMessageBoxSync = () => response;
    dialog.showMessageBox = async () => ({ response, checkboxChecked: false });
    dialog.showErrorBox = () => {};
    dialog.showSaveDialog = async () => ({
      canceled: options.savePath === null,
      filePath: options.savePath ?? undefined,
    });
    dialog.showOpenDialog = async () => ({
      canceled: options.openPaths === null,
      filePaths: options.openPaths ?? [],
    });
  }, plan);
}

export async function launchApp(
  plan: DialogPlan = {},
  /** A scratch directory left by `crash`, to launch again on the same profile. */
  reuse?: string,
): Promise<LaunchedApp> {
  const tempDir = reuse ?? mkdtempSync(path.join(tmpdir(), "ascii-plates-e2e-"));
  const errors: string[] = [];

  const app = await electron.launch({
    executablePath: EXECUTABLE,
    // A throwaway Chromium profile, so window bounds and preferences from a
    // real install are neither read nor overwritten.
    args: [ROOT, `--user-data-dir=${path.join(tempDir, "profile")}`],
    cwd: ROOT,
    timeout: 60_000,
    // The window still renders and still answers to the driver; it just
    // never appears, so a run does not take over the screen. Set
    // ASCII_PLATES_HEADLESS=0 to watch a run happen.
    env: { ...process.env, ASCII_PLATES_HEADLESS: process.env.ASCII_PLATES_HEADLESS ?? "1" },
  });

  // Before anything can raise one.
  await installDialogStubs(app, plan);

  const window = await app.firstWindow({ timeout: 30_000 });
  window.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  window.on("pageerror", (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  // The renderer also guards unsaved work with `beforeunload`, which arrives
  // as a DOM dialog. Left unanswered it blocks the page.
  window.on("dialog", (dialog) => {
    void dialog.accept().catch(() => {
      // The dialog can be gone already; nothing to do.
    });
  });

  await window.waitForLoadState("domcontentloaded");
  await window.locator(".canvas-area canvas").waitFor({ state: "visible", timeout: 15_000 });
  // A window opens with the sidebar collapsed, and the tests are of the
  // panels docked in it. The click is dispatched bare, with no press
  // before it: a press would let go of whatever the footer says at launch.
  await window.getByRole("button", { name: "Sidebar", exact: true }).dispatchEvent("click");

  // Captured now: once the app is closed, `app.process()` throws.
  const child = app.process();
  if (child.pid !== undefined) appendFileSync(PID_LOG, `${child.pid}\n`);

  const close = async () => {
    // Every step is guarded and the kill lives in `finally`: a teardown that
    // throws part-way through used to leave the app running, and a leaked
    // Electron is the one failure that outlives its own test run.
    try {
      // `app.exit` skips the close handlers, so a dirty document cannot
      // raise the native alert and wedge the process on the way out.
      await app.evaluate(({ app: electronApp }) => {
        electronApp.exit(0);
      });
    } catch {
      // Already gone, or refusing to answer. The kill below settles it.
    }
    try {
      await app.close();
    } catch {
      // Already gone.
    } finally {
      // `exitCode` is the only reliable sign of death: `killed` merely
      // records that a signal was sent, and Playwright sends one during
      // close whether or not the process actually went away.
      if (child.exitCode === null && child.pid !== undefined) {
        try {
          child.kill("SIGKILL");
        } catch {
          // Already gone.
        }
      }
      rmSync(tempDir, { recursive: true, force: true });
    }
  };

  const crash = async () => {
    if (child.exitCode !== null) return;
    const gone = new Promise<void>((resolve) => child.once("exit", () => resolve()));
    child.kill("SIGKILL");
    await gone;
  };

  return {
    app,
    window,
    errors,
    tempDir,
    planDialogs: (next) => installDialogStubs(app, next),
    close,
    crash,
  };
}

/**
 * Send a command down the native menu channel, as the OS menu would.
 *
 * Driving the real menu bar is not possible from the renderer side, and on
 * macOS it is not part of the window at all -- but the menu's only job is
 * to put a command on this channel, so this exercises everything below it.
 */
export async function sendMenuCommand(app: ElectronApplication, command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    const [window] = BrowserWindow.getAllWindows();
    window?.webContents.send("menu", name);
  }, command);
}

/** Hand the renderer a file, as Finder or Open Recent would. */
export async function sendOpenFile(
  app: ElectronApplication,
  file: { path: string; contents: string },
): Promise<void> {
  await app.evaluate(({ BrowserWindow }, payload) => {
    const [window] = BrowserWindow.getAllWindows();
    window?.webContents.send("open-file", payload);
  }, file);
}
