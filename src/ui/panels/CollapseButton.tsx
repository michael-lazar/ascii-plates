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
