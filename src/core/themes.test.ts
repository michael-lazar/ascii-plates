import { describe, expect, it } from "vitest";
import { isConcreteColor } from "@/core/colors";
import { readPalette, THEMES } from "@/core/themes";

describe("built-in themes", () => {
  it.each(THEMES.map((theme) => [theme.name, theme] as const))(
    "%s has sixteen colours and concrete default colours",
    (_, theme) => {
      expect(readPalette(theme.palette)).toEqual(theme.palette);
      expect(isConcreteColor(theme.defaultColors.fg)).toBe(true);
      expect(isConcreteColor(theme.defaultColors.bg)).toBe(true);
    },
  );

  it("have ids of their own", () => {
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
  });
});
