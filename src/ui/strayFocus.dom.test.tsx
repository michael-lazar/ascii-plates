import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CANVAS_ENTRY_ATTR } from "@/ui/dom";
import { useStrayFocus } from "@/ui/strayFocus";

function page(): { entry: HTMLElement; list: HTMLElement } {
  const { getByLabelText } = render(
    <>
      <input aria-label="Canvas" {...{ [CANVAS_ENTRY_ATTR]: "" }} />
      <select aria-label="Theme">
        <option>Ink</option>
      </select>
    </>,
  );
  return { entry: getByLabelText("Canvas"), list: getByLabelText("Theme") };
}

describe("useStrayFocus", () => {
  const matchMedia = window.matchMedia;
  let touch: boolean;

  beforeEach(() => {
    touch = true;
    window.matchMedia = (() => ({ matches: touch })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = matchMedia;
  });

  it("lets go of a list the focus went to from the canvas with nothing pressed", () => {
    renderHook(() => useStrayFocus());
    const { entry, list } = page();
    entry.focus();

    list.focus();

    expect(document.activeElement).toBe(document.body);
  });

  it("leaves the focus on a list that was pressed", () => {
    renderHook(() => useStrayFocus());
    const { entry, list } = page();
    entry.focus();

    fireEvent.pointerDown(list);
    list.focus();

    expect(document.activeElement).toBe(list);
  });

  it("leaves the focus on a list that Tab reached", () => {
    renderHook(() => useStrayFocus());
    const { entry, list } = page();
    entry.focus();

    fireEvent.keyDown(entry, { key: "Tab" });
    list.focus();

    expect(document.activeElement).toBe(list);
  });

  it("does nothing where there is no touch screen", () => {
    touch = false;
    renderHook(() => useStrayFocus());
    const { entry, list } = page();
    entry.focus();

    list.focus();

    expect(document.activeElement).toBe(list);
  });
});
