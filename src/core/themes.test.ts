import { describe, expect, it } from "vitest";
import { directFromHex, isDefaultColor } from "@/core/colors";
import { getTheme, readPalette, THEMES } from "@/core/themes";

describe("built-in themes", () => {
  it("copies each default colour out of the slot it names", () => {
    const vga = getTheme("vga");
    expect(vga.defaultColors).toEqual({
      fg: directFromHex(vga.palette[7]!),
      bg: directFromHex(vga.palette[0]!),
    });
  });

  it.each(THEMES.map((theme) => [theme.name, theme] as const))(
    "%s has sixteen colours and default colours of its own",
    (_, theme) => {
      expect(readPalette(theme.palette)).toEqual(theme.palette);
      expect(isDefaultColor(theme.defaultColors.fg)).toBe(true);
      expect(isDefaultColor(theme.defaultColors.bg)).toBe(true);
    },
  );

  it("have ids of their own", () => {
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
  });
});
