/**
 * The sketches Character Lookup's shape search is measured against: forty
 * marks as someone would draw them on the narrow pad, each with the names
 * of the characters that count as finding it.
 *
 * Points are across the one cell, 0 to 1 (which is half the cell's
 * height), and down it, 0 to 1 -- the same coordinates the pad hands the
 * search. `accept` is matched against the lowercased Unicode name, so a
 * sketch of an up arrow is answered by any of the up arrows, not only the
 * one the font happens to draw closest.
 */

export type Point = [number, number];
export type Stroke = Point[];

export interface Sketch {
  id: string;
  strokes: Stroke[];
  accept: RegExp;
}

const line = (...points: Point[]): Stroke => points;

const circle = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n = 20,
  from = 0,
  to = Math.PI * 2,
): Stroke =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });

/** Back and forth across a box, the way a filled area gets drawn. */
const scribble = (x0: number, y0: number, x1: number, y1: number, rows = 6): Stroke => {
  const points: Stroke = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows;
    points.push(i % 2 ? [x1, y] : [x0, y]);
  }
  return points;
};

export const SKETCHES: Sketch[] = [
  {
    id: "up arrow",
    strokes: [line([0.5, 0.82], [0.5, 0.2]), line([0.22, 0.42], [0.5, 0.18], [0.78, 0.42])],
    accept:
      /upwards (heavy |light |black |white |sans-serif |wide-headed )?arrow|^up(wards)? arrow|heavy upwards arrow/,
  },
  {
    id: "down arrow",
    strokes: [line([0.5, 0.18], [0.5, 0.8]), line([0.22, 0.58], [0.5, 0.82], [0.78, 0.58])],
    accept:
      /downwards (heavy |light |black |white |sans-serif |wide-headed )?arrow|^down(wards)? arrow/,
  },
  {
    id: "right arrow",
    strokes: [line([0.1, 0.5], [0.9, 0.5]), line([0.62, 0.4], [0.9, 0.5], [0.62, 0.6])],
    accept:
      /rightwards (heavy |light |black |white |sans-serif |wide-headed )?arrow$|^right(wards)? arrow$|rightwards arrow$/,
  },
  {
    id: "left arrow",
    strokes: [line([0.9, 0.5], [0.1, 0.5]), line([0.38, 0.4], [0.1, 0.5], [0.38, 0.6])],
    accept:
      /leftwards (heavy |light |black |white |sans-serif |wide-headed )?arrow$|^left(wards)? arrow$/,
  },
  {
    id: "vertical bar",
    strokes: [line([0.5, 0.02], [0.5, 0.98])],
    accept: /light vertical$|vertical line|^divides$|vertical bar/,
  },
  {
    id: "horizontal bar",
    strokes: [line([0.02, 0.5], [0.98, 0.5])],
    accept:
      /light horizontal$|horizontal (line|bar)|^em dash|^minus|^en dash|^hyphen|box drawings light horizontal/,
  },
  {
    id: "corner down-right",
    strokes: [line([1, 0.5], [0.5, 0.5], [0.5, 1])],
    accept: /down and right$|arc down and right/,
  },
  {
    id: "corner up-left",
    strokes: [line([0, 0.5], [0.5, 0.5], [0.5, 0])],
    accept: /up and left$|arc up and left/,
  },
  {
    id: "cross",
    strokes: [line([0.5, 0], [0.5, 1]), line([0, 0.5], [1, 0.5])],
    accept: /vertical and horizontal$/,
  },
  {
    id: "tee right",
    strokes: [line([0.5, 0], [0.5, 1]), line([0.5, 0.5], [1, 0.5])],
    accept: /vertical and right$/,
  },
  {
    id: "arc",
    strokes: [line([1, 0.5], [0.78, 0.51], [0.62, 0.56], [0.53, 0.66], [0.5, 0.8], [0.5, 1])],
    accept: /down and right$/,
  },
  {
    id: "circle",
    strokes: [circle(0.5, 0.5, 0.38, 0.2)],
    accept: /circle|(letter|capital|small) o$|omicron$|ring operator|digit zero$/,
  },
  {
    id: "lower half",
    strokes: [scribble(0.05, 0.55, 0.95, 0.97, 10)],
    accept: /lower (half|five eighths|three quarters|one half) block|lower half/,
  },
  {
    id: "upper half",
    strokes: [scribble(0.05, 0.03, 0.95, 0.47, 10)],
    accept: /upper half block|upper (five eighths|three quarters) block/,
  },
  {
    id: "left half",
    strokes: [scribble(0.05, 0.03, 0.47, 0.97, 18)],
    accept: /left (half|five eighths|three quarters|one half) block/,
  },
  {
    id: "full block",
    strokes: [scribble(0.05, 0.03, 0.95, 0.97, 22)],
    accept: /full block|dark shade|black (vertical )?rectangle|black square/,
  },
  {
    id: "triangle up",
    strokes: [line([0.5, 0.3], [0.88, 0.68], [0.12, 0.68], [0.5, 0.3])],
    accept: /up-pointing triangle|upwards triangle|^triangle|increment/,
  },
  {
    id: "triangle down",
    strokes: [line([0.12, 0.32], [0.88, 0.32], [0.5, 0.7], [0.12, 0.32])],
    accept: /down-pointing triangle|nabla/,
  },
  {
    id: "x",
    strokes: [line([0.15, 0.3], [0.85, 0.72]), line([0.85, 0.3], [0.15, 0.72])],
    accept: /(letter|capital|small) x$|chi$|multiplication|saltire|x mark|ballot x|diagonal cross/,
  },
  {
    id: "check",
    strokes: [line([0.12, 0.5], [0.38, 0.68], [0.9, 0.25])],
    accept: /check mark|^square root/,
  },
  {
    id: "star",
    strokes: [
      line(
        [0.5, 0.28],
        [0.62, 0.48],
        [0.92, 0.48],
        [0.68, 0.6],
        [0.78, 0.76],
        [0.5, 0.65],
        [0.22, 0.76],
        [0.32, 0.6],
        [0.08, 0.48],
        [0.38, 0.48],
        [0.5, 0.28],
      ),
    ],
    accept: /star/,
  },
  {
    id: "heart",
    strokes: [
      line(
        [0.5, 0.72],
        [0.15, 0.48],
        [0.12, 0.38],
        [0.22, 0.3],
        [0.38, 0.31],
        [0.5, 0.42],
        [0.62, 0.31],
        [0.78, 0.3],
        [0.88, 0.38],
        [0.85, 0.48],
        [0.5, 0.72],
      ),
    ],
    accept: /heart/,
  },
  {
    id: "A",
    strokes: [line([0.15, 0.75], [0.5, 0.22], [0.85, 0.75]), line([0.3, 0.55], [0.7, 0.55])],
    accept: /(letter|capital|small) a$|^triangle|increment/,
  },
  {
    id: "T",
    strokes: [line([0.12, 0.25], [0.88, 0.25]), line([0.5, 0.25], [0.5, 0.76])],
    accept: /(letter|capital) t$|down tack/,
  },
  {
    id: "L",
    strokes: [line([0.25, 0.22], [0.25, 0.76], [0.82, 0.76])],
    accept: /(letter|capital) l$|right angle|up and right/,
  },
  {
    id: "plus",
    strokes: [line([0.5, 0.3], [0.5, 0.7]), line([0.15, 0.5], [0.85, 0.5])],
    accept: /plus sign|^plus$|heavy plus|vertical and horizontal$|^cross$/,
  },
  {
    id: "equals",
    strokes: [line([0.15, 0.43], [0.85, 0.43]), line([0.15, 0.57], [0.85, 0.57])],
    accept: /equals|double horizontal$|identical/,
  },
  {
    id: "slash",
    strokes: [line([0.1, 0.9], [0.9, 0.1])],
    accept: /solidus|rising diagonal|diagonal upper right to lower left|division slash/,
  },
  {
    id: "backslash",
    strokes: [line([0.1, 0.1], [0.9, 0.9])],
    accept: /reverse solidus|falling diagonal|diagonal upper left to lower right|set minus/,
  },
  {
    id: "S",
    strokes: [
      line(
        [0.8, 0.3],
        [0.6, 0.22],
        [0.3, 0.24],
        [0.2, 0.36],
        [0.35, 0.47],
        [0.65, 0.53],
        [0.8, 0.64],
        [0.7, 0.76],
        [0.4, 0.78],
        [0.18, 0.7],
      ),
    ],
    accept: /(letter|capital|small) s$|dollar/,
  },
  {
    id: "question",
    strokes: [
      line(
        [0.2, 0.32],
        [0.3, 0.22],
        [0.6, 0.2],
        [0.78, 0.3],
        [0.75, 0.42],
        [0.5, 0.52],
        [0.5, 0.62],
      ),
      line([0.5, 0.74], [0.5, 0.75]),
    ],
    accept: /question mark/,
  },
  {
    id: "hash",
    strokes: [
      line([0.35, 0.25], [0.3, 0.78]),
      line([0.68, 0.25], [0.63, 0.78]),
      line([0.12, 0.42], [0.88, 0.42]),
      line([0.12, 0.6], [0.88, 0.6]),
    ],
    accept: /number sign|^sharp|music sharp/,
  },
  {
    id: "dot",
    strokes: [circle(0.5, 0.5, 0.06, 0.03, 8)],
    accept: /dot|bullet|^black circle|period|full stop/,
  },
  {
    id: "caret",
    strokes: [line([0.15, 0.48], [0.5, 0.25], [0.85, 0.48])],
    accept: /circumflex|caret|up arrowhead|logical and|wedge/,
  },
  {
    id: "V",
    strokes: [line([0.15, 0.25], [0.5, 0.76], [0.85, 0.25])],
    accept: /(letter|capital|small) v$|down arrowhead|logical or|^vee/,
  },
  {
    id: "square",
    strokes: [line([0.15, 0.36], [0.85, 0.36], [0.85, 0.66], [0.15, 0.66], [0.15, 0.36])],
    accept: /white square|ballot box$|^square|white rectangle/,
  },
  {
    id: "diamond",
    strokes: [line([0.5, 0.3], [0.85, 0.5], [0.5, 0.7], [0.15, 0.5], [0.5, 0.3])],
    accept: /diamond|lozenge/,
  },
  {
    id: "tilde",
    strokes: [line([0.1, 0.52], [0.25, 0.45], [0.45, 0.5], [0.6, 0.55], [0.78, 0.5], [0.9, 0.45])],
    accept: /tilde|wave|^similar/,
  },
  {
    id: "low line",
    strokes: [line([0.02, 0.92], [0.98, 0.92])],
    accept:
      /low line|lower one eighth|horizontal scan line-9|scan line-9|underscore|lower one quarter/,
  },
  {
    id: "parenthesis",
    strokes: [line([0.65, 0.15], [0.45, 0.3], [0.38, 0.5], [0.45, 0.7], [0.65, 0.85])],
    accept: /left parenthesis|parenthesis upper hook|left .*parenthesis/,
  },
];
