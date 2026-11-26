import { describe, expect, it } from "vitest";
import { marked, spoken } from "@/core/marks";

describe("marks", () => {
  it("writes each state after the name, after a middle dot", () => {
    expect(marked("Ink", [])).toBe("Ink");
    expect(marked("Ink", ["edited"])).toBe("Ink · edited");
    expect(marked("Harbor", ["not saved", "in use"])).toBe("Harbor · not saved · in use");
  });

  it("separates them with commas for a screen reader", () => {
    expect(spoken("Ink", [])).toBe("Ink");
    expect(spoken("Ink", ["edited", "in use"])).toBe("Ink, edited, in use");
  });
});
