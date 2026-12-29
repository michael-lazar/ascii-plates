/**
 * The agent bridge, in a window.
 *
 * The main process reaches a page by running one line of script in it:
 * a call to the function installed here, with a request, which hands
 * back the reply. That keeps the preload bridge as narrow as it was --
 * the page is asked, and never asks -- and it is why this is installed
 * on the desktop only: a browser tab has no main process to do the
 * asking.
 *
 * What is here is what only a page can do for the agent: draw the
 * canvas to a PNG, read and decode the reference image, ask about
 * fonts, and draw characters to look at or to measure.
 * Everything else is `Agent`, which the `plates` command runs without a
 * page too.
 */

import { Agent, type AgentHost } from "@/agent/agent";
import type { AgentReply, AgentRequest } from "@/agent/protocol";
import { defaultHex } from "@/core/colors";
import { compositePlate, plateTheme } from "@/core/plate";
import { isEmbeddedReference, referenceRect } from "@/core/reference";
import { cellToView, splinePolyline } from "@/core/spline";
import { covers } from "@/render/coverage";
import { inkOf, renderCharSheet } from "@/render/glyphSheet";
import { gridView, measureCell } from "@/render/metrics";
import { plateToPngBlob } from "@/render/png";
import { backdropColor, type Canvas2D, CHROME, renderScene } from "@/render/renderer";
import type { EditorStore } from "@/state/store";
import type { Preferences } from "@/state/types";
import { currentAppearance } from "@/ui/appearanceChange";
import { drawableGlyphs } from "@/ui/drawableGlyphs";
import { fontCoverage } from "@/ui/fonts";
import { resolveSource } from "@/ui/reference";

/** The preferences as they were before a script changed them, kept across a reload. */
const PREFS_BACKUP_KEY = "ascii-plates.agent.prefs-backup.v1";

/** What the main process calls. A request and its reply, both as JSON text. */
export interface PageAgent {
  request(json: string): Promise<string>;
}

declare global {
  interface Window {
    __asciiPlatesAgent?: PageAgent;
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  // In pieces: one call with a whole photograph's bytes as arguments
  // overruns the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the PNG"));
    }, "image/png");
  });
}

/** Decode the reference image, or null when it is not to be had here. */
async function loadReference(src: string): Promise<HTMLImageElement | null> {
  const source = await resolveSource(src);
  if (!source) return null;
  try {
    const image = new Image();
    image.src = source.url;
    await image.decode();
    return image;
  } catch {
    return null;
  } finally {
    if (source.blob) URL.revokeObjectURL(source.url);
  }
}

/**
 * The canvas as the editor shows it, for something that was not there
 * to see: the art with the grid over it, the splines, the selection and
 * the reference image, and every fifth column and row numbered in a
 * margin. The export leaves all of that out on purpose, and "fill the
 * area inside the spline" cannot be checked against a picture with no
 * spline in it.
 */
