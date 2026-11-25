/**
 * Reading a theme someone brings in: a Windows Terminal color scheme,
 * from a file, the clipboard or a drop. Shared by the Themes window,
 * which adds what it reads straight to the list, and the words for what
 * did not read.
 */

import { readThemeFile, type ThemeProblem } from "@/core/themeFiles";
import { PALETTE_SLOT_NAMES } from "@/core/themes";
import type { EditorStore } from "@/state/store";

/** Larger than any theme file; anything bigger is not one. */
export const MAX_THEME_FILE = 1024 * 1024;

/** The name a theme gets when neither it nor its file says one. */
export const UNNAMED_THEME = "Imported Theme";

/** Where the text being read came from, for what a problem says. */
export type ThemeSource = { kind: "paste" } | { kind: "file"; name: string };

/** What a slot is called in a message: its name, or the foreground or background. */
function slotLabel(slot: number | "foreground" | "background"): string {
  return typeof slot === "number" ? PALETTE_SLOT_NAMES[slot]! : `the ${slot}`;
}

/** What to say about a theme that did not read. */
export function problemMessage(problem: ThemeProblem, source: ThemeSource): string {
  switch (problem.kind) {
    case "missing":
      return `There is no color for ${PALETTE_SLOT_NAMES[problem.slot]} (${problem.key}).`;
    case "badColor":
      return `Could not read “${problem.value}” as the color for ${slotLabel(problem.slot)}.`;
    case "unreadable":
      return source.kind === "file"
        ? `Could not read ${source.name}. Choose a theme file.`
        : "Could not read this as a theme.";
  }
}

/** A file's name without its extension: dracula.json as dracula. */
export function fileStem(name: string): string {
  return name.replace(/\.[^.]*$/, "").trim();
}

/**
 * Read a theme's text and add it to the list under the name it gives
 * itself, else the file's, else Imported Theme, numbered if taken. The
 * new theme's id, or what to say about text that is not a theme. Null
 * text is a file that was not text, or too large to be a theme.
 */
export function importThemeText(
  store: EditorStore,
  text: string | null,
  source: ThemeSource,
): { id: string } | { problem: string } {
  if (text === null || text.includes("\u0000")) {
    return { problem: problemMessage({ kind: "unreadable" }, source) };
  }
  const read = readThemeFile(text);
  if (!read.ok) return { problem: problemMessage(read.problem, source) };
  const stem =
    read.scheme.name || (source.kind === "file" ? fileStem(source.name) : "") || UNNAMED_THEME;
  return { id: store.addTheme(read.scheme, stem) };
}
