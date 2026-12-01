/**
 * A block element or a shade drawn as the canvas draws it when the
 * document has the app fill the cell (`FontSpec.blocks === "app"`): the
 * rectangles the character names, or the shade's dots, filling the box
 * it is given instead of the font's approximation of them. For the
 * hotkey bar, the Hotkey Editor and the status bar, so a key shows what
 * it will draw.
 *
 * The box is taken as a cell and filled in the text colour over whatever
 * is behind it. A shade's dots are sized as the canvas sizes them, square
 * and a whole number of device pixels, about eight across the box, with
 * as many rows as fit; stretched to a fixed eight by sixteen, they came
 * out squat and blurred in a box that is not one by two.
 */

import { useId, useLayoutEffect, useRef, useState } from "react";
import { blockRects, dotSize, isBlockOrShade, shadeTile } from "@/render/blocks";

const ACROSS = 8;
const DOWN = 16;

/** Whether `CellGlyph` would draw this character, given that the document fills the cell. */
export function drawsCell(char: string, blocks: "app" | "font"): boolean {
  return blocks === "app" && isBlockOrShade(char);
}

interface CellGlyphProps {
  char: string;
  className?: string;
  style?: React.CSSProperties;
}

export function CellGlyph({ char, className, style }: CellGlyphProps): React.ReactElement | null {
  const id = useId();
  const rects = blockRects(char);
  const tile = shadeTile(char);
  const dot = useDotSize(tile !== null);
  if (!rects && !tile) return null;

  if (tile) {
    // In CSS pixels, with no viewBox, so the dots keep their own size.
    return (
      <svg className={className} style={style} shapeRendering="crispEdges" aria-hidden="true">
        <defs>
          <pattern
            id={id}
            width={tile[0].length * dot.size}
            height={tile.length * dot.size}
            patternUnits="userSpaceOnUse"
          >
            {tile.flatMap((row, y) =>
              row.map((lit, x) =>
                lit ? (
                  <rect
                    // biome-ignore lint/suspicious/noArrayIndexKey: the dots are the grid
                    key={`${x},${y}`}
                    x={x * dot.size}
                    y={y * dot.size}
                    width={dot.size}
                    height={dot.size}
                    fill="currentColor"
                  />
                ) : null,
              ),
            )}
          </pattern>
        </defs>
        <rect ref={dot.ref} width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    );
  }

  return (
    <svg
      className={className}
      style={style}
      viewBox={`0 0 ${ACROSS} ${DOWN}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects
        ? rects.map(([x, y, w, h]) => (
            <rect
              key={`${x},${y},${w},${h}`}
              x={x * ACROSS}
              y={y * DOWN}
              width={w * ACROSS}
              height={h * DOWN}
              fill="currentColor"
            />
          ))
        : null}
    </svg>
  );
}

/**
 * The side of a shade's dot in CSS pixels, from the width of the box the
 * rectangle it is put on fills, as the canvas takes it from a cell's.
 */
function useDotSize(active: boolean): {
  ref: React.RefObject<SVGRectElement | null>;
  size: number;
} {
  const ref = useRef<SVGRectElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const svg = ref.current?.ownerSVGElement;
    if (!active || !svg) return;
    const measure = () => setWidth(svg.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [active]);
  const ratio = window.devicePixelRatio || 1;
  return { ref, size: dotSize(width * ratio) / ratio };
}
