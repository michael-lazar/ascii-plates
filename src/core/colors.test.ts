import { describe, expect, it } from "vitest";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  checkerTone,
  directColor,
  directFromHex,
  extendedHex,
  grayOf,
  hexToRgb,
  indexedHex,
  isDirectColor,
  isExtendedColor,
  isIndexedColor,
  isPaletteIndex,
  isValidColorRef,
  normalizeHex,
  resolveColor,
} from "@/core/colors";
import {
  colorName,
  findTheme,
  getTheme,
  isBuiltInTheme,
  readPalette,
  themeLabel,
  themeName,
  themeStatus,
  userThemeId,
} from "@/core/themes";

const VGA = getTheme("vga");

describe("colour kinds", () => {
  it("tells a slot, a fixed colour and a direct colour apart", () => {
    expect(isPaletteIndex(15)).toBe(true);
    expect(isPaletteIndex(16)).toBe(false);
    expect(isIndexedColor(16)).toBe(true);
    expect(isIndexedColor(255)).toBe(true);
    expect(isIndexedColor(256)).toBe(false);
    expect(isDirectColor(directColor(0, 0, 0))).toBe(true);
    expect(isDirectColor(255)).toBe(false);
  });

  it("counts fixed and direct colours as outside the palette", () => {
    expect(isExtendedColor(4)).toBe(false);
    expect(isExtendedColor(COLOR_DEFAULT)).toBe(false);
    expect(isExtendedColor(208)).toBe(true);
    expect(isExtendedColor(directColor(1, 2, 3))).toBe(true);
  });

  it("accepts every kind as a colour, and nothing between them", () => {
    for (const color of [
      COLOR_DEFAULT,
      COLOR_INHERIT,
      0,
      15,
      16,
      255,
      directColor(255, 255, 255),
    ]) {
      expect(isValidColorRef(color)).toBe(true);
    }
    for (const color of [-3, 256, 1000, 1.5, directColor(255, 255, 255) + 1]) {
      expect(isValidColorRef(color)).toBe(false);
    }
  });

  it("keeps black and white as direct colours distinct from slots", () => {
    expect(directColor(0, 0, 0)).not.toBe(0);
    expect(extendedHex(directColor(0, 0, 0))).toBe("#000000");
    expect(extendedHex(directColor(255, 255, 255))).toBe("#ffffff");
  });
});

describe("the 256-colour table", () => {
  it("lays out the cube with red slowest and blue fastest", () => {
    expect(indexedHex(16)).toBe("#000000");
    expect(indexedHex(21)).toBe("#0000ff");
    expect(indexedHex(46)).toBe("#00ff00");
    expect(indexedHex(196)).toBe("#ff0000");
    expect(indexedHex(208)).toBe("#ff8700");
    expect(indexedHex(231)).toBe("#ffffff");
  });

  it("runs the greys from near black to near white", () => {
    expect(indexedHex(232)).toBe("#080808");
    expect(indexedHex(255)).toBe("#eeeeee");
  });
});

describe("hex", () => {
  it("reads three or six digits, with or without the hash", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex(" f0783c ")).toBe("#f0783c");
    expect(normalizeHex("#f0783")).toBeNull();
    expect(normalizeHex("red")).toBeNull();
  });

  it("makes a direct colour from a hex string and back", () => {
    const color = directFromHex("#f0783c");
    expect(color).toBe(directColor(240, 120, 60));
    expect(extendedHex(color!)).toBe("#f0783c");
    expect(directFromHex("nope")).toBeNull();
  });
});

describe("resolveColor", () => {
  it("looks a slot up in the palette", () => {
    expect(resolveColor(1, VGA, "fg", VGA.defaultColors)).toBe("#aa0000");
  });

  it("resolves fixed and direct colours without the palette", () => {
    expect(resolveColor(208, VGA, "fg", VGA.defaultColors)).toBe("#ff8700");
    expect(resolveColor(directColor(1, 2, 3), VGA, "bg", VGA.defaultColors)).toBe("#010203");
  });

  it("resolves the specials to the default colours", () => {
    expect(resolveColor(COLOR_DEFAULT, VGA, "fg", VGA.defaultColors)).toBe("#aaaaaa");
    expect(resolveColor(COLOR_INHERIT, VGA, "bg", VGA.defaultColors)).toBe("#000000");
  });
});

