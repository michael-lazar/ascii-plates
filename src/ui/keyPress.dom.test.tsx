import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUI } from "@/test/utils";
import { App } from "@/ui/App";
import { chordOfAccelerator, chordOfEvent, flashShortcut, KEY_PRESSED_ATTR } from "@/ui/keyPress";

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

describe("chordOfEvent", () => {
  it("writes the modifiers in order, then the key", () => {
    expect(chordOfEvent(key({ key: "1", metaKey: true }))).toBe("Accel+1");
    expect(chordOfEvent(key({ key: "x", ctrlKey: true, shiftKey: true }))).toBe("Accel+Shift+X");
    expect(chordOfEvent(key({ key: "F3" }))).toBe("F3");
    expect(chordOfEvent(key({ key: "+", metaKey: true, shiftKey: true }))).toBe("Accel+Shift+=");
  });

  it("is nothing for a modifier on its own", () => {
    expect(chordOfEvent(key({ key: "Shift", shiftKey: true }))).toBeNull();
  });
});

describe("chordOfAccelerator", () => {
  it("reads an Electron accelerator as a chord", () => {
    expect(chordOfAccelerator("CmdOrCtrl+Shift+P")).toBe("Accel+Shift+P");
    expect(chordOfAccelerator("CmdOrCtrl+'")).toBe("Accel+'");
    expect(chordOfAccelerator("CmdOrCtrl+a")).toBe("Accel+A");
  });
});

describe("a button's shortcut", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds the button down while the key is", () => {
    vi.useFakeTimers();
    renderUI(<App />);
    const brush = screen.getByRole("button", { name: "Brush" });

    // The browser build's key for it, with Alt (see webKeys.ts).
    fireEvent.keyDown(window, { key: "2", code: "Digit2", ctrlKey: true, altKey: true });
    expect(brush).toHaveAttribute(KEY_PRESSED_ATTR);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.keyUp(window, { key: "Control" });
    expect(brush).not.toHaveAttribute(KEY_PRESSED_ATTR);
  });

  it("stays down long enough to be seen after a tap", () => {
    vi.useFakeTimers();
    renderUI(<App />);
    const f1 = screen.getByRole("button", { name: /^F1, / });

    fireEvent.keyDown(window, { key: "F1" });
    fireEvent.keyUp(window, { key: "F1" });
    expect(f1).toHaveAttribute(KEY_PRESSED_ATTR);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(f1).not.toHaveAttribute(KEY_PRESSED_ATTR);
  });

  it("leaves a disabled button up", () => {
    const { store } = renderUI(<App />);
    store.setTool("select");
    const deselect = screen.getByRole("button", { name: "Deselect" });

    fireEvent.keyDown(window, { key: "d", ctrlKey: true });

    expect(deselect).toBeDisabled();
    expect(deselect).not.toHaveAttribute(KEY_PRESSED_ATTR);
  });

  it("keeps a button down that its own key has just disabled", () => {
    const { store } = renderUI(<App />);
    store.setTool("stamp");
    act(() => {
      store.grabStamp({ x: 0, y: 0, width: 2, height: 1 }, false, { x: 0, y: 0 });
    });
    const clear = screen.getByTitle("Clear the stamp (Esc)");
    expect(clear).toBeEnabled();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(clear).toBeDisabled();
    expect(clear).toHaveAttribute(KEY_PRESSED_ATTR);
  });

  it("holds the paste mode down while its letter is", () => {
    const { store } = renderUI(<App />);
    store.setTool("stamp");
    const under = screen.getByRole("button", { name: "Paste under" });

    fireEvent.keyDown(window, { key: "u" });

    expect(under).toHaveAttribute(KEY_PRESSED_ATTR);
  });

  it("is shown for a desktop menu's keys", () => {
    vi.useFakeTimers();
    renderUI(<App />);
    const grid = screen.getByRole("button", { name: "Cell grid" });

    flashShortcut(chordOfAccelerator("CmdOrCtrl+'"));
    expect(grid).toHaveAttribute(KEY_PRESSED_ATTR);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(grid).not.toHaveAttribute(KEY_PRESSED_ATTR);
  });
});
