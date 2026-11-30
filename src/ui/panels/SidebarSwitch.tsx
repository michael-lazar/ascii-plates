/**
 * The switch ending the options bar, which collapses the sidebar to its
 * slots and expands it again.
 *
 * A latch, as the tool column's view switches are: down while the sidebar
 * is at its full width, and named for the sidebar rather than for what a
 * press would do, so its face is the same either way. It is the same size
 * in the same place at both widths, the window's top-right corner, so a
 * second press undoes the first without the pointer moving.
 *
 * It was a push button in a band of its own heading the sidebar, saying
 * Collapse before a pair of chevrons at one width and the chevrons alone
 * at the other. That was the only show-or-hide in the window that was not
 * a latch, and the band was the options bar's height without being the
 * bar.
 *
 * Icon only, as the tool column's view switches are. It said Sidebar
 * beside the drawing for a while, a label for the thing standing directly
 * under the button -- expanded, the panels themselves; collapsed, a column
 * of slots that carry their own names. A screen reader still hears
 * Sidebar; the tooltip says which way a press would take it.
 *
 * No key and no menu row: the switch is always on screen in the same
 * place, and the sidebar is collapsed once a session, not flipped while
 * drawing. It had Cmd+. and a View > Sidebar row for a while.
 */

import { useEditor, useStore } from "@/ui/hooks";
import { SIDEBAR_ICON } from "@/ui/icons";

export function SidebarSwitch(): React.ReactElement {
  const { sidebarCollapsed } = useEditor();
  const store = useStore();

  return (
    <button
      type="button"
      className="tool-options-toggle sidebar-switch"
      aria-pressed={!sidebarCollapsed}
      aria-label="Sidebar"
      title={`${sidebarCollapsed ? "Expand" : "Collapse"} the sidebar`}
      onClick={() => {
        store.toggleSidebar();
      }}
    >
      {SIDEBAR_ICON}
    </button>
  );
}
