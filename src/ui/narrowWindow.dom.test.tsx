import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NARROW_WIDTH } from "@/state/panels";
import { EditorStore } from "@/state/store";
import { useNarrowWindow } from "@/ui/narrowWindow";

/** A media query whose answer the test changes, which jsdom cannot. */
class FakeQuery extends EventTarget {
  matches = false;

  set(matches: boolean): void {
    this.matches = matches;
    this.dispatchEvent(new Event("change"));
  }
}

function frames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

describe("useNarrowWindow", () => {
  let query: FakeQuery;
  const width = window.innerWidth;

  beforeEach(() => {
    query = new FakeQuery();
    window.matchMedia = (() => query) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  });

  it("starts a narrow window with the sidebar collapsed, leaving Settings alone", () => {
    Object.defineProperty(window, "innerWidth", { value: NARROW_WIDTH - 1, configurable: true });
    const store = new EditorStore({ storage: null });

    expect(store.getState().sidebarCollapsed).toBe(true);
    expect(store.getState().prefs.collapseSidebar).toBe(false);
  });

  it("collapses the sidebar as the window narrows, and opens it as it widens", () => {
    const store = new EditorStore({ storage: null });
    const { unmount } = renderHook(() => useNarrowWindow(store));
    expect(store.getState().sidebarCollapsed).toBe(false);

    act(() => query.set(true));
    expect(store.getState().sidebarCollapsed).toBe(true);
    act(() => query.set(false));
    expect(store.getState().sidebarCollapsed).toBe(false);
    unmount();
  });

  it("leaves a sidebar collapsed by choice collapsed when the window widens", () => {
    const store = new EditorStore({ storage: null });
    store.setSidebarCollapsed(true);
    const { unmount } = renderHook(() => useNarrowWindow(store));

    act(() => query.set(true));
    act(() => query.set(false));

    expect(store.getState().sidebarCollapsed).toBe(true);
    unmount();
  });

  it("fits the canvas again once the sidebar changes", async () => {
    const store = new EditorStore({ storage: null });
    const { unmount } = renderHook(() => useNarrowWindow(store));
    const before = store.getState().viewRequest.id;

    act(() => store.toggleSidebar());
    await act(frames);

    expect(store.getState().viewRequest).toMatchObject({ kind: "fit", id: before + 1 });
    unmount();
  });
});
