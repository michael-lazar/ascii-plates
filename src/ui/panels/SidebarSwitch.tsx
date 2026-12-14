/**
 * The tab that collapses the sidebar to its slots and expands it again.
 *
 * A handle on the sidebar's seam, at the top, hanging out over the
 * backdrop: on the edge it moves, so it goes where the edge goes. A push
 * button named for the move, since a handle says which way it pulls,
 * with the chevron pointing the way the seam will go. It is laid in the
 * sidebar's grid cell and pulled left by its own width (see
 * `.sidebar-tab`), so it stands on the seam at either width.
 *
 * It has been round the window: a push button in a band of its own
 * heading the sidebar; the end of the options bar, with no rule; the
 * foot of the tool column, last of the view switches, which was the
 * window's width from the thing it moves and, on a touch screen, in the
 * way of the modifier keys; and the end of the options bar again, a
 * latch a slot wide after a rule on the collapsed sidebar's seam, which
 * was in the same place at both widths but on a bar over the sidebar
 * rather than on the sidebar.
 *
 * View > Sidebar and Cmd+. do the same.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { SIDEBAR_COLLAPSE_ICON, SIDEBAR_EXPAND_ICON } from "@/ui/icons";
import { accelChord, accelLabel } from "@/ui/webKeys";

export function SidebarSwitch(): React.ReactElement {
  const { sidebarCollapsed } = useEditor();
  const store = useStore();
  const move = sidebarCollapsed ? "Expand the sidebar" : "Collapse the sidebar";

  return (
    <button
      type="button"
      className="sidebar-tab"
      aria-label={move}
      title={`${move} (${accelLabel(".")})`}
      data-shortcut={accelChord(".")}
      onClick={() => {
        store.toggleSidebar();
      }}
    >
      {sidebarCollapsed ? SIDEBAR_EXPAND_ICON : SIDEBAR_COLLAPSE_ICON}
    </button>
  );
}
