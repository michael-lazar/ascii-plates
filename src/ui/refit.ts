import { useEffect } from "react";
import type { EditorStore } from "@/state/store";

/**
 * Fit the canvas to what it is given whenever that changes.
 *
 * Whenever the sidebar is collapsed or expanded, or the device is turned,
 * the canvas is fitted again, since the space it was fitted to has gone.
 */
export function useRefit(store: EditorStore): void {
  useEffect(() => {
    let frame = 0;
    // After the canvas has taken its new size, which it has by the frame
    // after the one the change is drawn in.
    const fitSoon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => store.requestFit());
      });
    };

    let collapsed = store.getState().sidebarCollapsed;
    const unsubscribe = store.subscribe(() => {
      const now = store.getState().sidebarCollapsed;
      if (now === collapsed) return;
      collapsed = now;
      fitSoon();
    });

    const orientation = typeof screen !== "undefined" ? screen.orientation : undefined;
    orientation?.addEventListener("change", fitSoon);
    return () => {
      orientation?.removeEventListener("change", fitSoon);
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [store]);
}
