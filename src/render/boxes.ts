/**
 * The box-drawing characters, U+2500 to U+257F, as rules on the grid of
 * dots rather than as the font's glyphs.
 *
 * Every terminal in common use draws these itself (Ghostty, iTerm2,
 * kitty, WezTerm, Alacritty, Windows Terminal, foot, Konsole, VTE), for
 * the reason the app draws its blocks: a font's rules seldom reach the
 * cell's edges exactly, so a table drawn in them comes apart at the
 * joins.
 *
 * A rule is one dot thick, a heavy rule two, and a double rule two of
 * one with a dot between. Across the cell they sit in three slots round
 * the middle, the light rule in the centre one, so a light rule runs
 * through the gap of a double and along one side of a heavy:
 *
 *     slot   a b c
 *     light    #
 *     heavy    # #
 *     double #   #
 *
 * Each character is four arms from the middle (up, right, down, left),
 * each none, light, heavy or double, and where an arm stops short of the
 * middle depends on what it meets there; see `reach`.
 */

import { type CellDots, type CellShape, clipToBox, type Point } from "@/render/cellShapes";

type Weight = "-" | "l" | "h" | "d";

/**
 * The arms of U+2500 onwards, up, right, down and left, read off the
 * characters' names. Empty for the dashes, the arcs and the diagonals,
 * which are drawn their own way.
 */
// biome-ignore format: a row of the code chart per line
const ARMS = [
  "-l-l", "-h-h", "l-l-", "h-h-", "", "", "", "", "", "", "", "", "-ll-", "-hl-", "-lh-", "-hh-", // ─━│┃┄┅┆┇┈┉┊┋┌┍┎┏
  "--ll", "--lh", "--hl", "--hh", "ll--", "lh--", "hl--", "hh--", "l--l", "l--h", "h--l", "h--h", "lll-", "lhl-", "hll-", "llh-", // ┐┑┒┓└┕┖┗┘┙┚┛├┝┞┟
  "hlh-", "hhl-", "lhh-", "hhh-", "l-ll", "l-lh", "h-ll", "l-hl", "h-hl", "h-lh", "l-hh", "h-hh", "-lll", "-llh", "-hll", "-hlh", // ┠┡┢┣┤┥┦┧┨┩┪┫┬┭┮┯
  "-lhl", "-lhh", "-hhl", "-hhh", "ll-l", "ll-h", "lh-l", "lh-h", "hl-l", "hl-h", "hh-l", "hh-h", "llll", "lllh", "lhll", "lhlh", // ┰┱┲┳┴┵┶┷┸┹┺┻┼┽┾┿
  "hlll", "llhl", "hlhl", "hllh", "hhll", "llhh", "lhhl", "hhlh", "lhhh", "hlhh", "hhhl", "hhhh", "", "", "", "", // ╀╁╂╃╄╅╆╇╈╉╊╋╌╍╎╏
  "-d-d", "d-d-", "-dl-", "-ld-", "-dd-", "--ld", "--dl", "--dd", "ld--", "dl--", "dd--", "l--d", "d--l", "d--d", "ldl-", "dld-", // ═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟
  "ddd-", "l-ld", "d-dl", "d-dd", "-dld", "-ldl", "-ddd", "ld-d", "dl-l", "dd-d", "ldld", "dldl", "dddd", "", "", "", // ╠╡╢╣╤╥╦╧╨╩╪╫╬╭╮╯
  "", "", "", "", "---l", "l---", "-l--", "--l-", "---h", "h---", "-h--", "--h-", "-h-l", "l-h-", "-l-h", "h-l-", // ╰╱╲╳╴╵╶╷╸╹╺╻╼╽╾╿
] as const;

const FIRST = 0x2500;
const LAST = 0x257f;

/** The dashed rules: how many dashes, which way, and whether heavy. */
const DASHES = new Map<number, { count: number; vertical: boolean; heavy: boolean }>([
  [0x2504, { count: 3, vertical: false, heavy: false }], // ┄
  [0x2505, { count: 3, vertical: false, heavy: true }], // ┅
  [0x2506, { count: 3, vertical: true, heavy: false }], // ┆
  [0x2507, { count: 3, vertical: true, heavy: true }], // ┇
  [0x2508, { count: 4, vertical: false, heavy: false }], // ┈
  [0x2509, { count: 4, vertical: false, heavy: true }], // ┉
  [0x250a, { count: 4, vertical: true, heavy: false }], // ┊
  [0x250b, { count: 4, vertical: true, heavy: true }], // ┋
  [0x254c, { count: 2, vertical: false, heavy: false }], // ╌
  [0x254d, { count: 2, vertical: false, heavy: true }], // ╍
  [0x254e, { count: 2, vertical: true, heavy: false }], // ╎
  [0x254f, { count: 2, vertical: true, heavy: true }], // ╏
]);

