/**
 * A cell's style, for the places the chrome shows a character as text.
 *
 * The picker and the status bar set characters in the DOM rather than on
 * the canvas, so the style has to be said in CSS there. It is said as
 * custom properties on a container and taken up by the glyphs inside,
 * because a text decoration cannot be taken back off a descendant: a
 * block element in an underlined picker would be underlined whatever its
 * own rule said. Taking the properties up is each glyph's own choice, so
 * a block element simply does not.
 */

import {
  type CellStyle,
  STYLE_BOLD,
  STYLE_ITALIC,
  STYLE_STRIKE,
  STYLE_UNDERLINE,
} from "@/core/grid";
import { STYLES } from "@/state/types";

export function textStyleVars(style: CellStyle): React.CSSProperties {
  const lines = [
    style & STYLE_UNDERLINE ? "underline" : "",
    style & STYLE_STRIKE ? "line-through" : "",
  ].filter(Boolean);
  return {
    "--glyph-weight": style & STYLE_BOLD ? "bold" : "normal",
    "--glyph-slant": style & STYLE_ITALIC ? "italic" : "normal",
    "--glyph-line": lines.length > 0 ? lines.join(" ") : "none",
  } as React.CSSProperties;
}

/** The styles that are on, lower case and run together: "bold and italic". */
export function describeStyle(style: CellStyle): string {
  const names = STYLES.filter((def) => style & def.bit).map((def) => def.name.toLowerCase());
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
