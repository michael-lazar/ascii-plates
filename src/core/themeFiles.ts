/**
 * Terminal theme files, read into a theme and written out of one.
 *
 * A terminal theme is the same thing a plate's palette is: sixteen colours
 * in ANSI order and a foreground and background. So reading one is a
 * matter of finding those eighteen values in whichever terminal's syntax
 * the file is in, and writing one is the same the other way.
 *
 * Read: iTerm2 presets, a Windows Terminal scheme, Alacritty's TOML, and
 * kitty, Ghostty and Xresources, which differ only in punctuation and so
 * share a reader. Written: a Windows Terminal scheme, the plainest of them,
 * which names each colour and the theme itself.
 *
 * Cursor, selection, bold and the like are not read: a plate has nowhere
 * to put them. One scheme per file: a Windows Terminal settings file with a
 * list of them is not a theme, and is refused like anything else that does
 * not read.
 */

import {
  type ColorRef,
  type DefaultColors,
  directFromHex,
  extendedHex,
  isPaletteIndex,
  normalizeHex,
  PALETTE_SIZE,
  type Theme,
  toHex,
} from "@/core/colors";
import { userThemeId } from "@/core/themes";

export type ThemeFormat =
  | "iterm2"
  | "windowsTerminal"
  | "alacritty"
  | "kitty"
  | "ghostty"
  | "xresources";

/** What each format is called where it is shown. */
export const THEME_FORMAT_NAMES: Readonly<Record<ThemeFormat, string>> = {
  iterm2: "iTerm2",
  windowsTerminal: "Windows Terminal",
  alacritty: "Alacritty",
  kitty: "kitty",
  ghostty: "Ghostty",
  xresources: "Xresources",
};

/** A theme as a file has it, before it is a theme of the app's. */
export interface ThemeScheme {
  /** The name the file gives itself, if it gives one. */
  name: string | null;
  /** Sixteen "#rrggbb" colours. */
  palette: string[];
  foreground: string;
  background: string;
}

/**
 * Why a file did not read. A slot is 0-15, or the foreground or
 * background; `key` is the file's own name for it, so the message can be
 * matched to the line.
 */
export type ThemeProblem =
  | { kind: "unreadable" }
  | { kind: "missing"; slot: number; key: string }
  | { kind: "badColor"; slot: number | "foreground" | "background"; value: string };

export type ThemeRead =
  | { ok: true; format: ThemeFormat; scheme: ThemeScheme }
  | { ok: false; format: ThemeFormat | null; problem: ThemeProblem };

const UNREADABLE: ThemeRead = { ok: false, format: null, problem: { kind: "unreadable" } };

/** The eight colour names, in ANSI order, as Alacritty and Windows Terminal spell them. */
const ANSI_NAMES = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

/** Read a theme file of any of the formats, told apart by what is in it. */
export function readThemeFile(text: string): ThemeRead {
  const body = text.replace(/^﻿/, "");
  const start = body.trimStart();
  if (/^<(\?xml|!DOCTYPE plist|plist)/i.test(start)) return readITerm2(body);
  if (/^\[\s*colors\s*\.[^\]]*\]/m.test(body)) return readAlacritty(body);
  if (start.startsWith("{") || start.startsWith("[")) return readWindowsTerminal(body);
  return readKeyValue(body);
}

/**
 * A colour as the formats write it: "#rgb", "#rrggbb", bare "rrggbb",
 * "0xrrggbb", or X11's "rgb:r/g/b" with one to four hex digits a channel.
 * Quotes around it are dropped. Null for anything else, a colour's name
 * among them.
 */
export function readColor(value: string): string | null {
  const bare = value
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim();
  const x11 = /^rgb:([0-9a-f]{1,4})\/([0-9a-f]{1,4})\/([0-9a-f]{1,4})$/i.exec(bare);
  if (x11) {
    return toHex(
      x11
        .slice(1)
        .map((channel) => (Number.parseInt(channel, 16) / (16 ** channel.length - 1)) * 255),
    );
  }
  return normalizeHex(bare.replace(/^0x/i, ""));
}

/**
 * Gather the eighteen values found under the format's own keys into a
 * scheme, or say which is missing or will not read. `keys[slot]` is the
 * file's name for each of the sixteen, for the message.
 *
 * Nothing found at all is not a theme with sixteen missing: it is not a
 * theme, which is a different message. A missing foreground or background
 * is what terminals make of it, slot 7 on slot 0.
 */
