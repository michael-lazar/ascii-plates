/**
 * Terminal theme files, read into a theme and written out of one.
 *
 * A terminal theme is the same thing a plate's palette is: sixteen colours
 * in ANSI order and a foreground and background. The one format read and
 * written is a Windows Terminal color scheme, the plainest of them: a JSON
 * object that names each colour and the theme itself.
 *
 * Cursor and selection colours are not read: a plate has nowhere to put
 * them. One scheme per file: a settings file with a list of them is not a
 * theme, and is refused like anything else that does not read.
 */

import {
  type ColorRef,
  type DefaultColors,
  directFromHex,
  extendedHex,
  normalizeHex,
  PALETTE_SIZE,
  type Theme,
} from "@/core/colors";
import { withoutBom } from "@/core/formats";
import { userThemeId } from "@/core/themes";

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

export type ThemeRead = { ok: true; scheme: ThemeScheme } | { ok: false; problem: ThemeProblem };

const UNREADABLE: ThemeRead = { ok: false, problem: { kind: "unreadable" } };

/** Windows Terminal's names for the sixteen, in ANSI order, with magenta spelled purple. */
const SCHEME_KEYS = ["black", "red", "green", "yellow", "blue", "purple", "cyan", "white"];
const WINDOWS_TERMINAL_KEYS = [
  ...SCHEME_KEYS,
  ...SCHEME_KEYS.map((name) => `bright${name[0]!.toUpperCase()}${name.slice(1)}`),
];

/**
 * Drop `//` and block comments and trailing commas, outside strings: what
 * Windows Terminal's settings allow and JSON does not, so a scheme copied
 * out of them still reads. A trailing comma after the closing brace, left
 * from copying one entry out of the list, goes too.
 */
function stripJsonExtras(text: string): string {
  let out = "";
  // Where each comma outside a string landed, to be weighed once the
  // comments are gone: one may stand before a comment and then a brace.
  const commas: number[] = [];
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
      if (c === ",") commas.push(out.length);
      out += c;
    }
  }
  // Last first, so the places of those before stay put.
  const space = /\s*/y;
  for (const at of commas.reverse()) {
    space.lastIndex = at + 1;
    space.exec(out);
    const next = out[space.lastIndex];
    if (next === undefined || next === "}" || next === "]") {
      out = out.slice(0, at) + out.slice(at + 1);
    }
  }
  return out;
}

/**
 * "#rrggbb" for a colour as a scheme writes it, or null. Some write an
 * alpha channel as well, "#rrggbbaa"; a plate's colours are opaque, so
 * it is dropped.
 */
function schemeHex(value: string): string | null {
  const alpha = /^\s*#?([0-9a-f]{6})[0-9a-f]{2}\s*$/i.exec(value);
  return normalizeHex(alpha ? alpha[1]! : value);
}

/**
 * Read a Windows Terminal color scheme. Nothing recognisable at all is
 * not a theme with sixteen missing: it is not a theme, which is a
 * different message. A missing foreground or background is what
 * terminals make of it, slot 7 on slot 0.
 */
export function readThemeFile(text: string): ThemeRead {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonExtras(withoutBom(text)));
  } catch {
    return UNREADABLE;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return UNREADABLE;
  const scheme = parsed as Record<string, unknown>;
  const field = (key: string) =>
    typeof scheme[key] === "string" ? (scheme[key] as string) : undefined;
  if (!WINDOWS_TERMINAL_KEYS.some((key) => field(key) !== undefined)) return UNREADABLE;

  const palette: string[] = [];
  for (let slot = 0; slot < PALETTE_SIZE; slot++) {
    const key = WINDOWS_TERMINAL_KEYS[slot]!;
    const value = field(key);
    if (value === undefined) return { ok: false, problem: { kind: "missing", slot, key } };
    const color = schemeHex(value);
    if (color === null) return { ok: false, problem: { kind: "badColor", slot, value } };
    palette.push(color);
  }
  const color = (role: "foreground" | "background", fallback: string): string | ThemeRead => {
    const value = field(role);
    if (value === undefined) return fallback;
    return schemeHex(value) ?? { ok: false, problem: { kind: "badColor", slot: role, value } };
  };
  const foreground = color("foreground", palette[7]!);
  if (typeof foreground !== "string") return foreground;
  const background = color("background", palette[0]!);
  if (typeof background !== "string") return background;
  const name = field("name")?.trim() || null;
  return { ok: true, scheme: { name, palette, foreground, background } };
}

/**
 * The theme a scheme makes, under the name given. The foreground and
 * background are kept as the colours they are, even one that equals one
 * of the sixteen: a terminal does not tie them to a slot, so editing the
 * slot leaves them alone.
 */
export function schemeToTheme(scheme: ThemeScheme, name: string): Theme {
  return {
    id: userThemeId(name),
    name,
    palette: [...scheme.palette],
    defaultColors: {
      fg: directFromHex(scheme.foreground)!,
      bg: directFromHex(scheme.background)!,
    },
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
  const hex = (color: ColorRef) => extendedHex(color) ?? palette[0]!;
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
