/**
 * The sidebar: the column of panels at the window's right.
 *
 * It is five slots in the fixed order `PANEL_IDS` gives, and each panel
 * draws its own: itself while it is docked and the sidebar is expanded,
 * and otherwise a button with its name on it. So every panel is mounted
 * here whether or not it is in the sidebar. A floating one portals its
 * box out to the body and leaves its slot behind, sunken.
 *
 * Collapsed, the sidebar is as wide as a slot, and every slot is the
 * button, with the name turned on its side. The strip that collapses it
 * heads the column, outside the box that scrolls; see `SidebarSwitch`.
 */

import { createPortal } from "react-dom";
import { PANEL_IDS, type PanelId } from "@/state/types";
import { useEditor } from "@/ui/hooks";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";
import { ColorPanel } from "@/ui/panels/ColorPanel";
import { DocumentPanel } from "@/ui/panels/DocumentPanel";
import { FramePanel } from "@/ui/panels/FramePanel";
import { LayerPanel } from "@/ui/panels/LayerPanel";
import { DOCK_TARGET_ATTR, SLOT_ATTR } from "@/ui/panels/Panel";
import { SidebarSwitch } from "@/ui/panels/SidebarSwitch";
import { arrowsIn } from "@/ui/roving";

const PANEL_COMPONENT: Record<PanelId, () => React.ReactElement> = {
  colors: ColorPanel,
  characters: CharacterPanel,
  layers: LayerPanel,
  document: DocumentPanel,
  frame: FramePanel,
};

export function Sidebar(): React.ReactElement {
  const { docking, sidebarCollapsed } = useEditor();

  return (
    <div
      className={sidebarCollapsed ? "sidebar-column sidebar-collapsed-column" : "sidebar-column"}
    >
      <SidebarSwitch />
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the keys are the slots', caught here because each panel draws its own. */}
      <div
        className={sidebarCollapsed ? "sidebar sidebar-collapsed" : "sidebar"}
        {...{ [DOCK_TARGET_ATTR]: "" }}
        // The arrows go from slot to slot, as they do along a row of tabs.
        onKeyDown={(event) => {
          arrowsIn(event, `[${SLOT_ATTR}]`);
        }}
      >
        {PANEL_IDS.map((id) => {
          const Component = PANEL_COMPONENT[id];
          return <Component key={id} />;
        })}
        {/*
         * A panel carried over the sidebar outlines the whole of it: anywhere
         * on it will do, since the panel goes back to its own slot. Out in
         * the body, under the floating panels and so under the one in hand,
         * because the sidebar scrolls.
         */}
        {docking === null
          ? null
          : createPortal(
              <div
                className="dock-target"
                style={{
                  top: docking.top,
                  left: docking.left,
                  width: docking.width,
                  height: docking.height,
                }}
              />,
              document.body,
            )}
      </div>
    </div>
  );
}