function gather(
  format: ThemeFormat,
  name: string | null,
  values: ReadonlyMap<number, string>,
  foreground: string | undefined,
  background: string | undefined,
  keys: readonly string[],
): ThemeRead {
  if (values.size === 0) return UNREADABLE;
  const palette: string[] = [];
  for (let slot = 0; slot < PALETTE_SIZE; slot++) {
    const value = values.get(slot);
    if (value === undefined) {
      return { ok: false, format, problem: { kind: "missing", slot, key: keys[slot]! } };
    }
    const color = readColor(value);
    if (color === null) return { ok: false, format, problem: { kind: "badColor", slot, value } };
    palette.push(color);
  }
  const fg = foreground === undefined ? palette[7]! : readColor(foreground);
  if (fg === null) {
    return {
      ok: false,
      format,
      problem: { kind: "badColor", slot: "foreground", value: foreground! },
    };
  }
  const bg = background === undefined ? palette[0]! : readColor(background);
  if (bg === null) {
    return {
      ok: false,
      format,
      problem: { kind: "badColor", slot: "background", value: background! },
    };
  }
  return { ok: true, format, scheme: { name, palette, foreground: fg, background: bg } };
}

// ------------------------------------------------------------------ iTerm2

/** A property list value, as far as a colour preset needs. */
type PlistValue = string | number | boolean | PlistValue[] | { [key: string]: PlistValue };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X"))
      return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
    if (name.startsWith("#")) return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
    return ENTITIES[name] ?? whole;
  });
}

/**
 * Parse an XML property list. By hand, since the core runs without a
 * DOM, and a colour preset uses only dicts, strings and numbers. Null for
 * anything that is not a well-formed plist of those.
 */
function parsePlist(text: string): PlistValue | null {
  // Tags and the text between them; the prolog, doctype and comments go.
  const source = text.replace(/<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->/gi, "");
  const tokens: { tag: string; close: boolean; empty: boolean; text: string }[] = [];
  const pattern = /<(\/?)([A-Za-z]+)[^>]*?(\/?)>|([^<]+)/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    if (match[4] !== undefined) {
      if (match[4].trim() !== "")
        tokens.push({ tag: "", close: false, empty: false, text: match[4] });
    } else {
      tokens.push({ tag: match[2]!, close: match[1] === "/", empty: match[3] === "/", text: "" });
    }
  }
  let at = 0;
  const textUntil = (tag: string): string | null => {
    let text = "";
    while (at < tokens.length && !(tokens[at]!.close && tokens[at]!.tag === tag)) {
      if (tokens[at]!.tag !== "") return null;
      text += tokens[at]!.text;
      at++;
    }
    if (at >= tokens.length) return null;
    at++;
    return decodeEntities(text);
  };
  const value = (): PlistValue | null => {
    const token = tokens[at++];
    if (!token || token.close || token.tag === "") return null;
    if (token.empty) {
      if (token.tag === "true") return true;
      if (token.tag === "false") return false;
      if (token.tag === "dict") return {};
      if (token.tag === "array") return [];
      return token.tag === "string" ? "" : null;
    }
    switch (token.tag) {
      case "plist": {
        const inner = value();
        if (!(tokens[at]?.close && tokens[at]!.tag === "plist")) return null;
        at++;
        return inner;
      }
      case "dict": {
        const dict: { [key: string]: PlistValue } = {};
        while (at < tokens.length && !(tokens[at]!.close && tokens[at]!.tag === "dict")) {
          const key = tokens[at++];
          if (key?.tag !== "key" || key.close) return null;
          const name = key.empty ? "" : textUntil("key");
          if (name === null) return null;
          const entry = value();
          if (entry === null) return null;
          dict[name.trim()] = entry;
        }
        if (at >= tokens.length) return null;
        at++;
        return dict;
      }
      case "array": {
        const list: PlistValue[] = [];
        while (at < tokens.length && !(tokens[at]!.close && tokens[at]!.tag === "array")) {
          const entry = value();
          if (entry === null) return null;
          list.push(entry);
        }
        if (at >= tokens.length) return null;
        at++;
        return list;
      }
      case "string":
      case "data":
      case "date":
        return textUntil(token.tag);
      case "real":
      case "integer": {
        const text = textUntil(token.tag);
        const number = text === null ? Number.NaN : Number(text.trim());
        return Number.isFinite(number) ? number : null;
      }
      default:
        return null;
    }
  };
  return value();
}

