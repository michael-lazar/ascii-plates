import { describe, expect, it } from "vitest";
import { directFromHex } from "@/core/colors";
import {
  readThemeFile,
  schemeToTheme,
  type ThemeRead,
  themeFileName,
  windowsTerminalScheme,
} from "@/core/themeFiles";
import { getTheme, THEMES, userThemeId } from "@/core/themes";

const VGA = getTheme("vga");

function scheme(read: ThemeRead) {
  if (!read.ok) throw new Error(`did not read: ${JSON.stringify(read)}`);
  return read.scheme;
}

/** VGA as a scheme copied out of Windows Terminal's settings.json, comment and comma included. */
const VGA_SCHEME = `{
    // Copied out of settings.json, with its comma.
    "name": "VGA",
    "foreground": "#AAAAAA",
    "background": "#000000",
    "cursorColor": "#FFFFFF",
    "black": "#000000", "red": "#AA0000", "green": "#00AA00", "yellow": "#AA5500",
    "blue": "#0000AA", "purple": "#AA00AA", "cyan": "#00AAAA", "white": "#AAAAAA",
    "brightBlack": "#555555", "brightRed": "#FF5555", "brightGreen": "#55FF55",
    "brightYellow": "#FFFF55", "brightBlue": "#5555FF", "brightPurple": "#FF55FF",
    "brightCyan": "#55FFFF", "brightWhite": "#FFFFFF",
},
`;

describe("readThemeFile", () => {
  it("reads a Windows Terminal scheme, with its name", () => {
    expect(scheme(readThemeFile(VGA_SCHEME))).toEqual({
      name: "VGA",
      palette: VGA.palette,
      foreground: "#aaaaaa",
      background: "#000000",
    });
  });

  it("falls back to slot 7 on slot 0 without a foreground and background, and to no name", () => {
    const bare = VGA_SCHEME.replace(/"(name|foreground|background)": "[^"]*",/g, "");
    expect(scheme(readThemeFile(bare))).toMatchObject({
      name: null,
      foreground: VGA.palette[7],
      background: VGA.palette[0],
    });
  });

  it("names the first slot missing, by its key", () => {
    expect(readThemeFile(VGA_SCHEME.replace('"brightBlue": "#5555FF",', ""))).toEqual({
      ok: false,
      problem: { kind: "missing", slot: 12, key: "brightBlue" },
    });
  });

  it("says which colour will not read", () => {
    expect(readThemeFile(VGA_SCHEME.replace('"#AA5500"', '"DarkGoldenrod"'))).toMatchObject({
      problem: { kind: "badColor", slot: 3, value: "DarkGoldenrod" },
    });
    expect(readThemeFile(VGA_SCHEME.replace('"#AAAAAA",\n', '"grey",\n'))).toMatchObject({
      problem: { kind: "badColor", slot: "foreground", value: "grey" },
    });
  });

  it("reads a scheme saved with a byte order mark", () => {
    expect(scheme(readThemeFile(`﻿${VGA_SCHEME}`)).name).toBe("VGA");
  });

  it("leaves a name that ends in a comma and a bracket as it is", () => {
    const named = VGA_SCHEME.replace('"name": "VGA"', '"name": "VGA, }]"');
    expect(scheme(readThemeFile(named)).name).toBe("VGA, }]");
  });

  it("reads a colour with an alpha channel as the colour, dropping the alpha", () => {
    const alpha = VGA_SCHEME.replace('"red": "#AA0000"', '"red": "#AA0000FF"').replace(
      '"background": "#000000"',
      '"background": "#00000080"',
    );
    expect(scheme(readThemeFile(alpha))).toMatchObject({
      palette: VGA.palette,
      background: "#000000",
    });
  });

  it.each([
    ["an empty text", ""],
    ["prose", "The quick brown fox."],
    ["a document", '{"version":6,"width":80,"height":24}'],
    ["a list of schemes", `[${VGA_SCHEME.trim().replace(/,$/, "")}]`],
    ["a settings file", `{"schemes": [${VGA_SCHEME.trim().replace(/,$/, "")}]}`],
    ["broken JSON", '{"name": "VGA", "black": '],
    ["another terminal's theme", "color0 #000000\ncolor1 #aa0000"],
  ])("refuses %s as unreadable", (_, text) => {
    expect(readThemeFile(text)).toEqual({ ok: false, problem: { kind: "unreadable" } });
  });
});

describe("schemeToTheme", () => {
  it("keeps a foreground and background on a slot as that slot", () => {
    const theme = schemeToTheme(scheme(readThemeFile(VGA_SCHEME)), "Mine");
    expect(theme).toEqual({
      id: userThemeId("Mine"),
      name: "Mine",
      palette: VGA.palette,
      defaultColors: VGA.defaultColors,
    });
  });

  it("keeps one off the sixteen as its own colour", () => {
    const text = VGA_SCHEME.replace('"background": "#000000"', '"background": "#282a36"');
    const theme = schemeToTheme(scheme(readThemeFile(text)), "Mine");
    expect(theme.defaultColors).toEqual({
      fg: directFromHex("#aaaaaa"),
      bg: directFromHex("#282a36"),
    });
  });

  it("keeps one equal to a slot as its own colour, not tied to the slot", () => {
    const theme = schemeToTheme(scheme(readThemeFile(VGA_SCHEME)), "Mine");
    // VGA's foreground is the grey of its White, but a copy of it.
    expect(theme.defaultColors.fg).toBe(directFromHex(theme.palette[7]!));
  });
});

describe("windowsTerminalScheme", () => {
  it.each(THEMES.map((theme) => [theme.name, theme] as const))(
    "writes %s so that it reads back the same",
    (name, theme) => {
      const text = windowsTerminalScheme(name, theme.palette, theme.defaultColors);
      const json = JSON.parse(text) as Record<string, string>;
      expect(Object.keys(json)).toHaveLength(19);
      expect(json.name).toBe(name);
      const back = schemeToTheme(scheme(readThemeFile(text)), name);
      expect(back.palette).toEqual(theme.palette);
      expect(back.defaultColors).toEqual(theme.defaultColors);
    },
  );

  it("writes a default colour of its own as that colour", () => {
    const text = windowsTerminalScheme("Paper", VGA.palette, {
      fg: directFromHex("#aaaaaa")!,
      bg: directFromHex("#282a36")!,
    });
    expect(JSON.parse(text)).toMatchObject({ foreground: "#aaaaaa", background: "#282a36" });
  });
});

describe("themeFileName", () => {
  it.each([
    ["Tokyo Night", "tokyo-night.json"],
    ["VGA", "vga.json"],
    ["Windows 3.1", "windows-3-1.json"],
    ["Café Noir!", "cafe-noir.json"],
    ["★★★", "theme.json"],
  ])("names %s %s", (name, file) => {
    expect(themeFileName(name)).toBe(file);
  });
});
