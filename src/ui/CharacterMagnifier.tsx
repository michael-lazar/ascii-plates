/**
 * The current character drawn large, with its name and code point.
 *
 * What hovering the status bar's character shows, since at the bar's size
 * a glyph can hardly be read. The cell is drawn as the canvas draws it, by
 * the same metrics and the same routines, scaled up until it fills the
 * well, and outlined so where the glyph meets the cell's edges can be
 * seen: whether a rule runs on into the next cell, how far a block
 * reaches. The whole glyph is drawn, past the cell where the font draws
 * it past: ﷽ runs ten columns beyond its one, and the cell is made
 * smaller to leave room for it. Always black on white, because the point
 * is the shape, which the brush's own colours can all but hide.
 *
 * Under the code point, the font that drew it, which on the desktop names
 * the fallback for a character the plate's font lacks. A browser can only
 * name the plate's font, where its character map has the character, and
 * says nothing otherwise. A block or shade the app draws is no font's, and
 * is called a built-in block, after the Block drawing choice that has the
 * app draw it.
 *
 * Under that, where the picker files it. A character the picker does
 * not have is Uncategorized. Over the Characters panel's glyph, which a
 * click shows in its category, a line says so. It names the character
 * rather than saying "click" alone: the card takes no pointer and opens
 * away from the glyph, so "click" by itself reads as an offer the card
 * makes. There is no line for an uncategorized character, since a click
 * has nowhere to take it.
 */

import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { characterNames, characterPlace, codePointLabel } from "@/core/characters";
import { ATTR_BOLD, ATTR_ITALIC, type CellAttrs, cellWidth } from "@/core/grid";
import { isBlockOrShade } from "@/render/blocks";
import { drawingFamily, type FontSpec, measureCell } from "@/render/metrics";
import {
  type Canvas2D,
  cellGeometry,
  fillBlockGlyph,
  fillDecorations,
  glyphOrigin,
  scaledFont,
  snapX,
  snapY,
  styledFont,
} from "@/render/renderer";
import { drawsCell } from "@/ui/CellGlyph";
import { useCharacterCatalog } from "@/ui/useCharacterNames";
import { useDrawingFont, useFontCoverage } from "@/ui/useDrawingFont";

/**
 * The most room the magnified cell takes, in CSS pixels: a wide one is
 * square at the default font. A glyph drawn past its cell shares it.
 */
const MAX_WIDTH = 136;
const MAX_HEIGHT = 112;

/** The card's width, which `.char-magnifier` sets, for keeping it on screen. */
export const MAGNIFIER_WIDTH = 184;

/** What a click on a magnified character does, said on the card. */
export const MAGNIFIER_HELP = "Click the character to jump to its category";

/** What the card says drew a block or shade the app draws itself. */
export const BUILT_IN_BLOCK = "Built-in block";

/**
 * Draw one cell into the canvas, sizing the canvas to the cell and to any
 * of the glyph that is drawn past it, and lay the outline over the cell.
 *
 * The colours are the element's own, `color` on its CSS `background`,
 * so they come from the stylesheet's tokens rather than being written out
 * here.
 */