function isDict(value: PlistValue | null | undefined): value is { [key: string]: PlistValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** sRGB's transfer curve, which Display P3 shares, each way. */
function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function fromLinear(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/**
 * Display P3 to sRGB, through linear light. A P3 colour outside sRGB is
 * clipped to its edge, the way a screen that cannot show it would.
 */
export function p3ToSrgb(r: number, g: number, b: number): [number, number, number] {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const sr = 1.2249401 * lr - 0.2249404 * lg;
  const sg = -0.0420569 * lr + 1.0420571 * lg;
  const sb = -0.0196376 * lr - 0.0786361 * lg + 1.0982735 * lb;
  return [sr, sg, sb].map((c) => fromLinear(Math.max(0, Math.min(1, c)))) as [
    number,
    number,
    number,
  ];
}

/**
 * One colour of a preset as "#rrggbb". Components run 0-1. A P3 colour
 * is converted; sRGB, the older calibrated space and no space at all are
 * all taken as sRGB, which is what the colour was meant to look like
 * near enough. Hex text stands in for the colour when it is not a dict.
 */
function iTermColor(entry: PlistValue | undefined): string | null {
  if (typeof entry === "string") return readColor(entry);
  if (!isDict(entry)) return null;
  const channel = (key: string) => {
    const value = entry[`${key} Component`];
    return typeof value === "number" ? Math.max(0, Math.min(1, value)) : null;
  };
  const [r, g, b] = [channel("Red"), channel("Green"), channel("Blue")];
  if (r === null || g === null || b === null) return null;
  const space = entry["Color Space"];
  const rgb = space === "P3" ? p3ToSrgb(r, g, b) : [r, g, b];
  return toHex(rgb.map((c) => c * 255));
}

/**
 * An iTerm2 colour preset. A preset saved with separate colours for light
 * and dark mode has "(Dark)" and "(Light)" keys; the plain key is taken
 * first, then the dark one, since most such presets are dark themes with
 * a light one added.
 */
function readITerm2(text: string): ThemeRead {
  const root = parsePlist(text);
  if (!isDict(root)) return UNREADABLE;
  const pick = (key: string) => root[key] ?? root[`${key} (Dark)`];
  const values = new Map<number, string>();
  const keys: string[] = [];
  for (let slot = 0; slot < PALETTE_SIZE; slot++) {
    const key = `Ansi ${slot} Color`;
    keys.push(key);
    const entry = pick(key);
    if (entry === undefined) continue;
    // A colour that will not read is passed on as its key, which will not
    // read either, so `gather` reports it in its turn.
    values.set(slot, iTermColor(entry) ?? key);
  }
  const fgEntry = pick("Foreground Color");
  const bgEntry = pick("Background Color");
  const fg = fgEntry === undefined ? undefined : (iTermColor(fgEntry) ?? "Foreground Color");
  const bg = bgEntry === undefined ? undefined : (iTermColor(bgEntry) ?? "Background Color");
  return gather("iterm2", null, values, fg, bg, keys);
}

// -------------------------------------------------------- Windows Terminal

/**
 * Drop `//` and block comments and trailing commas, outside strings: what
 * Windows Terminal's settings allow and JSON does not, so a scheme copied
 * out of them still reads. A trailing comma after the closing brace, left
 * from copying one entry out of a list, goes too.
 */
function stripJsonExtras(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 1;
    } else {
      out += c;
    }
  }
  return out.replace(/,(\s*[}\]])/g, "$1").replace(/,\s*$/, "");
}

/** Windows Terminal's names for the sixteen, magenta spelled purple. */
const WINDOWS_TERMINAL_KEYS = [
  ...ANSI_NAMES.map((name) => (name === "magenta" ? "purple" : name)),
  ...ANSI_NAMES.map(
    (name) =>
      `bright${(name === "magenta" ? "purple" : name).replace(/^./, (c) => c.toUpperCase())}`,
  ),
];

function readWindowsTerminal(text: string): ThemeRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonExtras(text));
  } catch {
    return UNREADABLE;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return UNREADABLE;
  const scheme = parsed as Record<string, unknown>;
  const field = (key: string) =>
    typeof scheme[key] === "string" ? (scheme[key] as string) : undefined;
  const values = new Map<number, string>();
  WINDOWS_TERMINAL_KEYS.forEach((key, slot) => {
    const value = field(key);
    if (value !== undefined) values.set(slot, value);
  });
  const name = field("name")?.trim() || null;
  return gather(
    "windowsTerminal",
    name,
    values,
    field("foreground"),
    field("background"),
    WINDOWS_TERMINAL_KEYS,
  );
}

// --------------------------------------------------------------- Alacritty

/**
 * Alacritty's TOML, as far as its colours go: `[colors.primary]`,
 * `[colors.normal]` and `[colors.bright]`, each of `key = "value"` lines.
 */
function readAlacritty(text: string): ThemeRead {
  const tables = new Map<string, Map<string, string>>();
  let table: Map<string, string> | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$|^\s*#.*$/, "").trim();
    if (line === "") continue;
    const header = /^\[\s*([^\]]+?)\s*\]$/.exec(line);
    if (header) {
      const name = header[1]!.replace(/\s*\.\s*/g, ".");
      table = tables.get(name) ?? new Map();
      tables.set(name, table);
      continue;
    }
    const pair = /^([\w-]+)\s*=\s*(.+)$/.exec(line);
    if (pair && table) table.set(pair[1]!, pair[2]!);
  }
  const normal = tables.get("colors.normal");
  const bright = tables.get("colors.bright");
  const primary = tables.get("colors.primary");
  const values = new Map<number, string>();
  const keys: string[] = [];
  ANSI_NAMES.forEach((name, i) => {
    keys[i] = `normal.${name}`;
    keys[i + 8] = `bright.${name}`;
    const n = normal?.get(name);
    const b = bright?.get(name);
    if (n !== undefined) values.set(i, n);
    if (b !== undefined) values.set(i + 8, b);
  });
  return gather(
    "alacritty",
    null,
    values,
    primary?.get("foreground"),
    primary?.get("background"),
    keys,
  );
}

