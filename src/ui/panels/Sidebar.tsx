/**
 * The sidebar: the column of panels at the window's right.
 *
 * Every panel is mounted here whether or not it is in the sidebar: a
 * floating one portals its own box out to the body and leaves nothing
 * behind, so the sidebar is simply the ones that render in place, in the
 * fixed order `PANEL_IDS` gives.
 *
 * Collapsed, the sidebar is a strip of every panel's name, turned on
 * their side. A name is a switch: it floats its panel, beside the strip
 * and level with the name, as the panel's own float button would, and
 * stays down while the panel is out; pressed again, it docks it.
 */

import { createPortal } from "react-dom";
import { PANEL_IDS, type PanelId } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";
import { ColorPanel } from "@/ui/panels/ColorPanel";
import { DocumentPanel } from "@/ui/panels/DocumentPanel";
import { FramePanel } from "@/ui/panels/FramePanel";
import { LayerPanel } from "@/ui/panels/LayerPanel";
import { DOCK_TARGET_ATTR } from "@/ui/panels/Panel";
import { SidebarHead } from "@/ui/panels/SidebarHead";

const PANEL_COMPONENT: Record<PanelId, () => React.ReactElement> = {
  colors: ColorPanel,
  characters: CharacterPanel,
  layers: LayerPanel,
  document: DocumentPanel,
  frame: FramePanel,
};

const PANEL_TITLE: Record<PanelId, string> = {
  colors: "Colors",
  characters: "Characters",
  layers: "Layers",
  document: "Document",
  frame: "Frame",
};

/** The width a floating panel takes, which is the one it lays out in. */
function panelWidth(): number {
  return (
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--panel-width"),
    ) || 0
  );
}

export function Sidebar(): React.ReactElement {
  const { docking, prefs, sidebarCollapsed } = useEditor();
  const store = useStore();

  return (
    <div
      className={sidebarCollapsed ? "sidebar sidebar-collapsed" : "sidebar"}
      {...{ [DOCK_TARGET_ATTR]: "" }}
    >
      <SidebarHead />
      {sidebarCollapsed
        ? PANEL_IDS.map((id) => {
            const { floating } = prefs.panels[id];
            return (
              <button
                key={id}
                type="button"
                className="strip-tab"
                data-strip={id}
                aria-pressed={floating}
                title={`${floating ? "Dock" : "Float"} the ${PANEL_TITLE[id]} panel`}
                onClick={(event) => {
                  if (floating) {
                    store.dockPanel(id);
                    return;
                  }
                  // Beside the strip, level with the name, which is on
                  // screen already, so the title bar is too.
                  const tab = event.currentTarget.getBoundingClientRect();
                  const strip = event.currentTarget.parentElement?.getBoundingClientRect() ?? tab;
                  store.movePanel(id, Math.max(0, strip.left - panelWidth() - 2), tab.top);
                }}
              >
                {PANEL_TITLE[id]}
              </button>
            );
          })
        : null}
      {PANEL_IDS.map((id) => {
        const Component = PANEL_COMPONENT[id];
        return <Component key={id} />;
      })}
      {/*
       * A panel carried over the sidebar outlines the whole of it: anywhere
       * on it will do, since the panel goes back to its own place. Out in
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
  );
}
