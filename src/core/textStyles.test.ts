import { describe, expect, it } from "vitest";
import { needsRoom, styleText, TEXT_STYLES, type TextStyle } from "@/core/textStyles";

function byId(id: string): TextStyle {
  const found = TEXT_STYLES.find((s) => s.id === id);
  if (!found) throw new Error(`no style ${id}`);
  return found;
}

const styled = (id: string, text: string, spaced = false) => styleText(byId(id), text, spaced);

describe("TEXT_STYLES", () => {
  it("has a unique id and name for every style", () => {
    expect(new Set(TEXT_STYLES.map((s) => s.id)).size).toBe(TEXT_STYLES.length);
    expect(new Set(TEXT_STYLES.map((s) => s.name)).size).toBe(TEXT_STYLES.length);
  });

  it("puts the familiar alphabets first", () => {
    expect(TEXT_STYLES.slice(0, 3).map((s) => s.name)).toEqual(["Bold", "Italic", "Bold italic"]);
  });

  it("swaps letters and digits in the math alphabets, with the letters kept elsewhere", () => {
    expect(styled("bold", "Ab 1")).toBe("𝐀𝐛 𝟏");
    expect(styled("script", "Be")).toBe("ℬℯ");
    expect(styled("fraktur", "Hi")).toBe("ℌ𝔦");
    expect(styled("double-struck", "Rz 9")).toBe("ℝ𝕫 𝟡");
    expect(styled("italic", "h")).toBe("ℎ");
  });

  it("leaves digits plain in a style with none of its own", () => {
    expect(styled("bold-script", "a1")).toBe("𝓪1");
    expect(styled("sans-italic", "7")).toBe("7");
    expect(styled("circled-filled", "A1")).toBe("🅐1");
  });

  it("uses a style's own digits, and its gaps", () => {
    expect(styled("circled", "a0 19")).toBe("ⓐ⓪ ①⑨");
    expect(styled("parenthesized", "a10")).toBe("⒜⑴0");
  });

  it("borrows the other case when a style has one", () => {
    expect(styled("squared", "hi")).toBe("🄷🄸");
    expect(styled("currency", "a")).toBe("₳");
    expect(styled("subscript", "A")).toBe("ₐ");
  });

  it("keeps capitals full height in small caps", () => {
    expect(styled("small-caps", "Hello")).toBe("Hᴇʟʟᴏ");
  });

  it("turns each line end to end", () => {
    expect(styled("upside-down", "ab!\ncd")).toBe("¡qɐ\npɔ");
    expect(styled("mirrored", "ab")).toBe("dɒ");
  });

  it("marks every character but a space", () => {
    expect(styled("strikethrough", "a b")).toBe("a̶ b̶");
  });

  it("widens to fullwidth, spaces too", () => {
    expect(styled("fullwidth", "A b")).toBe("Ａ　ｂ");
  });

  it("brackets every character but a space", () => {
    expect(styled("bracket-white-corner", "ab c")).toBe("『a』『b』 『c』");
    expect(styled("bracket-boxed", "a")).toBe("[\u0332\u0305a\u0332\u0305]");
  });

  it("names every style in words, not by its symbols", () => {
    for (const { name } of TEXT_STYLES) expect(name).toMatch(/^[A-Z][a-z-]*( [a-z-]+)*$/i);
  });

  it("joins characters, line by line", () => {
    expect(styled("waves-between", "ab\nc")).toBe("≋a≋b≋\n≋c≋");
    expect(styled("sparkles-between", "ab")).toBe("a✧b");
  });

  it("puts an ornament round each line", () => {
    expect(styled("ornament-shade-ramp", "hi")).toBe("░▒▓█ hi █▓▒░");
  });

  it("spaces each line's characters, keeping marks with their letters", () => {
    expect(styled("bold", "ab\nc", true)).toBe("𝐚 𝐛\n𝐜");
    expect(styled("underline", "ab", true)).toBe("a̲ b̲");
  });

  it("spaces a style only when nearly all of its characters are too wide", () => {
    // As Menlo's fallbacks draw them: enclosed letters wide throughout,
    // and a math alphabet wide only at m and w.
    const enclosed = (g: string) => (/[\u2460-\u24ff\u{1f100}-\u{1f1ff}]/u.test(g) ? 1.66 : 1);
    const math = (g: string) => (["𝐦", "𝐰", "𝐌", "𝐖"].includes(g) ? 1.6 : 0.9);
    expect(needsRoom(byId("circled"), enclosed)).toBe(true);
    expect(needsRoom(byId("squared"), enclosed)).toBe(true);
    expect(needsRoom(byId("bold"), math)).toBe(false);
    // Nothing measured, as where there is no canvas: nothing spaced.
    expect(needsRoom(byId("circled"), () => 0)).toBe(false);
  });
});
