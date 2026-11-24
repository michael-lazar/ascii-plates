import { describe, expect, it } from "vitest";
import { choosesNibShape, toolNib } from "@/state/types";

describe("toolNib", () => {
  it("draws each shape with its own nib, at the chosen size", () => {
    expect(choosesNibShape("box")).toBe(false);
    expect(choosesNibShape("ellipse")).toBe(false);
    expect(toolNib("box", { shape: "circle", size: 4 })).toEqual({ shape: "square", size: 4 });
    expect(toolNib("ellipse", { shape: "cross", size: 4 })).toEqual({ shape: "circle", size: 4 });
  });

  it("leaves the freehand tools the nib they were given", () => {
    for (const tool of ["brush", "erase", "line"] as const) {
      expect(choosesNibShape(tool)).toBe(true);
      expect(toolNib(tool, { shape: "cross", size: 3 })).toEqual({ shape: "cross", size: 3 });
    }
  });
});
