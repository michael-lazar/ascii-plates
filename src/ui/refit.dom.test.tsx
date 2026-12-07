import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EditorStore } from "@/state/store";
import { useRefit } from "@/ui/refit";

function frames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

describe("useRefit", () => {
  const width = window.innerWidth;

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  });

  it("starts a narrow window with the sidebar expanded", () => {
    Object.defineProperty(window, "innerWidth", { value: 600, configurable: true });
    const store = new EditorStore({ storage: null });

    expect(store.getState().sidebarCollapsed).toBe(false);
  });

  it("fits the canvas again once the sidebar changes", async () => {
    const store = new EditorStore({ storage: null });
    const { unmount } = renderHook(() => useRefit(store));
    const before = store.getState().viewRequest.id;

    act(() => store.toggleSidebar());
    await act(frames);

    expect(store.getState().viewRequest).toMatchObject({ kind: "fit", id: before + 1 });
    unmount();
  });
});
