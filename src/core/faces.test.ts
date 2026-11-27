import { describe, expect, it } from "vitest";
import { faceNames, facesOf } from "@/core/faces";

describe("facesOf", () => {
  it("finds the four faces of a full family", () => {
    expect(facesOf(["Regular", "Bold", "Italic", "Bold Italic"])).toEqual({
      bold: true,
      italic: true,
      boldItalic: true,
    });
  });

  it("finds none in a family of one face", () => {
    expect(facesOf(["Regular"])).toEqual({ bold: false, italic: false, boldItalic: false });
  });

  it("takes an oblique for an italic, and a heavier weight for a bold", () => {
    expect(facesOf(["Book", "Oblique", "Semibold", "Black Oblique"])).toEqual({
      bold: true,
      italic: true,
      boldItalic: true,
    });
  });

  it("does not take a bold italic for a bold or an italic", () => {
    expect(facesOf(["Regular", "Bold Italic"])).toEqual({
      bold: false,
      italic: false,
      boldItalic: true,
    });
  });
});

describe("faceNames", () => {
  it("lists the regular face first, then the ones there are", () => {
    expect(faceNames({ bold: false, italic: false, boldItalic: false })).toEqual(["Regular"]);
    expect(faceNames({ bold: true, italic: false, boldItalic: true })).toEqual([
      "Regular",
      "Bold",
      "Bold Italic",
    ]);
  });
});
