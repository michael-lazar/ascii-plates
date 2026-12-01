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
 *
 * Under the name, where the picker files it. A character the picker does
 * not have is Uncategorized. Over the Characters panel's glyph, which a
 * click shows in its category, a line says so. It names the character
 * rather than saying "click" alone: the card takes no pointer and opens
 * away from the glyph, so "click" by itself reads as an offer the card
 * makes. There is no line for an uncategorized character, since a click
 * has nowhere to take it.
 */

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { characterNames, characterPlace, codePointLabel } from "@/core/characters";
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
import { useCharacterCatalog } from "@/ui/useCharacterNames";

/** The most room the magnified cell takes, in CSS pixels: a wide one is square at the default font. */
const MAX_WIDTH = 136;
const MAX_HEIGHT = 112;

/** The card's width, which `.char-magnifier` sets, for keeping it on screen. */
export const MAGNIFIER_WIDTH = 184;

/** What a click on a magnified character does, said on the card. */
export const MAGNIFIER_HELP = "Click the character to jump to its category";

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
  beside,
  help = false,
}: {
  char: string;
  attrs: CellAttrs;
  font: FontSpec;
  /**
   * Out to the left of a point rather than over its parent, its foot
   * level with the point's: a viewport position, the card's right edge
   * and bottom. Drawn in the body then, since a scrolling parent, as the
   * sidebar is, would clip it.
   */
  beside?: { right: number; bottom: number };
  /** Say that a click on the character shows it in its category. */
  help?: boolean;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const catalog = useCharacterCatalog();
  const name = catalog ? characterNames(catalog).get(char) : undefined;
  const place = catalog ? characterPlace(catalog, char) : null;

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

  const card = (
    <div
      className={beside ? "char-magnifier char-magnifier-beside" : "char-magnifier"}
      role="tooltip"
      style={
        beside
          ? {
              // Kept on screen: a panel floated to the window's left edge
              // has no room beside it, and the card overlaps it instead.
              left: Math.max(beside.right, MAGNIFIER_WIDTH) - MAGNIFIER_WIDTH,
              bottom: window.innerHeight - beside.bottom,
            }
          : undefined
      }
    >
      <div className="char-magnifier-well">
        <canvas ref={canvasRef} className="char-magnifier-cell" />
      </div>
      {name ? <div className="char-magnifier-name">{name}</div> : null}
      <div className="char-magnifier-code mono">{codePointLabel(char)}</div>
      {/* Until the catalogue is in, nothing: it is not yet known. */}
      {catalog ? <div className="char-magnifier-place">{place ?? "Uncategorized"}</div> : null}
      {help && place ? (
        <>
          <div className="char-magnifier-rule" />
          <div className="char-magnifier-help hint">{MAGNIFIER_HELP}</div>
        </>
      ) : null}
    </div>
  );
  return beside ? createPortal(card, document.body) : card;
}
