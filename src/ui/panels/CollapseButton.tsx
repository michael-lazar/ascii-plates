/**
 * The button that collapses the panel column to a strip of names, and
 * expands it again.
 *
 * A prototype: where the button belongs is the open question, so it can
 * be put in any of four places, chosen in the address --
 * `?collapse=head`, `options`, `seam` or `status` -- for comparing them in
 * the browser build. Each place renders a `CollapseButton` naming itself,
 * and only the chosen one draws anything.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { COLLAPSE_PANELS_ICON, EXPAND_PANELS_ICON } from "@/ui/icons";

export type CollapsePlace = "head" | "options" | "seam" | "status";

const PLACES: readonly CollapsePlace[] = ["head", "options", "seam", "status"];

export const COLLAPSE_PLACE: CollapsePlace = (() => {
  const asked = new URLSearchParams(window.location.search).get("collapse");
  return PLACES.find((place) => place === asked) ?? "head";
})();

/**
 * How the row at the top of the column is drawn, when the button is there:
 * `?head=plain`, `caption`, `band` or `tools`.
 */
export type HeadStyle = "plain" | "caption" | "band" | "tools";

const HEAD_STYLES: readonly HeadStyle[] = ["plain", "caption", "band", "tools"];

export const HEAD_STYLE: HeadStyle = (() => {
  const asked = new URLSearchParams(window.location.search).get("head");
  return HEAD_STYLES.find((style) => style === asked) ?? "caption";
})();

/**
 * The row at the top of the column. Collapsed, it is only the button,
 * heading the strip, whichever way it is drawn expanded.
 */
export function ColumnHead(): React.ReactElement | null {
  const { panelsCollapsed } = useEditor();
  const store = useStore();
  if (COLLAPSE_PLACE !== "head") return null;

  const style = panelsCollapsed && HEAD_STYLE === "tools" ? "plain" : HEAD_STYLE;
  return (
    <div className={`sidebar-head head-${style}`}>
      {style === "caption" && !panelsCollapsed ? (
        <span className="column-caption">Panels</span>
      ) : null}
      {style === "tools" ? (
        <>
          <button
            type="button"
            className="button-compact"
            onClick={() => {
              store.foldPanels(false);
            }}
          >
            Fold all
          </button>
          <button
            type="button"
            className="button-compact"
            onClick={() => {
              store.foldPanels(true);
            }}
          >
            Open all
          </button>
          <button
            type="button"
            className="button-compact"
            onClick={() => {
              store.dockAllPanels();
            }}
          >
            Dock all
          </button>
          <span className="head-spacer" />
        </>
      ) : null}
      <CollapseButton place="head" />
    </div>
  );
}

export function CollapseButton({ place }: { place: CollapsePlace }): React.ReactElement | null {
  const { panelsCollapsed } = useEditor();
  const store = useStore();
  if (place !== COLLAPSE_PLACE) return null;

  const label = panelsCollapsed ? "Expand Panels" : "Collapse Panels";
  return (
    <button
      type="button"
      className={`collapse-button collapse-${place}`}
      aria-label={label}
      title={label}
      aria-expanded={!panelsCollapsed}
      onClick={() => {
        store.setPanelsCollapsed(!panelsCollapsed);
      }}
    >
      {panelsCollapsed ? EXPAND_PANELS_ICON : COLLAPSE_PANELS_ICON}
    </button>
  );
}