/** The rounded corners, as the way each one's two arms go: right or left, down or up. */
const ARCS = new Map<number, [1 | -1, 1 | -1]>([
  [0x256d, [1, 1]], // ╭
  [0x256e, [-1, 1]], // ╮
  [0x256f, [-1, -1]], // ╯
  [0x2570, [1, -1]], // ╰
]);

/** Whether the app draws this character as a box-drawing rule. */
export function isBoxDrawing(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return char.length === 1 && code >= FIRST && code <= LAST;
}

/**
 * The three slots across a cell that many dots wide, as where each starts.
 * Given the cell's unrounded size, so the slots are the same in every cell.
 */
function slots(size: number): { a: number; b: number; c: number } {
  const a = Math.max(0, Math.floor((size - 3) / 2));
  return { a, b: a + 1, c: a + 2 };
}

/**
 * How far into the middle an arm reaches.
 *
 * - `outer`: across all three slots, to the far side of whatever crosses
 *   it. An arm that carries straight on into the one opposite, or that
 *   turns a corner into a double rule, which it has to reach both lines of.
 * - `inner`: only to the near line of a double rule that runs straight
 *   across its path, as `╟` meets its vertical.
 * - `band`: into the single rule it meets, as far as that rule is wide.
 */
type Reach = "outer" | "inner" | "band";

/** For a single arm, given the arm opposite it and the two across its path. */
function singleReach(opposite: Weight, one: Weight, other: Weight): Reach {
  if (opposite !== "-") return "outer";
  if (one === "d" && other === "d") return "inner";
  if (one === "d" || other === "d") return "outer";
  return "band";
}

/**
 * For one of a double arm's two lines, given the arm opposite, the arm
 * across its path on this line's side and the one on the other side.
 * Every line of a double corner turns into the matching line of the
 * other arm, so `╔` is two nested corners, and a line that meets a
 * double crossing it stops at it, so `╬` is four.
 */
function doubleReach(opposite: Weight, same: Weight, other: Weight): Reach {
  if (same === "d") return "inner";
  if (same !== "-") return "band";
  if (opposite !== "-") return "outer";
  if (other === "d") return "outer";
  return "band";
}

/**
 * One arm's rectangles, in its own terms: `along` runs from the middle
 * out to the edge (`toFar` for right and down), `across` is the other
 * axis. Returned as [alongFrom, alongTo, acrossFrom, acrossTo].
 */
function armSpans(
  weight: Weight,
  opposite: Weight,
  low: Weight,
  high: Weight,
  toFar: boolean,
  alongSize: number,
  alongSlots: number,
  acrossSlots: number,
): [number, number, number, number][] {
  const along = slots(alongSlots);
  const across = slots(acrossSlots);
  // The single rule this arm meets, if any: a heavy one is the wider.
  const bandEnd = low === "h" || high === "h" ? along.c + 1 : along.b + 1;
  const extent = (reach: Reach): [number, number] => {
    if (toFar) {
      const from = reach === "outer" ? along.a : reach === "inner" ? along.c : along.b;
      return [from, alongSize];
    }
    const to = reach === "outer" ? along.c + 1 : reach === "inner" ? along.a + 1 : bandEnd;
    return [0, to];
  };
  if (weight === "d") {
    return [
      [...extent(doubleReach(opposite, low, high)), across.a, across.a + 1],
      [...extent(doubleReach(opposite, high, low)), across.c, across.c + 1],
    ];
  }
  const [from, to] = extent(singleReach(opposite, low, high));
  const thick = weight === "h" ? 2 : 1;
  return [[from, to, across.b, across.b + thick]];
}

function rect(x: number, y: number, w: number, h: number): CellShape {
  return { rect: [x, y, w, h] };
}

/** The four arms of a rule, as rectangles. */
function armShapes(arms: string, cell: CellDots): CellShape[] {
  const [u, r, d, l] = [...arms] as [Weight, Weight, Weight, Weight];
  const { across: w, down: h, width, height } = cell;
  const out: CellShape[] = [];
  // Left and right run along x; their `low` side is up.
  for (const [weight, opposite, toFar] of [
    [l, r, false],
    [r, l, true],
  ] as const) {
    if (weight === "-") continue;
    for (const [x0, x1, y0, y1] of armSpans(weight, opposite, u, d, toFar, w, width, height)) {
      out.push(rect(x0, y0, x1 - x0, y1 - y0));
    }
  }
  // Up and down run along y; their `low` side is left.
  for (const [weight, opposite, toFar] of [
    [u, d, false],
    [d, u, true],
  ] as const) {
    if (weight === "-") continue;
    for (const [y0, y1, x0, x1] of armSpans(weight, opposite, l, r, toFar, h, height, width)) {
      out.push(rect(x0, y0, x1 - x0, y1 - y0));
    }
  }
  return out;
}

