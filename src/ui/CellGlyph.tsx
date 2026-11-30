/**
 * A block element or a shade drawn as the canvas draws it when the
 * document has the app fill the cell (`FontSpec.blocks === "app"`): the
 * rectangles the character names, or the shade's dots, filling the box
 * it is given instead of the font's approximation of them. For the
 * hotkey bar, the Hotkey Editor and the status bar, so a key shows what
 * it will draw.
 *
 * The box is taken as a cell, eight dots across and sixteen down, and is
 * filled in the text colour over whatever is behind it.
 */

import { useId } from "react";
import { blockRects, isBlockOrShade, shadeTile } from "@/render/blocks";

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
  if (!rects && !tile) return null;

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
      {tile ? (
        <>
          <defs>
            <pattern
              id={id}
              width={tile[0].length}
              height={tile.length}
              patternUnits="userSpaceOnUse"
            >
              {tile.flatMap((row, y) =>
                row.map((lit, x) =>
                  lit ? (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the dots are the grid
                    <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
                  ) : null,
                ),
              )}
            </pattern>
          </defs>
          <rect width={ACROSS} height={DOWN} fill={`url(#${id})`} />
        </>
      ) : null}
    </svg>
  );
}
