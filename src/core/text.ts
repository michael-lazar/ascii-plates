/**
 * Column-aware text layout for plate titles and captions.
 *
 * Wrapping measures columns, not code units, so a line of emoji or CJK wraps
 * where it actually overflows on the grid.
 */

import { graphemeWidth, stringWidth, toGraphemes } from "@/core/unicode";

export type Align = "left" | "center" | "right";

/** Break a single word that is itself wider than the line. */
function breakWord(word: string, width: number): string[] {
  const lines: string[] = [];
  let current = "";
  let currentWidth = 0;
  for (const g of toGraphemes(word)) {
    const w = graphemeWidth(g);
    if (currentWidth + w > width && current !== "") {
      lines.push(current);
      current = "";
      currentWidth = 0;
    }
    current += g;
    currentWidth += w;
  }
  if (current !== "") lines.push(current);
  return lines;
}

/**
 * Wrap text to a column width, preserving explicit newlines as hard breaks.
 * A width below 1 yields the input's lines unwrapped.
 */
export function wrapText(text: string, width: number): string[] {
  if (text === "") return [];
  const paragraphs = text.split("\n");
  if (width < 1) return paragraphs;

  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/ +/).filter((w) => w !== "");
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";
    let currentWidth = 0;
    for (const word of words) {
      const wordWidth = stringWidth(word);
      if (wordWidth > width) {
        if (current !== "") {
          lines.push(current);
          current = "";
          currentWidth = 0;
        }
        const pieces = breakWord(word, width);
        lines.push(...pieces.slice(0, -1));
        current = pieces[pieces.length - 1] ?? "";
        currentWidth = stringWidth(current);
        continue;
      }
      const separator = current === "" ? 0 : 1;
      if (currentWidth + separator + wordWidth > width) {
        lines.push(current);
        current = word;
        currentWidth = wordWidth;
      } else {
        current += current === "" ? word : ` ${word}`;
        currentWidth += separator + wordWidth;
      }
    }
    lines.push(current);
  }
  return lines;
}

/**
 * Leading column offset that places a line of the given width inside a field.
 * Centering rounds left, which matches how text sits in a fixed grid.
 */
export function alignOffset(lineWidth: number, fieldWidth: number, align: Align): number {
  if (align === "left") return 0;
  if (align === "right") return Math.max(0, fieldWidth - lineWidth);
  return Math.max(0, Math.floor((fieldWidth - lineWidth) / 2));
}