function drawCell(
  canvas: HTMLCanvasElement,
  outline: HTMLElement,
  char: string,
  attrs: CellAttrs,
  font: FontSpec,
): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context as unknown as Canvas2D;
  const metrics = measureCell(font, ctx);
  const span = cellWidth(char);
  const face = attrs & (ATTR_BOLD | ATTR_ITALIC);

  // The cell and the glyph's ink together, at the zoom that fills the
  // well with the cell alone. A block the app draws fills its cell and
  // no more, whatever the font's own would.
  const fit = Math.min(MAX_WIDTH / (metrics.cellWidth * span), MAX_HEIGHT / metrics.cellHeight);
  const box = {
    left: 0,
    top: 0,
    right: metrics.cellWidth * span * fit,
    bottom: metrics.cellHeight * fit,
  };
  if (!(metrics.drawBlocks && isBlockOrShade(char))) {
    context.font = styledFont(scaledFont(metrics.fontString, fit), face);
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    const ink = context.measureText(char);
    const geom = cellGeometry(metrics, { zoom: fit, offsetX: 0, offsetY: 0 });
    const [x, y] = glyphOrigin(geom, metrics, fit, 0, 0, span);
    const left = x - ink.actualBoundingBoxLeft;
    const top = y - ink.actualBoundingBoxAscent;
    const right = x + ink.actualBoundingBoxRight;
    const bottom = y + ink.actualBoundingBoxDescent;
    // An engine that does not report the ink leaves the cell as it is.
    if ([left, top, right, bottom].every(Number.isFinite)) {
      box.left = Math.min(box.left, left);
      box.top = Math.min(box.top, top);
      box.right = Math.max(box.right, right);
      box.bottom = Math.max(box.bottom, bottom);
    }
  }
  const shrink = Math.min(
    1,
    MAX_WIDTH / (box.right - box.left),
    MAX_HEIGHT / (box.bottom - box.top),
  );
  const zoom = fit * shrink;

  const ratio = window.devicePixelRatio || 1;
  const snap = (value: number) => Math.round(value * ratio) / ratio;
  const width = Math.ceil((box.right - box.left) * shrink * ratio) / ratio;
  const height = Math.ceil((box.bottom - box.top) * shrink * ratio) / ratio;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const geom = cellGeometry(
    metrics,
    { zoom, offsetX: snap(-box.left * shrink), offsetY: snap(-box.top * shrink) },
    ratio,
  );
  const [left, cellW] = snapX(geom, 0, span);
  const [top, cellH] = snapY(geom, 0, 1);
  outline.style.left = `${left}px`;
  outline.style.top = `${top}px`;
  outline.style.width = `${cellW}px`;
  outline.style.height = `${cellH}px`;

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = getComputedStyle(canvas).color;
  // A block is a filled shape, not a letter: no other style changes it.
  if (fillBlockGlyph(ctx, char, 0, 0, geom)) return;

  ctx.font = styledFont(scaledFont(metrics.fontString, zoom), face);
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
  const outlineRef = useRef<HTMLDivElement>(null);
  const catalog = useCharacterCatalog();
  const name = catalog ? characterNames(catalog).get(char) : undefined;
  const place = catalog ? characterPlace(catalog, char) : null;
  const probe = useId();
  const builtIn = drawsCell(char, font.blocks);
  const coverage = useFontCoverage(font.family);
  // Nothing is asked about a block the app draws: no font draws it.
  const drawingFont = useDrawingFont(
    builtIn ? "" : char,
    font.family,
    coverage,
    `[data-magnifier-probe="${probe}"]`,
  );
  const drawnBy = builtIn ? BUILT_IN_BLOCK : drawingFont;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const outline = outlineRef.current;
    if (!canvas || !outline) return;
    drawCell(canvas, outline, char, attrs, font);
    // A face still loading draws in the fallback until it is in.
    let current = true;
    document.fonts?.ready.then(() => {
      if (current) drawCell(canvas, outline, char, attrs, font);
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
        <div className="char-magnifier-drawing">
          <canvas ref={canvasRef} className="char-magnifier-cell" />
          <div ref={outlineRef} className="char-magnifier-outline" />
        </div>
      </div>
      {name ? <div className="char-magnifier-name">{name}</div> : null}
      <div className="char-magnifier-code mono">{codePointLabel(char)}</div>
      {drawnBy ? <div className="char-magnifier-font">{drawnBy}</div> : null}
      {/* Until the catalogue is in, nothing: it is not yet known. */}
      {catalog ? <div className="char-magnifier-place">{place ?? "Uncategorized"}</div> : null}
      {help && place ? (
        <>
          <div className="char-magnifier-rule" />
          <div className="char-magnifier-help hint">{MAGNIFIER_HELP}</div>
        </>
      ) : null}
      {/*
       * The character as text in the plate's font, for Chromium to say
       * which font drew it: the canvas cannot be asked.
       */}
      <span
        className="char-magnifier-probe"
        data-magnifier-probe={probe}
        style={{ fontFamily: drawingFamily(font.family) }}
        aria-hidden="true"
      >
        {char}
      </span>
    </div>
  );
  return beside ? createPortal(card, document.body) : card;
}
