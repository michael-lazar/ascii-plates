import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { store } from "@/state/store";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";
import { KEYBOARD_ATTR, KEYBOARD_INSET_VAR, useOnScreenKeyboard } from "@/ui/onScreenKeyboard";

/** A visual viewport as Safari on iOS reports it, which jsdom has none of. */
class FakeViewport extends EventTarget {
  height = window.innerHeight;
  offsetTop = 0;
  scale = 1;

  resize(height: number, scale = 1): void {
    this.height = height;
    this.scale = scale;
    this.dispatchEvent(new Event("resize"));
  }
}

function frames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

describe("useOnScreenKeyboard", () => {
  let viewport: FakeViewport;
  let entry: HTMLInputElement;

  beforeEach(() => {
    viewport = new FakeViewport();
    Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
    entry = document.createElement("input");
    entry.setAttribute(CANVAS_ENTRY_ATTR, "");
    document.body.append(entry);
  });

  afterEach(() => {
    entry.remove();
    Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
  });

  it("takes the keyboard's height off the window while it is up", () => {
    const { unmount } = renderHook(() => useOnScreenKeyboard(store));
    const root = document.documentElement;

    act(() => viewport.resize(window.innerHeight - 300));
    expect(root.style.getPropertyValue(KEYBOARD_INSET_VAR)).toBe("300px");
    expect(root.hasAttribute(KEYBOARD_ATTR)).toBe(true);

    act(() => viewport.resize(window.innerHeight));
    expect(root.style.getPropertyValue(KEYBOARD_INSET_VAR)).toBe("0px");
    expect(root.hasAttribute(KEYBOARD_ATTR)).toBe(false);
    unmount();
  });

  it("takes a page pinched larger for no keyboard", () => {
    const { unmount } = renderHook(() => useOnScreenKeyboard(store));

    act(() => viewport.resize(window.innerHeight / 2, 2));

    expect(document.documentElement.style.getPropertyValue(KEYBOARD_INSET_VAR)).toBe("0px");
    unmount();
  });

  it("brings the text cursor back into view above it", async () => {
    const { unmount } = renderHook(() => useOnScreenKeyboard(store));
    entry.focus();
    const before = store.getState().viewRequest.id;

    act(() => viewport.resize(window.innerHeight - 300));
    await act(frames);

    const request = store.getState().viewRequest;
    expect(request.kind).toBe("reveal");
    expect(request.id).toBeGreaterThan(before);
    unmount();
  });
});