async function renderEditorView(store: EditorStore, scale: number): Promise<HTMLCanvasElement> {
  const { plate, selection, prefs } = store.getState();
  const probe = document.createElement("canvas").getContext("2d");
  const metrics = measureCell(plate.font, probe);
  const cellWidth = metrics.cellWidth * scale;
  const cellHeight = metrics.cellHeight * scale;

  const labelSize = Math.max(8, Math.round(Math.min(11 * scale, cellHeight * 0.8)));
  const tick = Math.round(4 * scale);
  const rowDigits = String(Math.max(0, plate.height - 1)).length;
  const gutterX = Math.ceil(labelSize * 0.62 * rowDigits + tick + 6 * scale);
  const gutterY = Math.ceil(labelSize + tick + 4 * scale);
  const width = Math.ceil(gutterX + plate.width * cellWidth) + 1;
  const height = Math.ceil(gutterY + plate.height * cellHeight) + 1;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a 2D drawing context");

  const viewport = { zoom: scale, offsetX: gutterX, offsetY: gutterY };
  const image =
    prefs.showReference && plate.reference ? await loadReference(plate.reference.src) : null;
  const theme = plateTheme(plate);
  renderScene(
    ctx as unknown as Canvas2D,
    {
      grid: compositePlate(plate),
      theme,
      defaultColors: plate.defaultColors,
      paper: plate.backgroundVisible,
      checker: true,
      metrics,
      viewport,
      selection,
      cursor: null,
      blinkLit: true,
      showGrid: true,
      showCanvasEdge: true,
      backdrop: backdropColor(
        currentAppearance(),
        prefs.backdrop,
        defaultHex(theme, "bg", plate.defaultColors),
      ),
      reference:
        image && plate.reference
          ? { image, rect: referenceRect(plate.reference), opacity: plate.reference.opacity }
          : null,
    },
    width,
    height,
  );

  // The splines, in the colour the Spline tool draws them, over white so
  // they show on any art.
  const view = gridView(metrics, viewport);
  if (prefs.showSplines) {
    for (const spline of plate.splines) {
      const points = splinePolyline(spline).map((point) => cellToView(point, view));
      if (points.length < 2) continue;
      for (const [color, lineWidth] of [
        [CHROME.splineAlt, 3 * scale],
        [CHROME.spline, 1.5 * scale],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        points.forEach((point, i) => {
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        ctx.stroke();
      }
    }
  }

  // The margins, drawn last so nothing of the scene runs into them.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, gutterY);
  ctx.fillRect(0, 0, gutterX, height);
  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1;
  ctx.font = `${labelSize}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textBaseline = "alphabetic";
  // A number sits at the left edge of its column and the top edge of its
  // row, which is where the cell begins.
  ctx.textAlign = "left";
  for (let x = 0; x < plate.width; x += 5) {
    const at = Math.round(gutterX + x * cellWidth) + 0.5;
    ctx.beginPath();
    ctx.moveTo(at, gutterY - tick);
    ctx.lineTo(at, gutterY);
    ctx.stroke();
    ctx.fillText(String(x), at + 2, gutterY - tick - 2 * scale);
  }
  const everyRow = cellHeight >= labelSize * 1.1 ? 1 : 5;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  for (let y = 0; y < plate.height; y += everyRow) {
    const at = Math.round(gutterY + y * cellHeight) + 0.5;
    ctx.beginPath();
    ctx.moveTo(gutterX - tick, at);
    ctx.lineTo(gutterX, at);
    ctx.stroke();
    ctx.fillText(String(y), gutterX - tick - 2 * scale, at + 1);
  }
  return canvas;
}

function readKeptPrefs(): Preferences | null {
  try {
    const raw = localStorage.getItem(PREFS_BACKUP_KEY);
    return raw ? (JSON.parse(raw) as Preferences) : null;
  } catch {
    return null;
  }
}

const host: AgentHost = {
  async png(store, { scale, editor }) {
    const { plate } = store.getState();
    if (editor) {
      const canvas = await renderEditorView(store, scale);
      return {
        base64: await toBase64(await canvasBlob(canvas)),
        width: canvas.width,
        height: canvas.height,
      };
    }
    const blob = await plateToPngBlob(plate, plate.font, { scale });
    const probe = document.createElement("canvas").getContext("2d");
    const metrics = measureCell(plate.font, probe);
    return {
      base64: await toBase64(blob),
      width: Math.max(1, Math.ceil(plate.width * metrics.cellWidth * scale)),
      height: Math.max(1, Math.ceil(plate.height * metrics.cellHeight * scale)),
    };
  },

  async reference(store) {
    const src = store.getState().plate.reference?.src;
    if (!src) return null;
    if (isEmbeddedReference(src)) {
      const match = /^data:([^;,]+)[^,]*,(.*)$/s.exec(src);
      return match ? { type: match[1]!, base64: match[2]! } : null;
    }
    const kept = await window.asciiPlates?.readReference(src).catch(() => null);
    if (!kept) return null;
    return { type: kept.type, base64: await toBase64(new Blob([kept.bytes])) };
  },

  async referencePixels(store) {
    const src = store.getState().plate.reference?.src;
    if (!src) return null;
    const image = await loadReference(src);
    if (!image) return null;
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { width: canvas.width, height: canvas.height, data };
  },

  async glyphs(chars, font, { bitmap }) {
    const coverage = await fontCoverage(font.family);
    return Object.fromEntries(
      chars.map((char) => [
        char,
        {
          inFont: coverage ? covers(coverage, char) : null,
          drawn: drawableGlyphs.draws(char),
          ink: inkOf(char, font, { bitmap }),
        },
      ]),
    );
  },

  async charSheet(entries, font, heading) {
    const canvas = renderCharSheet(entries, font, heading);
    return {
      base64: await toBase64(await canvasBlob(canvas)),
      width: canvas.width,
      height: canvas.height,
    };
  },

  async write(path, contents) {
    const bridge = window.asciiPlates;
    if (!bridge) throw new Error("Saving to a path needs the desktop app.");
    await bridge.savePlate(contents, path, path);
  },

  keepPrefs(prefs) {
    try {
      if (prefs) localStorage.setItem(PREFS_BACKUP_KEY, JSON.stringify(prefs));
      else localStorage.removeItem(PREFS_BACKUP_KEY);
    } catch {
      // Kept in memory all the same, for as long as the page lasts.
    }
  },

  keptPrefs: readKeptPrefs,
};

/** Make this window answer the agent bridge. */
export function installAgent(store: EditorStore): void {
  const agent = new Agent(store, host);
  window.__asciiPlatesAgent = {
    async request(json) {
      let reply: AgentReply;
      try {
        reply = await agent.handle(JSON.parse(json) as AgentRequest);
      } catch (error) {
        reply = {
          ok: false,
          code: "bad-request",
          error: error instanceof Error ? error.message : String(error),
        };
      }
      return JSON.stringify(reply);
    },
  };
}
