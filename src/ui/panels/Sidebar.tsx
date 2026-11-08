/**
 * The panel column.
 *
 * Every panel is mounted here whether or not it is in the column: a
 * floating one portals its own box out to the body and leaves nothing
 * behind, so the order the rest keep is simply the order they are written
 * in and a panel put back lands in its old place without being told where.
 */

import { useEditor } from "@/ui/hooks";
import { CharacterPanel } from "@/ui/panels/CharacterPanel";
import { ColorPanel } from "@/ui/panels/ColorPanel";
import { LayerPanel } from "@/ui/panels/LayerPanel";
import { DOCK_TARGET_ATTR } from "@/ui/panels/Panel";
import { PlatePanel } from "@/ui/panels/PlatePanel";
import { ViewPanel } from "@/ui/panels/ViewPanel";

export function Sidebar(): React.ReactElement {
  const { docking } = useEditor();

  return (
    <div
      className="sidebar"
      // Dragging a panel back over the column is the other way to dock it,
      // so the column says when it would take what is being held.
      data-docking={docking === null ? undefined : "true"}
      {...{ [DOCK_TARGET_ATTR]: "" }}
    >
      <ColorPanel />
      <CharacterPanel />
      <LayerPanel />
      <PlatePanel />
      <ViewPanel />
    </div>
  );
}
