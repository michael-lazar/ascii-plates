/**
 * The machine's monospace families, where the browser will say.
 *
 * Lifted out of the View panel when the font moved to the Document panel,
 * so the panel is about the plate and this is about the machine.
 */

import { useCallback, useEffect, useState } from "react";
import { isMonospaced } from "@/render/metrics";

/** Monospace families worth offering before the installed list arrives. */
const FALLBACK_FAMILIES = ["Menlo, Consolas, monospace", "monospace", "Courier New", "Andale Mono"];

export interface SystemFonts {
  families: string[];
  /**
   * What went wrong with the last read, or "" when nothing did.
   *
   * Only the failures. A successful read used to report its tally -- "81
   * monospaced of 363 installed" -- which is a sentence about the
   * machine's font folder rather than about the list below it, and the
   * list repopulating is the only confirmation the read needed.
   */
  problem: string;
  /** Read the list again, or null where the browser will not list fonts. */
  refresh: (() => void) | null;
}

/** The local font API, bound to the window, where the browser has one. */
function fontQuery(): (() => Promise<Array<{ family: string }>>) | null {
  const query = (
    window as unknown as { queryLocalFonts?: () => Promise<Array<{ family: string }>> }
  ).queryLocalFonts;
  return typeof query === "function" ? query.bind(window) : null;
}

/** Keep the installed list to the faces a grid can actually be drawn in. */
function monospacedOnly(families: string[]): string[] {
  const measurer = document.createElement("canvas").getContext("2d");
  if (!measurer) return families;
  return families.filter((family) => isMonospaced(family, measurer));
}

/**
 * Installed font families, where the browser will say.
 *
 * Read on mount: on the desktop the answer simply comes back, and making
 * someone press a button for what the app can do by itself is a button for
 * nothing. A browser refuses the local font API without a user gesture
 * behind the call -- it is permission-gated -- and the refresh is what
 * provides one. It is also how a font installed since launch is picked up.
 */
export function useSystemFonts(): SystemFonts {
  const [families, setFamilies] = useState<string[]>(FALLBACK_FAMILIES);
  const [problem, setProblem] = useState("");
  const [supported, setSupported] = useState(false);

  const accept = useCallback((fonts: Array<{ family: string }>) => {
    const unique = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
    if (unique.length === 0) {
      setProblem("No fonts reported");
      return;
    }
    const mono = monospacedOnly(unique);
    // A machine with nothing fixed-pitch installed is not one this app is
    // much use on, but the list is still better than nothing, so it is
    // shown whole rather than empty -- and said, because a list of
    // proportional faces otherwise looks like a bug.
    setFamilies(mono.length > 0 ? mono : unique);
    setProblem(mono.length > 0 ? "" : `${unique.length} installed, none monospaced`);
  }, []);

  useEffect(() => {
    const query = fontQuery();
    if (!query) return;
    setSupported(true);
    let cancelled = false;
    query().then(
      (fonts) => {
        if (!cancelled) accept(fonts);
      },
      () => {
        // Refused for want of a gesture. The refresh carries one, and the
        // fallback list stands until it is pressed.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [accept]);

  const refresh = supported
    ? () => {
        const query = fontQuery();
        if (!query) return;
        query().then(accept, () => {
          setProblem("Permission refused");
        });
      }
    : null;

  return { families, problem, refresh };
}
