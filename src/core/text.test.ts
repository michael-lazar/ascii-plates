import { describe, expect, it } from "vitest";
import { alignOffset, wrapText } from "@/core/text";

describe("wrapText", () => {
  it("returns nothing for empty text", () => {
    expect(wrapText("", 10)).toEqual([]);
  });

  it("leaves text that fits on one line", () => {
    expect(wrapText("hello world", 20)).toEqual(["hello world"]);
  });

  it("wraps on word boundaries", () => {
    expect(wrapText("the quick brown fox", 10)).toEqual(["the quick", "brown fox"]);
  });

  it("treats newlines as hard breaks", () => {
    expect(wrapText("one\ntwo", 20)).toEqual(["one", "two"]);
  });

  it("keeps blank paragraphs", () => {
    expect(wrapText("a\n\nb", 20)).toEqual(["a", "", "b"]);
  });

  it("measures columns, so CJK wraps at half the grapheme count", () => {
    expect(wrapText("漢字漢字 漢字", 8)).toEqual(["漢字漢字", "漢字"]);
  });

  it("breaks a word wider than the line", () => {
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("never splits a double-width grapheme across lines", () => {
    // Width 3 cannot fit two wide graphemes, so each line holds one.
    expect(wrapText("漢字漢", 3)).toEqual(["漢", "字", "漢"]);
  });

  it("collapses runs of spaces between words", () => {
    expect(wrapText("a    b", 20)).toEqual(["a b"]);
  });

  it("passes text through unwrapped at width 0", () => {
    expect(wrapText("a very long line indeed", 0)).toEqual(["a very long line indeed"]);
  });
});

describe("alignOffset", () => {
  it("left aligns at zero", () => {
    expect(alignOffset(4, 10, "left")).toBe(0);
  });

  it("centers with a leftward bias on odd remainders", () => {
    expect(alignOffset(4, 10, "center")).toBe(3);
    expect(alignOffset(5, 10, "center")).toBe(2);
  });

  it("right aligns against the far edge", () => {
    expect(alignOffset(4, 10, "right")).toBe(6);
  });

  it("never returns a negative offset when the line overflows", () => {
    expect(alignOffset(20, 10, "center")).toBe(0);
    expect(alignOffset(20, 10, "right")).toBe(0);
  });
});
