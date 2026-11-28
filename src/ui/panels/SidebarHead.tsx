/**
 * The band at the top of the sidebar, holding the button that collapses
 * it to a strip of names and expands it again.
 *
 * The band is the options bar's height, so the button sits on the same
 * line as the tool's settings and the panels start level with the ruler.
 * Expanded, the button says what it does, Collapse, before its
 * chevrons. Collapsed, the strip is too narrow for words, so it is the
 * chevrons alone, named for screen readers and in its tooltip. It stays
 * in the window's top-right corner either way, so a second press undoes
 * the first without the pointer moving.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { COLLAPSE_SIDEBAR_ICON, EXPAND_SIDEBAR_ICON } from "@/ui/icons";

export function SidebarHead(): React.ReactElement {
  const { sidebarCollapsed } = useEditor();
  const store = useStore();

  return (
    <div className="sidebar-head">
      <button
        type="button"
        className="sidebar-collapse"
        // Collapse alone does not say what collapses, so the name does.
        aria-label={sidebarCollapsed ? "Expand the sidebar" : "Collapse the sidebar"}
        title={sidebarCollapsed ? "Expand the sidebar" : "Collapse the sidebar"}
        aria-expanded={!sidebarCollapsed}
        onClick={() => {
          store.setSidebarCollapsed(!sidebarCollapsed);
        }}
      >
        {sidebarCollapsed ? EXPAND_SIDEBAR_ICON : <>Collapse {COLLAPSE_SIDEBAR_ICON}</>}
      </button>
    </div>
  );
}
