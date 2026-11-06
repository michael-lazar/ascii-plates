/**
 * Window geometry, remembered between launches.
 *
 * Stored as JSON in the user data directory. A missing or unreadable file
 * is not worth reporting: the window simply opens at its default size.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { app, type BrowserWindow, type Rectangle, screen } from "electron";

export interface WindowState {
  bounds: Rectangle;
  maximized: boolean;
}

const DEFAULT_SIZE = { width: 1280, height: 840 };
const FILE = "window-state.json";

function statePath(): string {
  return path.join(app.getPath("userData"), FILE);
}

/** True when a rectangle is at least partly on a display that still exists. */
function isOnScreen(bounds: Rectangle): boolean {
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return (
      bounds.x < area.x + area.width &&
      bounds.x + bounds.width > area.x &&
      bounds.y < area.y + area.height &&
      bounds.y + bounds.height > area.y
    );
  });
}

export function loadWindowState(): WindowState {
  const fallback: WindowState = {
    bounds: { x: 0, y: 0, ...DEFAULT_SIZE },
    maximized: false,
  };

  try {
    const parsed = JSON.parse(readFileSync(statePath(), "utf8")) as Partial<WindowState>;
    const bounds = parsed.bounds;
    if (
      !bounds ||
      typeof bounds.width !== "number" ||
      typeof bounds.height !== "number" ||
      typeof bounds.x !== "number" ||
      typeof bounds.y !== "number"
    ) {
      return fallback;
    }
    // A display may have been unplugged since the last run.
    if (!isOnScreen(bounds)) return fallback;
    return { bounds, maximized: parsed.maximized === true };
  } catch {
    return fallback;
  }
}

export function trackWindowState(window: BrowserWindow): void {
  const save = () => {
    try {
      const state: WindowState = {
        // getNormalBounds reports the restored size, not the maximized one.
        bounds: window.getNormalBounds(),
        maximized: window.isMaximized(),
      };
      writeFileSync(statePath(), JSON.stringify(state));
    } catch {
      // A read-only or full disk should not interrupt the user.
    }
  };

  window.on("resize", save);
  window.on("move", save);
  window.on("close", save);
}
