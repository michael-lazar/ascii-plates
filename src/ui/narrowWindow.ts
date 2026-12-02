import { useEffect } from "react";
import { isNarrowWindow, NARROW_WIDTH } from "@/state/panels";
import type { EditorStore } from "@/state/store";

/**
 * Collapse the sidebar while the window is narrow, and fit the canvas to
 * what it is given.
 *
 * The window starting narrow is the store's to know, so the first fit is
 * made for the collapsed sidebar. Narrowing past the line collapses it,
 * and widening again puts back what Settings says, if it was this that
 * collapsed it; the preference itself is never written. Whenever the
 * sidebar changes, or the device is turned, the canvas is fitted again,
 * since the space it was fitted to has gone.
 */
export function useNarrowWindow(store: EditorStore): void {
  useEffect(() => {
    const query = window.matchMedia?.(`(max-width: ${NARROW_WIDTH - 1}px)`);
    const initial = store.getState();
    // Collapsed for being narrow rather than by choice, so widening opens it.
    let collapsedForWidth =
      isNarrowWindow() && initial.sidebarCollapsed && !initial.prefs.collapseSidebar;
    let frame = 0;
    // After the canvas has taken its new size, which it has by the frame
    // after the one the change is drawn in.
    const fitSoon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => store.requestFit());
      });
    };

    const onWidth = () => {
      const { sidebarCollapsed, prefs } = store.getState();
      if (query?.matches) {
        if (sidebarCollapsed) return;
        collapsedForWidth = true;
        store.setSidebarCollapsed(true);
      } else if (collapsedForWidth) {
        collapsedForWidth = false;
        if (sidebarCollapsed) store.setSidebarCollapsed(prefs.collapseSidebar);
      }
    };

    let collapsed = initial.sidebarCollapsed;
    const unsubscribe = store.subscribe(() => {
      const now = store.getState().sidebarCollapsed;
      if (now === collapsed) return;
      collapsed = now;
      fitSoon();
    });

    query?.addEventListener("change", onWidth);
    const orientation = typeof screen !== "undefined" ? screen.orientation : undefined;
    orientation?.addEventListener("change", fitSoon);
    return () => {
      query?.removeEventListener("change", onWidth);
      orientation?.removeEventListener("change", fitSoon);
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [store]);
}
