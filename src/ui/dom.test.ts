import { describe, expect, it } from "vitest";
import { CANVAS_ENTRY_ATTR, controlTakesKey, isFormControl, isTextEntry } from "@/ui/dom";

describe("isTextEntry", () => {
  it("recognises the fields a key press belongs to", () => {
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT", type: "number" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
  });

  it("does not count a control that takes no text", () => {
    // Counted once, a click on one left every editor key dead.
    expect(isTextEntry({ tagName: "INPUT", type: "checkbox" })).toBe(false);
    expect(isTextEntry({ tagName: "INPUT", type: "range" })).toBe(false);
    expect(isTextEntry({ tagName: "SELECT" })).toBe(false);
  });

  it("recognises contenteditable regardless of tag", () => {
    expect(isTextEntry({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("rejects everything else", () => {
    expect(isTextEntry({ tagName: "DIV" })).toBe(false);
    expect(isTextEntry({ tagName: "CANVAS" })).toBe(false);
    expect(isTextEntry({ tagName: "BUTTON" })).toBe(false);
  });

  it("does not count the canvas's own entry field", () => {
    // It is an input, but it holds the focus on the canvas's behalf: the
    // editor's keys still have to reach the plate while it is focused.
    const entry = {
      tagName: "INPUT",
      getAttribute: (name: string) => (name === CANVAS_ENTRY_ATTR ? "" : null),
    };
    expect(isTextEntry(entry)).toBe(false);

    const field = { tagName: "INPUT", getAttribute: () => null };
    expect(isTextEntry(field)).toBe(true);
  });

  it("tolerates values that are not elements", () => {
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(undefined)).toBe(false);
    expect(isTextEntry("INPUT")).toBe(false);
    expect(isTextEntry({})).toBe(false);
  });
});

describe("isFormControl", () => {
  it("recognises the controls that set a value without taking text", () => {
    expect(isFormControl({ tagName: "INPUT", type: "checkbox" })).toBe(true);
    expect(isFormControl({ tagName: "INPUT", type: "radio" })).toBe(true);
    expect(isFormControl({ tagName: "INPUT", type: "range" })).toBe(true);
    expect(isFormControl({ tagName: "SELECT" })).toBe(true);
    expect(isFormControl({ tagName: "INPUT", type: "text" })).toBe(false);
    expect(isFormControl({ tagName: "BUTTON" })).toBe(false);
  });

  it("leaves a key with Cmd or Ctrl to the editor", () => {
    const checkbox = { tagName: "INPUT", type: "checkbox" };
    expect(controlTakesKey(checkbox, { ctrlKey: false, metaKey: false })).toBe(true);
    expect(controlTakesKey(checkbox, { ctrlKey: true, metaKey: false })).toBe(false);
    expect(controlTakesKey(checkbox, { ctrlKey: false, metaKey: true })).toBe(false);
  });
});
