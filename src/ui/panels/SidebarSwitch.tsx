/**
 * The switch at the foot of the tool column, which collapses the sidebar
 * to its slots and expands it again.
 *
 * A latch, as the view switches above it are: down while the sidebar is
 * at its full width, and named for the sidebar rather than for what a
 * press would do, so its face is the same either way. The column never
 * moves with the sidebar's width, so the switch is in the same place at
 * both widths and a second press undoes the first without the pointer
 * moving. That was the reason it ended the options bar for a while; the
 * column keeps it and puts the switch with the window's other latches
 * for what is shown, Grid, Guides, Reference Image and Preview, where
 * the bar's end left it standing alone in the corner with nothing of its
 * own to be the end of. Before that it was a push button in a band of
 * its own heading the sidebar, the one show-or-hide that was not a latch.
 *
 * Icon only, as the view switches are. A screen reader hears Sidebar;
 * the tooltip says which way a press would take it. View > Sidebar and
 * Cmd+. do the same, as every switch in the column has a row and most a
 * key; both went while the switch was on the bar and came back with it.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { SIDEBAR_ICON } from "@/ui/icons";
import { accelChord, accelLabel } from "@/ui/webKeys";

export function SidebarSwitch(): React.ReactElement {
  const { sidebarCollapsed } = useEditor();
  const store = useStore();

  return (
    <button
      type="button"
      className="tool-button view-toggle sidebar-switch"
      aria-pressed={!sidebarCollapsed}
      aria-label="Sidebar"
      title={`Sidebar (${accelLabel(".")}) — ${sidebarCollapsed ? "Expand" : "Collapse"} the sidebar`}
      data-shortcut={accelChord(".")}
      onClick={() => {
        store.toggleSidebar();
      }}
    >
      {SIDEBAR_ICON}
    </button>
  );
}
