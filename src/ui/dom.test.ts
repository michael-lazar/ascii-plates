import { describe, expect, it } from "vitest";
import { isTextEntry } from "@/ui/dom";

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

  it("tolerates values that are not elements", () => {
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(undefined)).toBe(false);
    expect(isTextEntry("INPUT")).toBe(false);
    expect(isTextEntry({})).toBe(false);
  });
});