// ------------------------------------------- kitty, Ghostty and Xresources

/**
 * The three line-by-line formats, which say the same thing with different
 * punctuation:
 *
 *   kitty        color3 #aa5500
 *   Ghostty      palette = 3=#aa5500
 *   Xresources   *.color3: #aa5500    (or URxvt*color3, *color3 ...)
 *
 * A `palette` key makes it Ghostty, a colon Xresources, and anything else
 * kitty. Later lines win. Xresources' simple `#define NAME value` macros
 * are substituted; its `!` comments and kitty's `#` ones are skipped.
 * kitty's theme collection names each theme in a `## name:` comment.
 */
function readKeyValue(text: string): ThemeRead {
  const values = new Map<number, string>();
  const defines = new Map<string, string>();
  let foreground: string | undefined;
  let background: string | undefined;
  let name: string | null = null;
  let ghostty = false;
  let colon = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const define = /^#\s*define\s+(\S+)\s+(.+)$/.exec(line);
    if (define) {
      defines.set(define[1]!, define[2]!.trim());
      continue;
    }
    const named = /^##\s*name\s*:\s*(.+)$/i.exec(line);
    if (named) {
      name = named[1]!.trim();
      continue;
    }
    if (line === "" || line.startsWith("!") || line.startsWith("#")) continue;
    const pair = /^([^\s:=]+)\s*([:=]|\s)\s*(.*)$/.exec(line);
    if (!pair) continue;
    // Xresources keys carry a class or a wildcard: everything to the last * or . goes.
    const key = pair[1]!.replace(/^.*[*.]/, "").toLowerCase();
    let value = pair[3]!.trim();
    value = defines.get(value) ?? value;
    if (key === "palette") {
      const entry = /^(\d+)\s*=\s*(.+)$/.exec(value);
      if (!entry) continue;
      ghostty = true;
      const slot = Number(entry[1]);
      if (slot < PALETTE_SIZE) values.set(slot, entry[2]!.trim());
      continue;
    }
    const slot = /^color(\d+)$/.exec(key);
    if (slot) {
      if (pair[2] === ":") colon = true;
      const index = Number(slot[1]);
      if (index < PALETTE_SIZE) values.set(index, value);
    } else if (key === "foreground") {
      foreground = value;
    } else if (key === "background") {
      background = value;
    }
  }
  const format: ThemeFormat = ghostty ? "ghostty" : colon ? "xresources" : "kitty";
  const keys = Array.from({ length: PALETTE_SIZE }, (_, slot) =>
    format === "ghostty" ? `palette ${slot}` : `color${slot}`,
  );
  return gather(format, name, values, foreground, background, keys);
}

// ------------------------------------------------------------ to and from

/**
 * The theme a scheme makes, under the name given. A foreground or
 * background that is exactly one of the sixteen is stored as that slot,
 * as the built-in themes have it; any other is stored as its own colour.
 */
export function schemeToTheme(scheme: ThemeScheme, name: string): Theme {
  const ref = (hex: string): ColorRef => {
    const slot = scheme.palette.indexOf(hex);
    return slot >= 0 ? slot : directFromHex(hex)!;
  };
  return {
    id: userThemeId(name),
    name,
    palette: [...scheme.palette],
    defaultColors: { fg: ref(scheme.foreground), bg: ref(scheme.background) },
  };
}

/**
 * A palette as a Windows Terminal color scheme: the name, the foreground
 * and background, and the sixteen, as a JSON object of its own.
 */
export function windowsTerminalScheme(
  name: string,
  palette: readonly string[],
  defaultColors: DefaultColors,
): string {
  const hex = (color: ColorRef) =>
    isPaletteIndex(color) ? palette[color]! : (extendedHex(color) ?? palette[0]!);
  const scheme: Record<string, string> = {
    name,
    foreground: hex(defaultColors.fg),
    background: hex(defaultColors.bg),
  };
  WINDOWS_TERMINAL_KEYS.forEach((key, slot) => {
    scheme[key] = palette[slot]!;
  });
  return `${JSON.stringify(scheme, null, 2)}\n`;
}

/**
 * The file a theme is exported to: its name in lowercase with hyphens
 * between the words, "Tokyo Night" as tokyo-night.json.
 */
export function themeFileName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "theme"}.json`;
}
