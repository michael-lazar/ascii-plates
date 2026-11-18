import { describe, expect, it } from "vitest";
import {
  firstGrapheme,
  getAmbiguousWidth,
  graphemeWidth,
  isAmbiguousCodePoint,
  stringWidth,
  toGraphemes,
  withAmbiguousWidth,
} from "@/core/unicode";

describe("graphemeWidth", () => {
  it("treats ascii and latin as single width", () => {
    for (const g of ["a", "Z", "0", " ", "~", "é", "ß"]) {
      expect(graphemeWidth(g), g).toBe(1);
    }
  });

  it("treats box drawing and block elements as single width", () => {
    for (const g of ["─", "┌", "█", "░", "╡"]) {
      expect(graphemeWidth(g), g).toBe(1);
    }
  });

  it("treats CJK as double width", () => {
    for (const g of ["漢", "字", "あ", "カ", "한", "Ａ"]) {
      expect(graphemeWidth(g), g).toBe(2);
    }
  });

  it("treats emoji as double width", () => {
    for (const g of ["\u{1f600}", "\u{1f30a}", "\u{1f3db}️", "❤️"]) {
      expect(graphemeWidth(g), g).toBe(2);
    }
  });

  it("treats recent emoji as double width", () => {
    // Unicode 16 and 17 additions the hand-kept table had missed.
    for (const g of [
      "\u{1fa8a}",
      "\u{1fa8e}",
      "\u{1fac8}",
      "\u{1facd}",
      "\u{1faea}",
      "\u{1faef}",
      "\u{1f6d8}",
    ]) {
      expect(graphemeWidth(g), g).toBe(2);
    }
  });

  it("treats the trigrams and digrams as double width, as Unicode 16 made them", () => {
    for (const g of ["☰", "☷", "⚊", "⚏", "\u{1d300}"]) {
      expect(graphemeWidth(g), g).toBe(2);
    }
  });

  it("honours presentation selectors over the base character width", () => {
    expect(graphemeWidth("❤")).toBe(1); // bare heart is text presentation
    expect(graphemeWidth("❤️")).toBe(2); // VS16 forces emoji
    expect(graphemeWidth("✌︎")).toBe(1); // VS15 forces text
  });

  it("treats ZWJ sequences as a single double-width cell", () => {
    const family = "\u{1f468}‍\u{1f469}‍\u{1f467}";
    expect(graphemeWidth(family)).toBe(2);
  });

  it("treats flags as a single double-width cell", () => {
    expect(graphemeWidth("\u{1f1ef}\u{1f1f5}")).toBe(2);
  });

  it("returns 1 for the empty string", () => {
    expect(graphemeWidth("")).toBe(1);
  });
});

describe("toGraphemes", () => {
  it("keeps ZWJ sequences intact", () => {
    expect(toGraphemes("a\u{1f468}‍\u{1f469}‍\u{1f467}b")).toEqual([
      "a",
      "\u{1f468}‍\u{1f469}‍\u{1f467}",
      "b",
    ]);
  });

  it("keeps combining marks attached to their base", () => {
    expect(toGraphemes("é")).toEqual(["é"]);
  });

  it("keeps flags intact", () => {
    expect(toGraphemes("\u{1f1ef}\u{1f1f5}")).toEqual(["\u{1f1ef}\u{1f1f5}"]);
  });
});

describe("stringWidth", () => {
  it("sums grapheme widths", () => {
    expect(stringWidth("abc")).toBe(3);
    expect(stringWidth("漢字")).toBe(4);
    expect(stringWidth("a漢b")).toBe(4);
    expect(stringWidth("")).toBe(0);
  });
});

describe("firstGrapheme", () => {
  it("returns the leading cluster", () => {
    expect(firstGrapheme("abc")).toBe("a");
    expect(firstGrapheme("\u{1f468}‍\u{1f469}x")).toBe("\u{1f468}‍\u{1f469}");
    expect(firstGrapheme("")).toBe("");
  });
});

describe("ambiguous width", () => {
  it("knows the characters Unicode leaves to the context", () => {
    for (const char of ["─", "▒", "○", "→", "°", "Ω", "①"]) {
      expect(isAmbiguousCodePoint(char.codePointAt(0)!)).toBe(true);
    }
    for (const char of ["a", "漢", "\u0301", "\ue000"]) {
      expect(isAmbiguousCodePoint(char.codePointAt(0)!)).toBe(false);
    }
  });

  it("takes one column unless told otherwise", () => {
    expect(getAmbiguousWidth()).toBe(1);
    expect(graphemeWidth("─")).toBe(1);
  });

  it("takes two where ambiguous characters are wide, and goes back after", () => {
    withAmbiguousWidth(2, () => {
      expect(graphemeWidth("─")).toBe(2);
      expect(stringWidth("┌──┐")).toBe(8);
    });
    expect(graphemeWidth("─")).toBe(1);
  });

  it("changes nothing that is not ambiguous", () => {
    withAmbiguousWidth(2, () => {
      expect(graphemeWidth("a")).toBe(1);
      expect(graphemeWidth("漢")).toBe(2);
      expect(graphemeWidth("\u2764\ufe0e")).toBe(1);
    });
  });
});
