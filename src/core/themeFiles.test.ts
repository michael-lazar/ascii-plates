import { describe, expect, it } from "vitest";
import { directFromHex } from "@/core/colors";
import {
  p3ToSrgb,
  readColor,
  readThemeFile,
  schemeToTheme,
  type ThemeRead,
  themeFileName,
  windowsTerminalScheme,
} from "@/core/themeFiles";
import { getTheme, THEMES, userThemeId } from "@/core/themes";

const VGA = getTheme("vga");
const NAMES = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

function scheme(read: ThemeRead) {
  if (!read.ok) throw new Error(`did not read: ${JSON.stringify(read)}`);
  return read.scheme;
}

/** VGA written by hand in each format, as each terminal's own files are laid out. */
const VGA_FILES: Record<string, string> = {
  iterm2: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${VGA.palette
  .map((hex, slot) => iTermEntry(`Ansi ${slot} Color`, hex))
  .concat(iTermEntry("Foreground Color", "#aaaaaa"), iTermEntry("Background Color", "#000000"))
  .join("\n")}
	<key>Cursor Color</key>
	<dict>
		<key>Red Component</key>
		<real>1</real>
		<key>Green Component</key>
		<real>1</real>
		<key>Blue Component</key>
		<real>1</real>
	</dict>
</dict>
</plist>
`,
  windowsTerminal: `{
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
`,
  alacritty: `# VGA
[colors.primary]
background = "#000000"
foreground = "0xaaaaaa"

[colors.cursor]
cursor = "#ffffff"

[colors.normal]
${NAMES.map((name, i) => `${name} = "${VGA.palette[i]}"`).join("\n")}

[ colors.bright ]
${NAMES.map((name, i) => `${name} = '${VGA.palette[i + 8]}' # bright`).join("\n")}
`,
  kitty: `## name: VGA
## author: IBM

foreground  #aaaaaa
background  #000000
cursor      #ffffff
selection_background #555555
${VGA.palette.map((hex, slot) => `color${slot} ${hex}`).join("\n")}
`,
  ghostty: `# VGA
background = 000000
foreground = aaaaaa
cursor-color = ffffff
${VGA.palette.map((hex, slot) => `palette = ${slot}=${hex}`).join("\n")}
`,
  xresources: `! VGA
#define fg #aaaaaa
*.foreground: fg
*background:  rgb:00/00/00
URxvt*cursorColor: #ffffff
${VGA.palette.map((hex, slot) => `*.color${slot}: ${hex}`).join("\n")}
`,
};

function iTermEntry(key: string, hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  return `	<key>${key}</key>
	<dict>
		<key>Alpha Component</key>
		<real>1</real>
		<key>Blue Component</key>
		<real>${b}</real>
		<key>Color Space</key>
		<string>sRGB</string>
		<key>Green Component</key>
		<real>${g}</real>
		<key>Red Component</key>
		<real>${r}</real>
	</dict>`;
}

describe("readThemeFile", () => {
  it.each(Object.entries(VGA_FILES))("reads VGA as %s", (format, text) => {
    const read = readThemeFile(text);
    expect(read.ok && read.format).toBe(format);
    expect(scheme(read)).toMatchObject({
      palette: VGA.palette,
      foreground: "#aaaaaa",
      background: "#000000",
    });
  });

  it("takes the name a file gives itself", () => {
    expect(scheme(readThemeFile(VGA_FILES.windowsTerminal!)).name).toBe("VGA");
    expect(scheme(readThemeFile(VGA_FILES.kitty!)).name).toBe("VGA");
    expect(scheme(readThemeFile(VGA_FILES.ghostty!)).name).toBeNull();
    expect(scheme(readThemeFile(VGA_FILES.iterm2!)).name).toBeNull();
  });

  it("falls back to slot 7 on slot 0 without a foreground and background", () => {
    const text = VGA.palette.map((hex, slot) => `color${slot} ${hex}`).join("\n");
    expect(scheme(readThemeFile(text))).toMatchObject({
      foreground: VGA.palette[7],
      background: VGA.palette[0],
    });
  });

  it("names the first slot missing, by the file's own key", () => {
    const lines = VGA_FILES.xresources!.split("\n").filter((line) => !line.includes("color12:"));
    expect(readThemeFile(lines.join("\n"))).toEqual({
      ok: false,
      format: "xresources",
      problem: { kind: "missing", slot: 12, key: "color12" },
    });
    const json = VGA_FILES.windowsTerminal!.replace(/"brightBlue": "#5555FF",/, "");
    expect(readThemeFile(json)).toMatchObject({
      problem: { kind: "missing", slot: 12, key: "brightBlue" },
    });
    const toml = VGA_FILES.alacritty!.replace(/^blue = '.*$/m, "");
    expect(readThemeFile(toml)).toMatchObject({
      problem: { kind: "missing", slot: 12, key: "bright.blue" },
    });
    const plist = VGA_FILES.iterm2!.replace("<key>Ansi 4 Color</key>", "<key>Ansi 4 Colour</key>");
    expect(readThemeFile(plist)).toMatchObject({
      problem: { kind: "missing", slot: 4, key: "Ansi 4 Color" },
    });
    const ghostty = VGA_FILES.ghostty!.replace(/^palette = 9=.*$/m, "");
    expect(readThemeFile(ghostty)).toMatchObject({
      problem: { kind: "missing", slot: 9, key: "palette 9" },
    });
  });

  it("says which colour will not read", () => {
    const named = VGA_FILES.kitty!.replace("color3 #aa5500", "color3 DarkGoldenrod");
    expect(readThemeFile(named)).toMatchObject({
      problem: { kind: "badColor", slot: 3, value: "DarkGoldenrod" },
    });
    const ink = VGA_FILES.ghostty!.replace("foreground = aaaaaa", "foreground = grey");
    expect(readThemeFile(ink)).toMatchObject({
      problem: { kind: "badColor", slot: "foreground", value: "grey" },
    });
  });

  it.each([
    ["an empty text", ""],
    ["prose", "The quick brown fox.\nJumps over: the dog"],
    ["a document", '{"version":6,"width":80,"height":24}'],
    ["a list of schemes", `[${VGA_FILES.windowsTerminal!.trim().replace(/,$/, "")}]`],
    ["a settings file", `{"schemes": [${VGA_FILES.windowsTerminal!.trim().replace(/,$/, "")}]}`],
    ["broken JSON", '{"name": "VGA", "black": '],
    [
      "Alacritty's old YAML",
      "colors:\n  primary:\n    background: '#000000'\n  normal:\n    black: '#000000'\n",
    ],
    ["a broken plist", "<?xml version='1.0'?><plist><dict><key>Ansi 0 Color</key>"],
  ])("refuses %s as unreadable", (_, text) => {
    expect(readThemeFile(text)).toEqual({
      ok: false,
      format: null,
      problem: { kind: "unreadable" },
    });
  });

  it("takes the plain iTerm2 colours first, then the dark ones", () => {
    const dark = VGA_FILES.iterm2!.replaceAll(" Color</key>", " Color (Dark)</key>");
    const both = dark.replace(
      "<key>Ansi 1 Color (Dark)</key>",
      `${iTermEntry("Ansi 1 Color (Light)", "#123456").trim()}\n<key>Ansi 1 Color (Dark)</key>`,
    );
    expect(scheme(readThemeFile(both)).palette).toEqual(VGA.palette);
    const plain = both.replace(
      "<key>Ansi 1 Color (Light)</key>",
      `${iTermEntry("Ansi 1 Color", "#abcdef").trim()}\n<key>Ansi 1 Color (Light)</key>`,
    );
    expect(scheme(readThemeFile(plain)).palette[1]).toBe("#abcdef");
  });

  it("converts an iTerm2 colour in P3 to sRGB", () => {
    const p3 = VGA_FILES.iterm2!.replace(
      /(<key>Ansi 1 Color<\/key>\s*<dict>[\s\S]*?<string>)sRGB/,
      "$1P3",
    );
    // VGA's red in P3 is redder than sRGB can show, so it clips.
    expect(scheme(readThemeFile(p3)).palette[1]).toBe("#ba0000");
  });
});

describe("readColor", () => {
  it.each([
    ["#AA5500", "#aa5500"],
    ["aa5500", "#aa5500"],
    ["0xAA5500", "#aa5500"],
    ['"#a50"', "#aa5500"],
    ["rgb:aa/55/00", "#aa5500"],
    ["rgb:aaaa/5555/0000", "#aa5500"],
    ["rgb:f/8/0", "#ff8800"],
  ])("reads %s", (value, hex) => {
    expect(readColor(value)).toBe(hex);
  });

  it.each(["red", "#aa55", "rgb:aa/55", ""])("refuses %j", (value) => {
    expect(readColor(value)).toBeNull();
  });
});

describe("p3ToSrgb", () => {
  it("leaves the greys alone", () => {
    expect(p3ToSrgb(0.5, 0.5, 0.5).map((c) => Number(c.toFixed(4)))).toEqual([0.5, 0.5, 0.5]);
  });
});

describe("schemeToTheme", () => {
  it("keeps a foreground and background on a slot as that slot", () => {
    const theme = schemeToTheme(scheme(readThemeFile(VGA_FILES.ghostty!)), "Mine");
    expect(theme).toEqual({
      id: userThemeId("Mine"),
      name: "Mine",
      palette: VGA.palette,
      defaultColors: VGA.defaultColors,
    });
  });

  it("keeps one off the sixteen as its own colour", () => {
    const text = VGA_FILES.ghostty!.replace("background = 000000", "background = 282a36");
    const theme = schemeToTheme(scheme(readThemeFile(text)), "Mine");
    expect(theme.defaultColors).toEqual({ fg: 7, bg: directFromHex("#282a36") });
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
      fg: 7,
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