describe("grayOf", () => {
  it("leaves black, white and greys as they are", () => {
    expect(grayOf("#000000")).toBe("#000000");
    expect(grayOf("#ffffff")).toBe("#ffffff");
    expect(grayOf("#808080")).toBe("#808080");
  });

  it("weighs the channels by how light they look", () => {
    expect(grayOf("#00ff00") > grayOf("#ff0000")).toBe(true);
    expect(grayOf("#ff0000") > grayOf("#0000ff")).toBe(true);
  });

  it("makes VGA's Red and Bright Black nearly the same grey", () => {
    const red = Number.parseInt(grayOf(VGA.palette[1]!).slice(1, 3), 16);
    const brightBlack = Number.parseInt(grayOf(VGA.palette[8]!).slice(1, 3), 16);
    expect(Math.abs(red - brightBlack)).toBeLessThanOrEqual(3);
  });
});

describe("checkerTone", () => {
  /** WCAG's contrast ratio between two colours. */
  function contrast(a: string, b: string): number {
    const lum = (hex: string) => {
      const v = Number.parseInt(grayOf(hex).slice(1, 3), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  }

  it("lightens a dark paper and darkens a light one", () => {
    expect(checkerTone("#000000")).toBe("#191919");
    expect(checkerTone("#ffffff")).toBe("#eaeaea");
  });

  it("keeps the same contrast with the paper whatever the paper is", () => {
    for (const paper of ["#000000", "#272822", "#ffffff", "#808080", "#101820"]) {
      expect(contrast(paper, checkerTone(paper))).toBeCloseTo(1.2, 1);
    }
  });

  it("keeps a tinted paper's hue", () => {
    const [r, g, b] = hexToRgb(checkerTone("#272822"));
    expect(g).toBeGreaterThan(b);
    expect(r).toBeGreaterThan(b);
  });
});

describe("themes", () => {
  const dusk = {
    id: userThemeId("Dusk"),
    name: "Dusk",
    palette: VGA.palette.map((color, slot) => (slot === 1 ? "#c2452d" : color)),
    defaultColors: VGA.defaultColors,
  };

  it("finds built-in and saved themes by id", () => {
    expect(findTheme("vga", [])).toBe(VGA);
    expect(findTheme(dusk.id, [dusk])).toBe(dusk);
    expect(findTheme(dusk.id, [])).toBeUndefined();
    expect(isBuiltInTheme("vga")).toBe(true);
    expect(isBuiltInTheme(dusk.id)).toBe(false);
  });

  it("names a theme from its id alone", () => {
    expect(themeName("vga")).toBe("VGA");
    expect(themeName(userThemeId("Dusk"))).toBe("Dusk");
  });

  it("says how a palette stands against the theme it names", () => {
    expect(themeStatus("vga", VGA.palette, VGA.defaultColors, [])).toBe("clean");
    expect(themeStatus("vga", dusk.palette, VGA.defaultColors, [])).toBe("modified");
    expect(themeStatus(dusk.id, dusk.palette, VGA.defaultColors, [dusk])).toBe("clean");
    expect(themeStatus(dusk.id, dusk.palette, VGA.defaultColors, [])).toBe("unsaved");
  });

  it("counts a moved default colour as a modification", () => {
    expect(themeStatus("vga", VGA.palette, { ...VGA.defaultColors, bg: 4 }, [])).toBe("modified");
    expect(themeStatus("vga", VGA.palette, { ...VGA.defaultColors, fg: 1 }, [])).toBe("modified");
  });

  it("labels the theme with its state", () => {
    expect(themeLabel("vga", VGA.palette, VGA.defaultColors, [])).toBe("VGA");
    expect(themeLabel("vga", dusk.palette, VGA.defaultColors, [])).toBe("VGA · edited");
    expect(themeLabel(dusk.id, dusk.palette, VGA.defaultColors, [])).toBe("Dusk · not saved");
  });

  it("reads a palette only when it is sixteen hex colours", () => {
    expect(readPalette(VGA.palette)).toEqual(VGA.palette);
    expect(readPalette(VGA.palette.slice(1))).toBeNull();
    expect(readPalette(VGA.palette.map(() => "red"))).toBeNull();
    expect(readPalette("vga")).toBeNull();
  });

  it("names each kind of colour", () => {
    expect(colorName(COLOR_DEFAULT)).toBe("Default");
    expect(colorName(COLOR_INHERIT)).toBe("Transparent");
    expect(colorName(1)).toBe("Red");
    expect(colorName(208)).toBe("ANSI 208");
    expect(colorName(directColor(240, 120, 60))).toBe("#f0783c");
  });
});
