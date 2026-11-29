/**
 * The words written after a name to say how it stands: edited, not saved,
 * not installed, system, in use. One form everywhere, as docs/style/copy.md sets
 * out.
 */

export type Mark = "edited" | "not saved" | "not installed" | "system" | "in use";

/** A name as a list or menu shows it: `Ink · edited · in use`. */
export function marked(name: string, marks: readonly Mark[]): string {
  return name + marks.map((mark) => ` · ${mark}`).join("");
}

/** A name as a screen reader says it: `Ink, edited, in use`. */
export function spoken(name: string, marks: readonly Mark[]): string {
  return [name, ...marks].join(", ");
}
