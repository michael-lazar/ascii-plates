/**
 * The sidebar: the column of panels at the window's right.
 *
 * Every panel is mounted here whether or not it is in the sidebar: a
 * floating one portals its own box out to the body and leaves nothing
 * behind, so the sidebar is simply the ones that render in place, in the
 * fixed order `PANEL_IDS` gives.
 *
 * Collapsed, the sidebar is a strip of the docked panels' names, turned on
 * their side. A name opens its panel beside the strip, over the canvas,
 * until the name is pressed again, Escape is pressed, or anything outside
 * the panel is -- a press on the canvas shuts it and draws as well.
 */

import { useEffect } from "react";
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

/** What a press can land on without shutting the panel open from the strip. */
const KEEPS_STRIP_PANEL = '.panel-flyout, .strip-tab, [role="menu"], [role="listbox"], .modal';

export function Sidebar(): React.ReactElement {
  const { docking, prefs, sidebarCollapsed, stripPanel } = useEditor();
  const store = useStore();

  useEffect(() => {
    if (stripPanel === null) return;
    const press = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(KEEPS_STRIP_PANEL)) return;
      store.setStripPanel(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      store.setStripPanel(null);
      document.querySelector<HTMLElement>(`[data-strip="${stripPanel.id}"]`)?.focus();
    };
    document.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [stripPanel, store]);

  const docked = PANEL_IDS.filter((id) => !prefs.panels[id].floating);

  return (
    <div
      className={sidebarCollapsed ? "sidebar sidebar-collapsed" : "sidebar"}
      {...{ [DOCK_TARGET_ATTR]: "" }}
    >
      <SidebarHead />
      {sidebarCollapsed
        ? docked.map((id) => {
            const open = stripPanel?.id === id;
            return (
              <button
                key={id}
                type="button"
                className="strip-tab"
                data-strip={id}
                aria-expanded={open}
                onClick={(event) => {
                  if (open) {
                    store.setStripPanel(null);
                    return;
                  }
                  const tab = event.currentTarget.getBoundingClientRect();
                  const strip = event.currentTarget.parentElement?.getBoundingClientRect();
                  store.setStripPanel({
                    id,
                    top: tab.top,
                    right: document.documentElement.clientWidth - (strip?.left ?? tab.left) + 2,
                  });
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
