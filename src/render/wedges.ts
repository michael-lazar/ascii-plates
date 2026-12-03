/**
 * The diagonal blocks of Symbols for Legacy Computing, U+1FB3C to
 * U+1FB6F, and the corner triangles of Geometric Shapes, as polygons.
 *
 * The wedges are the sextants' companions, from teletext: each fills the
 * part of the cell on one side of a line between two points of the
 * sextant grid, which is halves across and thirds down. Their corners
 * are put through the same rounding as the sextants' edges, so a wedge
 * and the sextant beside it meet on the same dot.
 *
 * The triangles fill the cell to its corners, as the terminals that draw
 * them do, so a row of `◢◣` makes a run of peaks with no gaps.
 */

import {
  type CellDots,
  type CellShape,
  clipToLine,
  insetRing,
  type Point,
  type Ring,
} from "@/render/cellShapes";

/** The points of the sextant grid the wedges' names use, as fractions of the cell. */
const P = {
  UL: [0, 0],
  UML: [0, 1 / 3],
  LML: [0, 2 / 3],
  LL: [0, 1],
  UC: [1 / 2, 0],
  LC: [1 / 2, 1],
  UR: [1, 0],
  UMR: [1, 1 / 3],
  LMR: [1, 2 / 3],
  LR: [1, 1],
} as const satisfies Record<string, Point>;

/** The cell, clockwise from the top left. */
const SQUARE: Ring = [P.UL, P.UR, P.LR, P.LL];

type Corner = "UL" | "UR" | "LL" | "LR";

/**
 * U+1FB3C to U+1FB67 in order, each as its name has it: the corner of
 * the cell that is filled, and the two ends of the diagonal that bounds
 * it.
 */
const DIAGONALS: [Corner, keyof typeof P, keyof typeof P][] = [
  ["LL", "LML", "LC"], // 🬼
  ["LL", "LML", "LR"], // 🬽
  ["LL", "UML", "LC"], // 🬾
  ["LL", "UML", "LR"], // 🬿
  ["LL", "UL", "LC"], // 🭀
  ["LR", "UML", "UC"], // 🭁
  ["LR", "UML", "UR"], // 🭂
  ["LR", "LML", "UC"], // 🭃
  ["LR", "LML", "UR"], // 🭄
  ["LR", "LL", "UC"], // 🭅
  ["LR", "LML", "UMR"], // 🭆
  ["LR", "LC", "LMR"], // 🭇
  ["LR", "LL", "LMR"], // 🭈
  ["LR", "LC", "UMR"], // 🭉
  ["LR", "LL", "UMR"], // 🭊
  ["LR", "LC", "UR"], // 🭋
  ["LL", "UC", "UMR"], // 🭌
  ["LL", "UL", "UMR"], // 🭍
  ["LL", "UC", "LMR"], // 🭎
  ["LL", "UL", "LMR"], // 🭏
  ["LL", "UC", "LR"], // 🭐
  ["LL", "UML", "LMR"], // 🭑
  ["UR", "LML", "LC"], // 🭒
  ["UR", "LML", "LR"], // 🭓
  ["UR", "UML", "LC"], // 🭔
  ["UR", "UML", "LR"], // 🭕
  ["UR", "UL", "LC"], // 🭖
  ["UL", "UML", "UC"], // 🭗
  ["UL", "UML", "UR"], // 🭘
  ["UL", "LML", "UC"], // 🭙
  ["UL", "LML", "UR"], // 🭚
  ["UL", "LL", "UC"], // 🭛
  ["UL", "LML", "UMR"], // 🭜
  ["UL", "LC", "LMR"], // 🭝
  ["UL", "LL", "LMR"], // 🭞
  ["UL", "LC", "UMR"], // 🭟
  ["UL", "LL", "UMR"], // 🭠
  ["UL", "LC", "UR"], // 🭡
  ["UR", "UC", "UMR"], // 🭢
  ["UR", "UL", "UMR"], // 🭣
  ["UR", "UC", "LMR"], // 🭤
  ["UR", "UL", "LMR"], // 🭥
  ["UR", "UC", "LR"], // 🭦
  ["UR", "UML", "LMR"], // 🭧
];

const MIDDLE: Point = [1 / 2, 1 / 2];

/** Polygons as fractions of the cell, and whether each is drawn as an outline. */
const SHAPES = new Map<string, { ring: Ring; outline?: true }>();

DIAGONALS.forEach(([corner, from, to], i) => {
  const ring = clipToLine(SQUARE, P[from], P[to], P[corner]);
  SHAPES.set(String.fromCodePoint(0x1fb3c + i), { ring });
});

// U+1FB68 to U+1FB6F: the triangles to the middle of the cell from each
// side, a quarter of it, and what is left of the cell without one.
const SIDES: Record<"left" | "upper" | "right" | "lower", [Point, Point]> = {
  left: [P.LL, P.UL],
  upper: [P.UL, P.UR],
  right: [P.UR, P.LR],
  lower: [P.LR, P.LL],
};
const WITHOUT: (keyof typeof SIDES)[] = ["left", "upper", "right", "lower"];
WITHOUT.forEach((side, i) => {
  // Round the square from the corner after the missing side, dipping to the middle.
  const start = SQUARE.indexOf(SIDES[side][1]);
  const ring = [MIDDLE, ...[0, 1, 2, 3].map((k) => SQUARE[(start + k) % 4]!)];
  SHAPES.set(String.fromCodePoint(0x1fb68 + i), { ring });
});
WITHOUT.forEach((side, i) => {
  SHAPES.set(String.fromCodePoint(0x1fb6c + i), { ring: [...SIDES[side], MIDDLE] });
});

// The corner triangles of Geometric Shapes, solid and in outline.
const TRIANGLES: [string, Ring, true?][] = [
  ["◢", [P.UR, P.LR, P.LL]],
  ["◣", [P.UL, P.LR, P.LL]],
  ["◤", [P.UL, P.UR, P.LL]],
  ["◥", [P.UL, P.UR, P.LR]],
  ["◸", [P.UL, P.UR, P.LL], true],
  ["◹", [P.UL, P.UR, P.LR], true],
  ["◺", [P.UL, P.LR, P.LL], true],
  ["◿", [P.UR, P.LR, P.LL], true],
];
for (const [char, ring, outline] of TRIANGLES) {
  SHAPES.set(char, outline ? { ring, outline } : { ring });
}

/** Whether the app draws this character as a wedge or a triangle. */
export function isWedge(char: string): boolean {
  return SHAPES.has(char);
}

/** The shape a wedge or a triangle is drawn as, or null for any other character. */
export function wedgeShapes(char: string, cell: CellDots): CellShape[] | null {
  const shape = SHAPES.get(char);
  if (!shape) return null;
  const ring = shape.ring.map(([x, y]) => [cell.x(x), cell.y(y)] as Point);
  // An outline is a light rule's width, one dot.
  return [{ rings: shape.outline ? [ring, insetRing(ring, 1)] : [ring] }];
}
