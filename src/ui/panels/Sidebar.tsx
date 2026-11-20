/**
 * The panel column.
 *
 * Every panel is mounted here whether or not it is in the column: a
 * floating one portals its own box out to the body and leaves nothing
 * behind, so the column is simply the ones that render in place.
 *
 * The order is data rather than the order they are written in, because a
 * panel dropped back at a different height in the column rewrites it.
 * Keying the list by panel is what makes that a move rather than a
 * rebuild -- the character picker would otherwise lose its search, and
 * re-measure its grid, every time something above it was rearranged.
 */

import { createPortal } from "react-dom";
import type { PanelId } from "@/state/types";
import { useEditor } from "@/ui/hooks";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";
import { ColorPanel } from "@/ui/panels/ColorPanel";
import { DocumentPanel } from "@/ui/panels/DocumentPanel";
import { FramePanel } from "@/ui/panels/FramePanel";
import { LayerPanel } from "@/ui/panels/LayerPanel";
import { DOCK_TARGET_ATTR } from "@/ui/panels/Panel";

const PANEL_COMPONENT: Record<PanelId, () => React.ReactElement> = {
  colors: ColorPanel,
  characters: CharacterPanel,
  layers: LayerPanel,
  document: DocumentPanel,
  frame: FramePanel,
};

export function Sidebar(): React.ReactElement {
  const { docking, prefs } = useEditor();

  return (
    <div className="sidebar" {...{ [DOCK_TARGET_ATTR]: "" }}>
      {prefs.panelOrder.map((id) => {
        const Component = PANEL_COMPONENT[id];
        return <Component key={id} />;
      })}
      {/*
       * The line saying where a drop would land, drawn over the top of
       * everything -- including the panel being carried, which is nearly
       * as wide as the column and would otherwise be sitting on it. Out
       * in the body, like the floating panels themselves, because it has
       * to clear them and the column scrolls.
       */}
      {docking === null
        ? null
        : createPortal(
            <div
              className="dock-mark"
              style={{ top: docking.top, left: docking.left, width: docking.width }}
            />,
            document.body,
          )}
    </div>
  );
}
