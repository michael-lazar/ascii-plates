import { describe, expect, it } from "vitest";
import { CANVAS_ENTRY_ATTR, isTextEntry } from "@/ui/dom";

describe("isTextEntry", () => {
  it("recognises the fields a key press belongs to", () => {
    expect(isTextEntry({ tagName: "INPUT" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTextEntry({ tagName: "SELECT" })).toBe(true);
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