/**
 * A dashed rule: the cell cut into as many lengths as there are dashes,
 * each with half a gap at either end, so the gaps stay even where one
 * cell meets the next.
 */
function dashShapes(count: number, vertical: boolean, heavy: boolean, cell: CellDots): CellShape[] {
  const length = vertical ? cell.down : cell.across;
  const at = slots(vertical ? cell.width : cell.height).b;
  const thick = heavy ? 2 : 1;
  const gap = Math.max(1, Math.round(length / count / 3));
  const out: CellShape[] = [];
  for (let i = 0; i < count; i++) {
    const from = Math.round((i * length) / count) + Math.floor(gap / 2);
    const to = Math.round(((i + 1) * length) / count) - Math.ceil(gap / 2);
    if (to <= from) continue;
    out.push(vertical ? rect(at, from, thick, to - from) : rect(from, at, to - from, thick));
  }
  return out;
}

/** Points along a quarter of a circle, for the rounded corners. */
const ARC_STEPS = 12;

/**
 * A rounded corner: the light rule's two arms with a quarter circle
 * between, as one outline. Every corner has the same radius, the most
 * that fits the narrowest side, so the four look alike though the light
 * slot is not quite in the middle of a cell an even number of dots wide.
 */
function arcShape(sideways: 1 | -1, vertically: 1 | -1, cell: CellDots): CellShape {
  const { across: w, down: h } = cell;
  const cx = slots(cell.width).b + 0.5;
  const cy = slots(cell.height).b + 0.5;
  const radius = Math.max(0.5, Math.min(cx, cell.width - cx, cy, cell.height - cy));
  // The middle of the circle, out along both arms.
  const ox = cx + sideways * radius;
  const oy = cy + vertically * radius;
  const quarter = (r: number, reversed: boolean): Point[] => {
    const points: Point[] = [];
    for (let i = 0; i <= ARC_STEPS; i++) {
      const angle = ((reversed ? ARC_STEPS - i : i) / ARC_STEPS) * (Math.PI / 2);
      points.push([ox - sideways * r * Math.sin(angle), oy - vertically * r * Math.cos(angle)]);
    }
    return points;
  };
  const edgeX = sideways > 0 ? w : 0;
  const edgeY = vertically > 0 ? h : 0;
  return {
    rings: [
      [
        [edgeX, cy - vertically * 0.5],
        ...quarter(radius + 0.5, false),
        [cx - sideways * 0.5, edgeY],
        [cx + sideways * 0.5, edgeY],
        ...quarter(radius - 0.5, true),
        [edgeX, cy + vertically * 0.5],
      ],
    ],
  };
}

/**
 * A light rule from one corner of the cell to the other, cut off square
 * at the cell's edges so that it runs on into the next cell's.
 */
function diagonalShape(from: Point, to: Point, cell: CellDots): CellShape {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  // Half a dot either side of the line, and run on past both corners.
  const nx = -uy * 0.5;
  const ny = ux * 0.5;
  const a: Point = [from[0] - ux, from[1] - uy];
  const b: Point = [to[0] + ux, to[1] + uy];
  const band: Point[] = [
    [a[0] + nx, a[1] + ny],
    [b[0] + nx, b[1] + ny],
    [b[0] - nx, b[1] - ny],
    [a[0] - nx, a[1] - ny],
  ];
  return { rings: [clipToBox(band, cell.across, cell.down)] };
}

/** The shapes a box-drawing character is drawn as, or null for any other. */
export function boxShapes(char: string, cell: CellDots): CellShape[] | null {
  if (!isBoxDrawing(char)) return null;
  const code = char.codePointAt(0)!;
  const arms = ARMS[code - FIRST]!;
  if (arms !== "") return armShapes(arms, cell);
  const dash = DASHES.get(code);
  if (dash) return dashShapes(dash.count, dash.vertical, dash.heavy, cell);
  const arc = ARCS.get(code);
  if (arc) return [arcShape(arc[0], arc[1], cell)];
  const { across: w, down: h } = cell;
  const rising = diagonalShape([0, h], [w, 0], cell);
  const falling = diagonalShape([0, 0], [w, h], cell);
  if (code === 0x2571) return [rising]; // ╱
  if (code === 0x2572) return [falling]; // ╲
  return [rising, falling]; // ╳
}
