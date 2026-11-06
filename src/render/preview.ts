/**
 * Drag previews.
 *
 * Drawn after the scene, in editor chrome colours, showing what a gesture
 * will do before it commits. Previews never touch the plate.
 */

import { linePoints } from "@/core/selection";
import type { CellMetrics, Viewport } from "@/render/metrics";
import { type Canvas2D, CHROME } from "@/render/renderer";
import type { DragState, Point } from "@/state/types";

function cellBox(
  point: Point,
  metrics: CellMetrics,
  viewport: Viewport,
): { x: number; y: number; w: number; h: number } {
  const w = metrics.cellWidth * viewport.zoom;
  const h = metrics.cellHeight * viewport.zoom;
  return { x: viewport.offsetX + point.x * w, y: viewport.offsetY + point.y * h, w, h };
}

function strokeCellRect(
  ctx: Canvas2D,
  from: Point,
  to: Point,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  const a = cellBox({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) }, metrics, viewport);
  const cols = Math.abs(to.x - from.x) + 1;
  const rows = Math.abs(to.y - from.y) + 1;
  ctx.strokeRect(
    Math.round(a.x) + 0.5,
    Math.round(a.y) + 0.5,
    Math.round(cols * a.w),
    Math.round(rows * a.h),
  );
}

export function drawDragPreview(
  ctx: Canvas2D,
  drag: DragState | null,
  metrics: CellMetrics,
  viewport: Viewport,
): void {
  if (!drag) return;
  ctx.save();
  ctx.lineWidth = 1;

  switch (drag.kind) {
    case "line": {
      // Show the cells the stroke will land on, not just its endpoints.
      ctx.fillStyle = CHROME.selectionFill;
      for (const p of linePoints(drag.from.x, drag.from.y, drag.to.x, drag.to.y)) {
        const box = cellBox(p, metrics, viewport);
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      break;
    }

    case "marquee": {
      ctx.strokeStyle = CHROME.selection;
      ctx.setLineDash([3, 3]);
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      break;
    }

    case "crop": {
      ctx.strokeStyle = CHROME.cursor;
      ctx.setLineDash([4, 2]);
      ctx.lineWidth = 2;
      strokeCellRect(ctx, drag.from, drag.to, metrics, viewport);
      break;
    }

    case "lasso": {
      ctx.strokeStyle = CHROME.selection;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      for (let i = 0; i < drag.points.length; i++) {
        const box = cellBox(drag.points[i]!, metrics, viewport);
        const x = box.x + box.w / 2;
        const y = box.y + box.h / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      // Close back to the start, which is where the fill will close it too.
      const first = drag.points[0];
      if (first && drag.points.length > 1) {
        const box = cellBox(first, metrics, viewport);
        ctx.lineTo(box.x + box.w / 2, box.y + box.h / 2);
      }
      ctx.stroke();
      break;
    }

    default:
      break;
  }

  ctx.setLineDash([]);
  ctx.restore();
}
