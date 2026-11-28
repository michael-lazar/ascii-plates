/**
 * The panel column.
 *
 * Every panel is mounted here whether or not it is in the column: a
 * floating one portals its own box out to the body and leaves nothing
 * behind, so the column is simply the ones that render in place, in the
 * fixed order `PANEL_IDS` gives.
 */

import { createPortal } from "react-dom";
import { PANEL_IDS, type PanelId } from "@/state/types";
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
  const { docking } = useEditor();

  return (
    <div className="sidebar" {...{ [DOCK_TARGET_ATTR]: "" }}>
      {PANEL_IDS.map((id) => {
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
