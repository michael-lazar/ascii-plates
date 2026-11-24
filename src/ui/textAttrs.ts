/**
 * A cell's attributes, for the places the chrome shows a character as text.
 *
 * The picker and the status bar set characters in the DOM rather than on
 * the canvas, so the attributes have to be said in CSS there. It is said as
 * custom properties on a container and taken up by the glyphs inside,
 * because a text decoration cannot be taken back off a descendant: a
 * block element in an underlined picker would be underlined whatever its
 * own rule said. Taking the properties up is each glyph's own choice, so
 * a block element simply does not.
 */

import { ATTR_BOLD, ATTR_ITALIC, ATTR_STRIKE, ATTR_UNDERLINE, type CellAttrs } from "@/core/grid";
import { ATTRS } from "@/state/types";

export function textAttrVars(style: CellAttrs): React.CSSProperties {
  const lines = [
    style & ATTR_UNDERLINE ? "underline" : "",
    style & ATTR_STRIKE ? "line-through" : "",
  ].filter(Boolean);
  return {
    "--glyph-weight": style & ATTR_BOLD ? "bold" : "normal",
    "--glyph-slant": style & ATTR_ITALIC ? "italic" : "normal",
    "--glyph-line": lines.length > 0 ? lines.join(" ") : "none",
  } as React.CSSProperties;
}

/** The attributes that are on, lower case and run together: "bold and italic". */
export function describeAttrs(style: CellAttrs): string {
  const names = ATTRS.filter((def) => style & def.bit).map((def) => def.name.toLowerCase());
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
