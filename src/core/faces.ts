/**
 * Which of bold and italic a font family has faces of its own for.
 *
 * A family is installed as faces, each with a style name: Regular, Bold,
 * Italic, Bold Oblique. Asked for a bold or an italic the family does not
 * have, the browser thickens or slants the regular face instead, which is
 * drawn all the same but is not the font's own drawing.
 */

export interface Faces {
  bold: boolean;
  italic: boolean;
  boldItalic: boolean;
}

/** A weight the browser takes for bold as it stands, without thickening it. */
const BOLD = /bold|black|heavy/i;
const ITALIC = /italic|oblique/i;

/** The faces among a family's style names. */
export function facesOf(styles: readonly string[]): Faces {
  const faces = { bold: false, italic: false, boldItalic: false };
  for (const style of styles) {
    const bold = BOLD.test(style);
    const italic = ITALIC.test(style);
    if (bold && italic) faces.boldItalic = true;
    else if (bold) faces.bold = true;
    else if (italic) faces.italic = true;
  }
  return faces;
}

/** The faces by name, the regular one first, as the Font Browser lists them. */
export function faceNames(faces: Faces): string[] {
  const names = ["Regular"];
  if (faces.bold) names.push("Bold");
  if (faces.italic) names.push("Italic");
  if (faces.boldItalic) names.push("Bold Italic");
  return names;
}
