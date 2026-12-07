/**
 * The machine's monospace families, where the browser will say.
 *
 * Lifted out of the View panel when the font moved to the Document panel (now Font),
 * so the panel is about the plate and this is about the machine.
 */

import { useCallback, useEffect, useState } from "react";
import { isMonospaced } from "@/render/metrics";
import {
  canListFonts,
  fontsBlocked,
  haveInstalledFonts,
  installedFonts,
  type LocalFont,
  onFontsRead,
} from "@/ui/fonts";

/**
 * Where the list stands. There is no stand-in list while it loads: the
 * select shows the plate's own font, and the one thing it can honestly
 * say about the rest.
 */
export type FontListStatus = "loading" | "ready" | "unavailable";

export interface SystemFonts {
  /** Installed fixed-pitch families, sorted. Empty until the list is ready. */
  families: string[];
  status: FontListStatus;
  /** Whether this browser lists fonts at all. Where it does not, no refresh will help. */
  canList: boolean;
  /**
   * Whether the browser has been told not to list fonts for this site. It
   * does not ask again, so a refresh will not help until that is undone.
   */
  blocked: boolean;
  /** Read the list again, or null where the browser will not list fonts. */
  refresh: (() => void) | null;
}

/**
 * What a list says in place of the installed fonts while it has none to
 * show, beside the button that would fill it, named as `button` so the
 * note can say to press it. Null once it has them.
 */
export function fontListNote(
  status: FontListStatus,
  canList: boolean,
  blocked: boolean,
  button: string,
): string | null {
  if (!canList) return "This browser does not allow font access";
  if (status === "loading") return "Loading…";
  if (status !== "unavailable") return null;
  // An empty list on its own reads as a fault, so each says what to do.
  // Once blocked the browser will not ask again: it has to be undone in
  // the site's settings first.
  return blocked
    ? `Allow fonts in site settings, then press ${button}`
    : `Press ${button} to list installed fonts`;
}

/**
 * Whether the button that reads the fonts would ask the browser for them,
 * and so is named for that rather than for refreshing a list.
 */
export function asksForFontAccess(
  status: FontListStatus,
  canList: boolean,
  blocked: boolean,
): boolean {
  return canList && status === "unavailable" && !blocked;
}

/** Whether each family measured is fixed-pitch, kept so a family is measured once. */
const pitches = new Map<string, boolean>();

/** Keep the installed list to the faces a grid can actually be drawn in. */
function monospacedOnly(families: string[]): string[] {
  const measurer = document.createElement("canvas").getContext("2d");
  if (!measurer) return families;
  return families.filter((family) => {
    let fixed = pitches.get(family);
    if (fixed === undefined) {
      fixed = isMonospaced(family, measurer);
      pitches.set(family, fixed);
    }
    return fixed;
  });
}

/** How long a reading stands before the window coming forward asks for another. */
const REREAD_AFTER_MS = 2000;

let lastRead = 0;
let watching = 0;

/**
 * Read the fonts again when the app comes back to the front: a font
 * installed in the meantime is then in every list without being asked
 * for. Only once a reading has succeeded, since a browser that has not
 * been allowed to list fonts turns a call without a click down.
 */
function rereadOnFocus(): void {
  if (!haveInstalledFonts() || Date.now() - lastRead < REREAD_AFTER_MS) return;
  lastRead = Date.now();
  installedFonts(true).catch(() => {
    // Whoever is listening keeps the list it had.
  });
}

/**
 * Installed font families, where the browser will say.
 *
 * Read on mount: on the desktop the answer simply comes back, and making
 * someone press a button for what the app can do by itself is a button for
 * nothing. A browser gates the local font API behind a permission, and
 * asks only for a press: Refresh, or with `ask`, the press that opened
 * whatever lists the fonts. Elsewhere the list waits until it has been
 * allowed. A font installed since launch is picked up by a refresh, or
 * when the app next comes forward.
 */
export function useSystemFonts({ ask = false }: { ask?: boolean } = {}): SystemFonts {
  const supported = canListFonts();
  const [families, setFamilies] = useState<string[]>([]);
  const [status, setStatus] = useState<FontListStatus>(supported ? "loading" : "unavailable");

  const [blocked, setBlocked] = useState(false);

  const accept = useCallback((fonts: LocalFont[]) => {
    const unique = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
    const mono = monospacedOnly(unique);
    // A machine with nothing fixed-pitch installed is not one this app is
    // much use on, but the whole list beats an empty one.
    setFamilies(mono.length > 0 ? mono : unique);
    setStatus("ready");
    setBlocked(false);
    lastRead = Date.now();
  }, []);

  /** Turned down: for want of a click, or because the site may not ask. */
  const refuse = useCallback(() => {
    setStatus("unavailable");
    void fontsBlocked().then(setBlocked);
  }, []);

  // A reading asked for anywhere -- the Font Browser's Refresh, the window
  // coming forward -- refills this list too.
  useEffect(() => onFontsRead(accept), [accept]);

  useEffect(() => {
    if (!supported) return;
    if (watching++ === 0) window.addEventListener("focus", rereadOnFocus);
    return () => {
      if (--watching === 0) window.removeEventListener("focus", rereadOnFocus);
    };
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    // Asking puts the browser's prompt up, so only where the list is the
    // point of what was opened, and only once it has not been read.
    installedFonts(ask && !haveInstalledFonts()).then(
      (fonts) => {
        if (!cancelled) accept(fonts);
      },
      () => {
        // Refused for want of a gesture. The refresh carries one.
        if (!cancelled) refuse();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [accept, refuse, supported, ask]);

  const refresh = supported
    ? () => {
        installedFonts(true).then(accept, refuse);
      }
    : null;

  return { families, status, canList: supported, blocked, refresh };
}
