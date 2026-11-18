/**
 * Builds Character Lookup's index off the main thread.
 *
 * Drawing nine thousand characters takes seconds, which in the page would
 * be seconds of a stuttering pointer at launch. Here it costs the window
 * nothing. The templates go back in batches, so a lookup opened before the
 * build is done can already search what has been drawn.
 */

import type { GlyphTemplate } from "@/core/lookup";
import { createTemplater, offscreenSurface } from "@/render/glyphTemplates";

/** What the page asks for: the characters to draw, and how wide each is. */
export interface BuildRequest {
  chars: Array<[string, 1 | 2]>;
}

export type BuildReply =
  | { kind: "batch"; templates: GlyphTemplate[]; done: number }
  | { kind: "finished" }
  /** No canvas to draw on here; the page builds it instead. */
  | { kind: "unavailable" };

const BATCH = 400;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<BuildRequest>) => void) | null;
  postMessage(message: BuildReply, transfer?: Transferable[]): void;
};

scope.onmessage = (event) => {
  const templater = createTemplater(offscreenSurface);
  if (!templater) {
    scope.postMessage({ kind: "unavailable" });
    return;
  }
  const { chars } = event.data;
  let batch: GlyphTemplate[] = [];
  const send = (done: number) => {
    const transfer: Transferable[] = [];
    for (const t of batch) {
      transfer.push(t.cell.buffer, t.shape.buffer);
      if (t.hist) transfer.push(t.hist.buffer);
    }
    scope.postMessage({ kind: "batch", templates: batch, done }, transfer);
    batch = [];
  };
  chars.forEach(([char, width], index) => {
    const template = templater(char, width);
    if (template) batch.push(template);
    if (batch.length === BATCH) send(index + 1);
  });
  send(chars.length);
  scope.postMessage({ kind: "finished" });
};
