/**
 * The program's names, its one line, and where it lives.
 *
 * Which name goes where is in docs/style/brand.md. In short: the name
 * with its fish wherever a name is shown, and the plain name only where
 * the system shows it (the macOS menu bar and Dock) and in menu items
 * that name the program. The fish is typed, never an emoji: the emoji
 * fish is the icon's, and the two never sit on one line.
 */

import { version } from "../../package.json";

export const APP_NAME = "[><((('>] Ascii Plates";
/** The name without its fish: the menu bar's, and a menu item's. */
export const APP_NAME_PLAIN = "Ascii Plates";
export const APP_TAGLINE = "A Unicode art editor for plain text and ANSI.";
export const APP_VERSION = version;

export const REPO_URL = "https://github.com/michael-lazar/ascii-plates";
/** The repository's address as shown, without the scheme. */
export const REPO_LABEL = "github.com/michael-lazar/ascii-plates";
/** What changed in each release, kept as a changelog in the repository. */
export const RELEASE_NOTES_URL = `${REPO_URL}/blob/main/CHANGELOG.md`;
export const COPYRIGHT = "© 2026 Michael Lazar";
export const LICENSE_NAME = "Human Software License 1.0.0";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE.md`;

/**
 * A new issue with the version and the platform already in it, below a
 * gap for the report itself. Saves asking which version on every one.
 */
export function newIssueUrl(): string {
  // The desktop bridge, asked directly: useDesktopMenu imports this module.
  const host =
    typeof window !== "undefined" && window.asciiPlates !== undefined ? "desktop" : "browser";
  const agent = typeof navigator === "undefined" ? "" : ` · ${navigator.userAgent}`;
  const body = `\n\n---\n${APP_NAME_PLAIN} ${APP_VERSION} (${host})${agent}`;
  return `${REPO_URL}/issues/new?body=${encodeURIComponent(body)}`;
}

/**
 * Open a page in the browser. In the desktop app the host turns a new
 * window into the system browser, so this is the same call in both.
 */
export function openLink(url: string): void {
  window.open(url, "_blank", "noopener");
}
