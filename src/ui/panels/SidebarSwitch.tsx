/**
 * The strip across the top of the sidebar that collapses it to its slots
 * and expands it again.
 *
 * The whole strip is the button: flat, in the title bar's grey, a
 * control's height, over the panels and their scrollbar both, with the
 * chevron at the seam end pointing the way the seam will go. Collapsed,
 * it heads the slot column. A push button named for the move, since the
 * chevron says which way it goes.
 *
 * It has been round the window: a push button in a band of its own
 * heading the sidebar; the end of the options bar, with no rule; the
 * foot of the tool column, last of the view switches, which was the
 * window's width from the thing it moves and, on a touch screen, in the
 * way of the modifier keys; the end of the options bar again, a latch a
 * slot wide after a rule on the collapsed sidebar's seam; and a tab on
 * the seam, hanging over the ruler, the well's bevel and the backdrop,
 * which belonged to none of them.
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
      className="sidebar-switch"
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
