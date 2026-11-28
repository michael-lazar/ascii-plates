/**
 * The band at the top of the sidebar: its name and the button that
 * collapses it to a strip of names, and expands it again.
 *
 * The band is the options bar's height, so the button sits on the same
 * line as the tool's settings and the panels start level with the ruler.
 * The name is written as the options bar writes a caption, grey with a
 * colon, beside the control it names. It goes while the sidebar is
 * collapsed: the strip is too narrow for it, and the names in the strip
 * say what it is. The button stays in the window's top-right corner
 * either way, so a second press undoes the first without the pointer
 * moving.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { COLLAPSE_SIDEBAR_ICON, EXPAND_SIDEBAR_ICON } from "@/ui/icons";

export function SidebarHead(): React.ReactElement {
  const { sidebarCollapsed } = useEditor();
  const store = useStore();
  const label = sidebarCollapsed ? "Expand the sidebar" : "Collapse the sidebar";

  return (
    <div className="sidebar-head">
      {sidebarCollapsed ? null : <span className="sidebar-label">Sidebar</span>}
      <button
        type="button"
        className="sidebar-collapse"
        aria-label={label}
        title={label}
        aria-expanded={!sidebarCollapsed}
        onClick={() => {
          store.setSidebarCollapsed(!sidebarCollapsed);
        }}
      >
        {sidebarCollapsed ? EXPAND_SIDEBAR_ICON : COLLAPSE_SIDEBAR_ICON}
      </button>
    </div>
  );
}
