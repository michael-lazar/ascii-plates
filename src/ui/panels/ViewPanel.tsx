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
import { NumberField } from "@/ui/NumberField";
import { Panel } from "@/ui/panels/Panel";

/** Monospace families worth offering before the installed list arrives. */
const FALLBACK_FAMILIES = ["Menlo, Consolas, monospace", "monospace", "Courier New", "Andale Mono"];

interface SystemFonts {
  families: string[];
  /** What the last read turned up, for the line under the control. */
  status: string;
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
  const [status, setStatus] = useState("");
  const [supported, setSupported] = useState(false);

  const accept = useCallback((fonts: Array<{ family: string }>) => {
    const unique = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
    if (unique.length === 0) {
      setStatus("No fonts reported");
      return;
    }
    const mono = monospacedOnly(unique);
    // A machine with nothing fixed-pitch installed is not one this app is
    // much use on, but the list is still better than nothing, so it is
    // shown whole rather than empty.
    setFamilies(mono.length > 0 ? mono : unique);
    setStatus(
      mono.length > 0
        ? `${mono.length} monospaced of ${unique.length} installed`
        : `${unique.length} installed, none monospaced`,
    );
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
          setStatus("Permission refused");
        });
      }
    : null;

  return { families, status, refresh };
}

export function ViewPanel(): React.ReactElement {
  const { prefs, viewport } = useEditor();
  const store = useStore();
  const { families, status, refresh } = useSystemFonts();
  const { font } = prefs;

  const known = families.includes(font.family) ? families : [font.family, ...families];

  return (
    <Panel title="View" defaultOpen={false}>
      <div className="row">
        <span className="row-label">Font</span>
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
      </div>
      {refresh ? (
        <div className="row">
          <button
            type="button"
            className="grow"
            title="Read the system's fixed-pitch families again"
            onClick={refresh}
          >
            Refresh installed fonts
          </button>
        </div>
      ) : null}
      {status === "" ? null : (
        <div className="row">
          <span className="muted grow">{status}</span>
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
        <span className="row-label" />
        <button
          type="button"
          className="grow"
          title="Back to the default family, size, spacing and line height"
          onClick={() => {
            store.resetFont();
          }}
        >
          Reset font
        </button>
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
        <label title="Show where the border sits while it is hidden">
          <input
            type="checkbox"
            checked={prefs.showGuides}
            onChange={() => {
              store.toggleGuides();
            }}
          />
          Guides
        </label>
      </div>
    </Panel>
  );
}
