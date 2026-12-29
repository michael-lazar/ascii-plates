/**
 * The program's names, its one line, and where it lives.
 *
 * Which name goes where is in docs/style/brand.md. In short: the fish
 * alone heads the browser's menu bar, and the plain name goes everywhere
 * else in the app, the tab title among them. The fish is typed, never an
 * emoji, here and in the icons alike.
 */

import { version } from "../../package.json";

/** The fish, which stands for the name at the head of the browser's menu bar. */
export const APP_MARK = "[><((('>]";
/** The name without its fish: the tab title's, and a menu item's. */
export const APP_NAME_PLAIN = "Ascii Plates";
export const APP_TAGLINE = "A modern unicode art editor.";
export const APP_VERSION = version;

// Set by vite.config.ts. The tests run under their own config, without them.
declare const __BUILD_TIME__: string | undefined;
declare const __BUILD_COMMIT__: string | undefined;

/** When and from what commit this build was made, or null outside a build. */
export const APP_BUILD =
  typeof __BUILD_TIME__ === "undefined" || typeof __BUILD_COMMIT__ === "undefined"
    ? null
    : { time: __BUILD_TIME__, commit: __BUILD_COMMIT__ };

export const REPO_URL = "https://github.com/michael-lazar/ascii-plates";
/** The repository's address as shown, without the scheme. */
export const REPO_LABEL = "github.com/michael-lazar/ascii-plates";
export const RELEASES_URL = `${REPO_URL}/releases`;
/** The ascii.mozz.us homepage, which the web build lives on and links home to. */
export const HOMEPAGE_URL = "https://ascii.mozz.us";
/** The homepage's address as shown, without the scheme. */
export const HOMEPAGE_LABEL = "ascii.mozz.us";
export const COPYRIGHT = "© 2026 Michael Lazar";
export const LICENSE_NAME = "Human Software License 1.0.0";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE.md`;
/**
 * The tool column's icons, credited under the app's own license. The MIT
 * text ships with the build too, in public/licenses.
 */
export const ICONS_CREDIT = "Tool icons from Fluent UI System Icons";
export const ICONS_LICENSE = "MIT License, © Microsoft Corporation";
export const ICONS_URL = "https://github.com/microsoft/fluentui-system-icons";

/**
 * A new issue with the version, the commit and the platform already in it, below a
 * gap for the report itself. Saves asking which version on every one.
 */
export function newIssueUrl(): string {
  // The desktop bridge, asked directly: useDesktopMenu imports this module.
  const host =
    typeof window !== "undefined" && window.asciiPlates !== undefined ? "desktop" : "browser";
  const agent = typeof navigator === "undefined" ? "" : ` · ${navigator.userAgent}`;
  const commit = APP_BUILD === null ? "" : ` (commit ${APP_BUILD.commit})`;
  const body = `\n\n---\n${APP_NAME_PLAIN} ${APP_VERSION}${commit} (${host})${agent}`;
  return `${REPO_URL}/issues/new?body=${encodeURIComponent(body)}`;
}

/**
 * Open a page in the browser. In the desktop app the host turns a new
 * window into the system browser, so this is the same call in both.
 */
export function openLink(url: string): void {
  window.open(url, "_blank", "noopener");
}
