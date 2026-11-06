import { useEffect, useState } from "react";
import {
  MAX_FONT_SIZE,
  MAX_LETTER_SPACING,
  MAX_LINE_HEIGHT,
  MIN_FONT_SIZE,
  MIN_LETTER_SPACING,
  MIN_LINE_HEIGHT,
} from "@/render/metrics";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

/** Monospace families worth offering before the installed list arrives. */
const FALLBACK_FAMILIES = ["Menlo, Consolas, monospace", "monospace", "Courier New", "Andale Mono"];

/**
 * Installed font families, where the browser will say.
 * The local font API needs permission, so the fallback list stands in.
 */
function useSystemFonts(): { families: string[]; request: (() => void) | null } {
  const [families, setFamilies] = useState<string[]>(FALLBACK_FAMILIES);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported("queryLocalFonts" in window);
  }, []);

  const request = supported
    ? () => {
        const query = (
          window as unknown as { queryLocalFonts: () => Promise<Array<{ family: string }>> }
        ).queryLocalFonts;
        query().then(
          (fonts) => {
            const unique = [...new Set(fonts.map((f) => f.family))].sort((a, b) =>
              a.localeCompare(b),
            );
            if (unique.length > 0) setFamilies(unique);
          },
          () => {
            // Permission refused; the fallback list stays.
          },
        );
      }
    : null;

  return { families, request };
}

export function ViewPanel(): React.ReactElement {
  const { prefs, viewport } = useEditor();
  const store = useStore();
  const { families, request } = useSystemFonts();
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
      {request ? (
        <div className="row">
          <button type="button" className="grow" onClick={request}>
            List installed fonts
          </button>
        </div>
      ) : null}

      <div className="row">
        <span className="row-label">Size</span>
        <input
          type="number"
          className="field-narrow"
          min={MIN_FONT_SIZE}
          max={MAX_FONT_SIZE}
          value={font.size}
          aria-label="Font size"
          onChange={(event) => {
            store.setFont({ size: Number(event.target.value) });
          }}
        />
        <span className="row-label">Spacing</span>
        <input
          type="number"
          className="field-narrow"
          step={0.5}
          min={MIN_LETTER_SPACING}
          max={MAX_LETTER_SPACING}
          value={font.letterSpacing}
          aria-label="Letter spacing"
          title="Extra width added to every cell"
          onChange={(event) => {
            store.setFont({ letterSpacing: Number(event.target.value) });
          }}
        />
      </div>

      <div className="row">
        <span className="row-label">Line</span>
        <input
          type="number"
          className="field-narrow"
          step={0.05}
          min={MIN_LINE_HEIGHT}
          max={MAX_LINE_HEIGHT}
          value={font.lineHeight}
          aria-label="Line height"
          title="Cell height as a multiple of the font size"
          onChange={(event) => {
            store.setFont({ lineHeight: Number(event.target.value) });
          }}
        />
        <span className="row-label">Zoom</span>
        <span className="mono grow">{Math.round(viewport.zoom * 100)}%</span>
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
