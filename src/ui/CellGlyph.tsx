/**
 * A character the app draws itself (see `drawn.ts`), drawn as the canvas
 * draws it when the document has the app fill the cell
 * (`FontSpec.blocks === "app"`): the rectangles the character names, the
 * shade's dots, or the rule, wedge or braille it is, filling the box it
 * is given instead of the font's approximation of it. For the
 * hotkey bar, the Hotkey Browser and the status bar, so a key shows what
 * it will draw.
 *
 * The box is taken as a cell and filled in the text colour over whatever
 * is behind it. A shade's dots are sized as the canvas sizes them, square
 * and a whole number of device pixels, about eight across the box, with
 * as many rows as fit; stretched to a fixed eight by sixteen, they came
 * out squat and blurred in a box that is not one by two. The rules,
 * wedges and braille are measured on a cell eight dots by sixteen and
 * stretched to the box.
 */

import { useId, useLayoutEffect, useRef, useState } from "react";
import { blockRects, dotSize, shadeTile } from "@/render/blocks";
import { evenCell } from "@/render/cellShapes";
import { cellShapes, isDrawnByApp } from "@/render/drawn";

const ACROSS = 8;
const DOWN = 16;

/** Whether `CellGlyph` would draw this character, given that the document fills the cell. */
export function drawsCell(char: string, blocks: "app" | "font"): boolean {
  return blocks === "app" && isDrawnByApp(char);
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
  const shapes = rects || tile ? null : cellShapes(char, evenCell(ACROSS, DOWN));
  if (!rects && !tile && !shapes) return null;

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
      {shapes?.map((shape, i) =>
        "rect" in shape ? (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: the shapes are in a fixed order
            key={i}
            x={shape.rect[0]}
            y={shape.rect[1]}
            width={shape.rect[2]}
            height={shape.rect[3]}
            fill="currentColor"
          />
        ) : (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: the shapes are in a fixed order
            key={i}
            d={shape.rings
              .map((ring) => `M${ring.map(([x, y]) => `${x},${y}`).join("L")}Z`)
              .join("")}
            fillRule="evenodd"
            shapeRendering="geometricPrecision"
            fill="currentColor"
          />
        ),
      )}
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
