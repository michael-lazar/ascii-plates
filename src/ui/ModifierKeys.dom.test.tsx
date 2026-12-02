import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderUI } from "@/test/utils";
import { ModifierKeys } from "@/ui/ModifierKeys";

const matchMedia = window.matchMedia;

/** Say whether there is a touch screen, as the media query would. */
function touchScreen(present: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: present && query.includes("coarse"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

function key(name: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${name}`) });
}

function tap(element: HTMLElement): void {
  fireEvent.pointerDown(element, { pointerId: 3, pointerType: "touch" });
  fireEvent.pointerUp(element, { pointerId: 3, pointerType: "touch" });
}

describe("ModifierKeys", () => {
  afterEach(() => {
    window.matchMedia = matchMedia;
  });

  it("is not there without a touch screen", () => {
    touchScreen(false);
    renderUI(<ModifierKeys />);
    expect(screen.queryByRole("group", { name: "Modifier keys" })).toBeNull();
  });

  it("latches a key on a tap, and lets it up on another", () => {
    touchScreen(true);
    const { store } = renderUI(<ModifierKeys />);

    tap(key("Shift"));
    expect(store.getState().heldKeys.shift).toBe("latched");
    expect(key("Shift")).toHaveAttribute("aria-pressed", "true");

    tap(key("Shift"));
    expect(store.getState().heldKeys.shift).toBeNull();
    expect(key("Shift")).toHaveAttribute("aria-pressed", "false");
  });

  it("holds a key down while pressed, and lets it up after drawing with it", () => {
    touchScreen(true);
    const { store } = renderUI(<ModifierKeys />);

    fireEvent.pointerDown(key("Alt"), { pointerId: 3, pointerType: "touch" });
    expect(store.getState().heldKeys.alt).toBe("held");
    expect(store.heldModifiers().alt).toBe(true);
    // Something drawn while it was held, by the other hand.
    store.typeText("x");
    fireEvent.pointerUp(key("Alt"), { pointerId: 3, pointerType: "touch" });

    expect(store.getState().heldKeys.alt).toBeNull();
  });

  it("lets latched keys up once they are used, and leaves held ones down", () => {
    touchScreen(true);
    const { store } = renderUI(<ModifierKeys />);
    tap(key("Shift"));
    fireEvent.pointerDown(key("Alt"), { pointerId: 4, pointerType: "touch" });

    store.releaseLatchedKeys();

    expect(store.getState().heldKeys).toMatchObject({ shift: null, alt: "held" });
  });
});
