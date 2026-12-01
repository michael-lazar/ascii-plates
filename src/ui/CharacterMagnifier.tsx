/**
 * The current character drawn large, with its name and code point.
 *
 * What hovering the status bar's character shows, since at the bar's size
 * a glyph can hardly be read. The cell is drawn as the canvas draws it, by
 * the same metrics and the same routines, scaled up until it fills the
 * well, and outlined so where the glyph meets the cell's edges can be
 * seen: whether a rule runs on into the next cell, how far a block
 * reaches. Always black on white, because the point is the shape, which
 * the brush's own colours can all but hide.
 */

import { useLayoutEffect, useRef } from "react";
import { codePointLabel } from "@/core/characters";
import { ATTR_BOLD, ATTR_ITALIC, type CellAttrs, cellWidth } from "@/core/grid";
import { type FontSpec, measureCell } from "@/render/metrics";
import {
  type Canvas2D,
  cellGeometry,
  fillBlockGlyph,
  fillDecorations,
  glyphOrigin,
  scaledFont,
  styledFont,
} from "@/render/renderer";
import { useCharacterNames } from "@/ui/useCharacterNames";

/** The most room the magnified cell takes, in CSS pixels: a wide one is square at the default font. */
const MAX_WIDTH = 136;
const MAX_HEIGHT = 112;

/**
 * Draw one cell into the canvas, sizing the canvas to it.
 *
 * The colours are the element's own, `color` on its CSS `background`,
 * so they come from the stylesheet's tokens rather than being written out
 * here.
 */
function drawCell(canvas: HTMLCanvasElement, char: string, attrs: CellAttrs, font: FontSpec): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context as unknown as Canvas2D;
  const metrics = measureCell(font, ctx);
  const span = cellWidth(char);
  const zoom = Math.min(MAX_WIDTH / (metrics.cellWidth * span), MAX_HEIGHT / metrics.cellHeight);
  const width = metrics.cellWidth * span * zoom;
  const height = metrics.cellHeight * zoom;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = getComputedStyle(canvas).color;
  const geom = cellGeometry(metrics, { zoom, offsetX: 0, offsetY: 0 }, ratio);
  // A block is a filled shape, not a letter: no other style changes it.
  if (fillBlockGlyph(ctx, char, 0, 0, geom)) return;

  ctx.font = styledFont(scaledFont(metrics.fontString, zoom), attrs & (ATTR_BOLD | ATTR_ITALIC));
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(char, ...glyphOrigin(geom, metrics, zoom, 0, 0, span));
  fillDecorations(ctx, attrs, 0, 0, span, geom, metrics, zoom);
}

export function CharacterMagnifier({
  char,
  attrs,
  font,
}: {
  char: string;
  attrs: CellAttrs;
  font: FontSpec;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const name = useCharacterNames()?.get(char);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawCell(canvas, char, attrs, font);
    // A face still loading draws in the fallback until it is in.
    let current = true;
    document.fonts?.ready.then(() => {
      if (current) drawCell(canvas, char, attrs, font);
    });
    return () => {
      current = false;
    };
  }, [char, attrs, font]);

  return (
    <div className="char-magnifier" role="tooltip">
      <div className="char-magnifier-well">
        <canvas ref={canvasRef} className="char-magnifier-cell" />
      </div>
      {name ? <div className="char-magnifier-name">{name}</div> : null}
      <div className="char-magnifier-code mono">{codePointLabel(char)}</div>
    </div>
  );
}
