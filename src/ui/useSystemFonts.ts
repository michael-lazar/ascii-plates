/**
 * The machine's monospace families, where the browser will say.
 *
 * Lifted out of the View panel when the font moved to the Document panel,
 * so the panel is about the plate and this is about the machine.
 */

import { useCallback, useEffect, useState } from "react";
import { isMonospaced } from "@/render/metrics";
import {
  canListFonts,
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
  /** Read the list again, or null where the browser will not list fonts. */
  refresh: (() => void) | null;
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
 * nothing. A browser refuses the local font API without a user gesture
 * behind the call -- it is permission-gated -- and the refresh is what
 * provides one. A font installed since launch is picked up by a refresh,
 * or when the app next comes forward.
 */
export function useSystemFonts(): SystemFonts {
  const supported = canListFonts();
  const [families, setFamilies] = useState<string[]>([]);
  const [status, setStatus] = useState<FontListStatus>(supported ? "loading" : "unavailable");

  const accept = useCallback((fonts: LocalFont[]) => {
    const unique = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
    const mono = monospacedOnly(unique);
    // A machine with nothing fixed-pitch installed is not one this app is
    // much use on, but the whole list beats an empty one.
    setFamilies(mono.length > 0 ? mono : unique);
    setStatus("ready");
    lastRead = Date.now();
  }, []);

  // A reading asked for anywhere -- the Fonts window's Refresh, the window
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
    installedFonts().then(
      (fonts) => {
        if (!cancelled) accept(fonts);
      },
      () => {
        // Refused for want of a gesture. The refresh carries one.
        if (!cancelled) setStatus("unavailable");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [accept, supported]);

  const refresh = supported
    ? () => {
        installedFonts(true).then(accept, () => {
          setStatus("unavailable");
        });
      }
    : null;

  return { families, status, canList: supported, refresh };
}
