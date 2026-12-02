/**
 * The switch ending the options bar, which collapses the sidebar to its
 * slots and expands it again.
 *
 * A latch, as the tool column's view switches are: down while the sidebar
 * is at its full width, and named for the sidebar rather than for what a
 * press would do, so its face is the same either way. It is the same size
 * in the same place at both widths, the window's top-right corner, so a
 * second press undoes the first without the pointer moving. A slot's
 * width, after a rule on the collapsed sidebar's seam, so collapsed it
 * heads the slot column.
 *
 * It has been round the window: a push button in a band of its own
 * heading the sidebar, the one show-or-hide that was not a latch; then
 * here, with no rule; then the foot of the tool column, last of the view
 * switches, which was the window's width from the thing it moves and, on
 * a touch screen, in the way of the modifier keys.
 *
 * Icon only. A screen reader hears Sidebar; the tooltip says which way a
 * press would take it. View > Sidebar and Cmd+. do the same.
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
      className="tool-options-toggle sidebar-switch"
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
