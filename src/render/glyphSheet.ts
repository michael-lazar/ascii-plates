/**
 * Characters drawn the way the canvas draws them, for the agent bridge.
 *
 * Two things an agent cannot know from a character's name: what it looks
 * like in this document's font, and where in its cell the ink falls. A
 * sheet answers the first, a picture of a whole block with each
 * character in its cell and labelled with its code point. The second is
 * measured from the same drawing, one character at a time.
 *
 * Both go through `renderScene`, so a box-drawing line the app draws
 * itself, a glyph seated by the font's fallback and a wide character
 * come out as they would on the canvas, dark on white.
 */

import { type Ink, measureInk } from "@/agent/ink";
import { COLOR_DEFAULT, directColor, type Theme } from "@/core/colors";
import { cellWidth, createGrid, setCell } from "@/core/grid";
import { type FontSpec, measureCell } from "@/render/metrics";
import { type Canvas2D, cellGeometry, renderScene, snapX, snapY } from "@/render/renderer";

const INK_THEME: Theme = {
  id: "ink",
  name: "Ink",
  palette: Array.from({ length: 16 }, () => "#000000"),
  defaultColors: { fg: directColor(0, 0, 0), bg: directColor(255, 255, 255) },
};

/** How tall a cell is drawn to be measured, in pixels, so a small mark still has a few. */
const MEASURE_HEIGHT = 96;

/** How tall a cell is drawn on a sheet, in pixels. */
const SHEET_CELL_HEIGHT = 48;

function context(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not create a 2D drawing context");
  return ctx;
}

/**
 * One character in the middle of a clear grid a cell bigger all round,
 * so whatever spills past its cell is drawn too. Hands back the drawing
 * and where the character's cell is in it.
 */
function drawAlone(
  char: string,
  font: FontSpec,
  height: number,
): {
  ctx: CanvasRenderingContext2D;
  cell: { x: number; y: number; width: number; height: number };
} {
  const probe = context(1, 1);
  const metrics = measureCell(font, probe);
  const zoom = Math.max(1, height / metrics.cellHeight);
  const span = cellWidth(char);
  const grid = createGrid(span + 2, 3);
  setCell(grid, 1, 1, { char, fg: COLOR_DEFAULT, bg: COLOR_DEFAULT });
  const viewport = { zoom, offsetX: 0, offsetY: 0 };
  const geom = cellGeometry(metrics, viewport);
  const ctx = context(grid.width * geom.width, grid.height * geom.height);
  renderScene(
    ctx as unknown as Canvas2D,
    {
      grid,
      theme: INK_THEME,
      defaultColors: INK_THEME.defaultColors,
      paper: true,
      checker: false,
      metrics,
      viewport,
      selection: null,
      cursor: null,
      showGrid: false,
      showCanvasEdge: false,
      backdrop: null,
    },
    ctx.canvas.width,
    ctx.canvas.height,
  );
  const [x, width] = snapX(geom, 1, 1 + span);
  const [y, cellHeight] = snapY(geom, 1, 2);
  return { ctx, cell: { x, y, width, height: cellHeight } };
}

/** Where each character's ink sits in its cell, in this font. */
export function inkOf(char: string, font: FontSpec, options: { bitmap?: boolean } = {}): Ink {
  const { ctx, cell } = drawAlone(char, font, MEASURE_HEIGHT);
  const { width, height } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  return measureInk({ width, height, data }, cell, { ...options, span: cellWidth(char) });
}

export interface SheetEntry {
  char: string;
  /** What is written under it: its code point. */
  label: string;
}

/** Characters on a row of a sheet. */
export const SHEET_COLUMNS = 16;

const LABEL_SIZE = 11;
const PADDING = 8;
const HEADING_SIZE = 13;
const CELL_EDGE = "#7fb2e5";

/**
 * A sheet of characters: each drawn in its cell, the cell's edges
 * outlined, its code point under it, sixteen to a row, under a heading
 * that says what the sheet is and in which font.
 */
export function renderCharSheet(
  entries: readonly SheetEntry[],
  font: FontSpec,
  heading: string,
): HTMLCanvasElement {
  const probe = context(1, 1);
  const metrics = measureCell(font, probe);
  const zoom = Math.max(1, SHEET_CELL_HEIGHT / metrics.cellHeight);
  const cellW = metrics.cellWidth * zoom;
  const cellH = metrics.cellHeight * zoom;
  probe.font = `${LABEL_SIZE}px ui-monospace, Menlo, Consolas, monospace`;
  const labelWidth = Math.max(...entries.map((e) => probe.measureText(e.label).width), 0);
  const tileWidth = Math.ceil(Math.max(cellW * 2, labelWidth) + PADDING * 2);
  const tileHeight = Math.ceil(cellH + PADDING * 2 + LABEL_SIZE + 4);
  const columns = Math.min(SHEET_COLUMNS, Math.max(1, entries.length));
  const rows = Math.ceil(entries.length / columns);
  const top = HEADING_SIZE + PADDING * 2;

  const ctx = context(columns * tileWidth, top + rows * tileHeight);
  const { width, height } = ctx.canvas;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.font = `${HEADING_SIZE}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(heading, PADDING, PADDING);

  entries.forEach((entry, i) => {
    const tileX = (i % columns) * tileWidth;
    const tileY = top + Math.floor(i / columns) * tileHeight;
    const drawn = drawAlone(entry.char, font, SHEET_CELL_HEIGHT);
    const { cell } = drawn;
    // The character's cell and a clear margin round it, which is where
    // ink past the cell's edges would show.
    const margin = Math.min(PADDING, cell.x, cell.y);
    const dx = Math.round(tileX + (tileWidth - cell.width) / 2);
    const dy = tileY + PADDING;
    ctx.drawImage(
      drawn.ctx.canvas,
      cell.x - margin,
      cell.y - margin,
      cell.width + margin * 2,
      cell.height + margin * 2,
      dx - margin,
      dy - margin,
      cell.width + margin * 2,
      cell.height + margin * 2,
    );
    ctx.strokeStyle = CELL_EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(dx - 0.5, dy - 0.5, cell.width + 1, cell.height + 1);
    ctx.fillStyle = "#555555";
    ctx.font = `${LABEL_SIZE}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.fillText(entry.label, tileX + tileWidth / 2, dy + cell.height + 4);
  });
  return ctx.canvas;
}
