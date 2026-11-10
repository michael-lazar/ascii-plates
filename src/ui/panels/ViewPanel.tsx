import { useCallback, useEffect, useState } from "react";
import {
  isMonospaced,
  MAX_FONT_SIZE,
  MAX_LETTER_SPACING,
  MAX_LINE_HEIGHT,
  MAX_ZOOM,
  MIN_FONT_SIZE,
  MIN_LETTER_SPACING,
  MIN_LINE_HEIGHT,
  MIN_ZOOM,
} from "@/render/metrics";
import { useEditor, useStore } from "@/ui/hooks";
import { REFRESH_ICON } from "@/ui/icons";
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

/** Monospace families worth offering before the installed list arrives. */
const FALLBACK_FAMILIES = ["Menlo, Consolas, monospace", "monospace", "Courier New", "Andale Mono"];

interface SystemFonts {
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
function useSystemFonts(): SystemFonts {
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

export function ViewPanel(): React.ReactElement {
  const { prefs, viewport } = useEditor();
  const store = useStore();
  const { families, problem, refresh } = useSystemFonts();
  const { font } = prefs;

  const known = families.includes(font.family) ? families : [font.family, ...families];

  return (
    <Panel id="view" title="View" defaultOpen={false}>
      {/*
       * The font and its metrics are one group, which is what lets the
       * button at the foot of it say "Reset" and be understood. Zoom is
       * not one of them -- it belongs to the view, not to the type -- so
       * it sits outside, on its own.
       */}
      <fieldset>
        <legend>Font</legend>
        <div className="row">
          <select
            className="grow"
            aria-label="Font family"
            value={font.family}
            onChange={(event) => {
              store.setFont({ family: event.target.value });
            }}
          >
            {known.map((family) => (
              <option key={family} value={family}>
                {family}
              </option>
            ))}
          </select>
          {/*
           * Beside the list it refills, rather than a full-width button
           * below it saying what it does over again.
           */}
          {refresh ? (
            <button
              type="button"
              className="icon-button"
              aria-label="Refresh installed fonts"
              title="Read the system's fixed-pitch families again"
              onClick={refresh}
            >
              {REFRESH_ICON}
            </button>
          ) : null}
        </div>
        {problem === "" ? null : (
          <div className="row">
            <span className="muted grow">{problem}</span>
          </div>
        )}

        <div className="row">
          <span className="row-label">Size</span>
          <NumberField
            label="Font size"
            min={MIN_FONT_SIZE}
            max={MAX_FONT_SIZE}
            value={font.size}
            onCommit={(size) => {
              store.setFont({ size });
            }}
          />
          <span className="row-label">Spacing</span>
          <NumberField
            label="Letter spacing"
            step={0.5}
            min={MIN_LETTER_SPACING}
            max={MAX_LETTER_SPACING}
            value={font.letterSpacing}
            title="Extra width added to every cell"
            onCommit={(letterSpacing) => {
              store.setFont({ letterSpacing });
            }}
          />
        </div>

        <div className="row">
          <span className="row-label">Line</span>
          <NumberField
            label="Line height"
            step={0.05}
            min={MIN_LINE_HEIGHT}
            max={MAX_LINE_HEIGHT}
            value={font.lineHeight}
            title="Cell height as a multiple of the font size"
            onCommit={(lineHeight) => {
              store.setFont({ lineHeight });
            }}
          />
        </div>

        <div className="row">
          <button
            type="button"
            className="grow"
            title="Back to the default family, size, spacing and line height"
            onClick={() => {
              store.resetFont();
            }}
          >
            Reset font settings
          </button>
        </div>
      </fieldset>

      <div className="row" style={{ marginTop: 4 }}>
        <span className="row-label">Zoom</span>
        <NumberField
          label="Zoom"
          step={10}
          min={Math.round(MIN_ZOOM * 100)}
          max={Math.round(MAX_ZOOM * 100)}
          // Shown as a percentage, which is how the status bar reads it out
          // and how anyone asked to name a zoom would say it.
          value={Math.round(viewport.zoom * 100)}
          title="Percent of actual size"
          onCommit={(percent) => {
            store.setZoom(percent / 100);
          }}
        />
        <span className="muted">%</span>
      </div>

      <div className="row">
        <label>
          <input
            type="checkbox"
            checked={prefs.showGrid}
            onChange={() => {
              store.toggleGrid();
            }}
          />
          Grid
        </label>
        {/*
         * The dashed outline that stands where the border would be, shown
         * while no rule is drawn there -- the border is none, or the ground
         * is hidden. Not redundant with Border: none; it is the only way to
         * see the margin while working without a rule.
         */}
        <label title="Show where the border sits while no rule is drawn">
          <input
            type="checkbox"
            checked={prefs.showGuides}
            onChange={() => {
              store.toggleGuides();
            }}
          />
          Guides
        </label>
        <label title="Show the construction lines under the other tools">
          <input
            type="checkbox"
            checked={prefs.showSplines}
            onChange={() => {
              store.toggleSplines();
            }}
          />
          Splines
        </label>
      </div>
    </Panel>
  );
}
