/**
 * PNG export.
 *
 * Renders the flattened plate to an offscreen canvas at a multiple of the
 * on-screen size, with none of the editor chrome, so what lands in the file
 * is only the artwork. A plate whose ground is hidden exports without its
 * paper: the background is transparent wherever nothing painted one.
 */

import type { Plate } from "@/core/plate";
import { compositePlate } from "@/core/plate";
import { getTheme } from "@/core/themes";
import { type FontSpec, measureCell } from "@/render/metrics";
import { type Canvas2D, renderScene } from "@/render/renderer";

/** 2x is retina; 3x and 4x are there for printing. */
export const PNG_SCALES = [1, 2, 3, 4] as const;
export const DEFAULT_PNG_SCALE = 2;

export interface PngOptions {
  scale?: number;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Render a plate to a canvas sized for the requested scale. */
export function renderPlateToCanvas(
  plate: Plate,
  font: FontSpec,
  options: PngOptions = {},
): HTMLCanvasElement {
  const scale = options.scale ?? DEFAULT_PNG_SCALE;
  const theme = getTheme(plate.themeId);
  const grid = compositePlate(plate);

  const probe = createCanvas(1, 1).getContext("2d");
  const metrics = measureCell(font, probe);

  const width = Math.max(1, Math.ceil(grid.width * metrics.cellWidth * scale));
  const height = Math.max(1, Math.ceil(grid.height * metrics.cellHeight * scale));

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a 2D drawing context");

  // With the ground hidden nothing paints the paper, and the cells no
  // layer gave a background to stay clear: the PNG comes out transparent
  // there, which is what hiding the sheet means in a file.
  renderScene(
    ctx as unknown as Canvas2D,
    {
      grid,
      theme,
      ground: plate.ground,
      paper: plate.ground.visible,
      checker: false,
      metrics,
      viewport: { zoom: scale, offsetX: 0, offsetY: 0 },
      selection: null,
      cursor: null,
      guideRect: null,
      showGrid: false,
      showCanvasEdge: false,
      backdrop: null,
    },
    width,
    height,
  );
  return canvas;
}

/** Render a plate to PNG bytes. */
export function plateToPngBlob(
  plate: Plate,
  font: FontSpec,
  options: PngOptions = {},
): Promise<Blob> {
  const canvas = renderPlateToCanvas(plate, font, options);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode PNG"));
    }, "image/png");
  });
}
