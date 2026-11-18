/**
 * Loads or builds Character Lookup's index off the main thread.
 *
 * Both are slow enough to matter. Drawing nine thousand characters takes
 * seconds, and so does working out the frames the shape search compares,
 * which happens whether the templates were just drawn or read back from
 * the cache. Here it costs the window nothing. The finished glyphs go back
 * in batches, so a lookup opened before the work is done can already
 * search what there is.
 */

import { type GlyphTemplate, type LookupGlyph, prepare } from "@/core/lookup";
import { createTemplater, offscreenSurface } from "@/render/glyphTemplates";
import { loadTemplates, saveTemplates } from "@/ui/lookupCache";

/** What the page asks for: the index for `key`, made of these characters at these widths. */
export interface IndexRequest {
  key: string;
  chars: Array<[string, 1 | 2]>;
}

export type IndexReply =
  | { kind: "batch"; glyphs: LookupGlyph[] }
  | { kind: "finished"; built: boolean }
  /** No canvas to draw on here; the page builds it instead. */
  | { kind: "unavailable" };

const BATCH = 200;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<IndexRequest>) => void) | null;
  postMessage(message: IndexReply, transfer?: Transferable[]): void;
};

function buffersOf(glyph: LookupGlyph): Transferable[] {
  const out: Transferable[] = [glyph.cell.buffer, glyph.shape.buffer];
  if (glyph.hist) out.push(glyph.hist.buffer);
  for (const frame of [glyph.cellFrame, glyph.shapeFrame]) {
    if (!frame) continue;
    out.push(frame.ink.buffer, frame.heading.buffer, frame.dist.buffer);
    for (const way of frame.ways) out.push(way.buffer);
  }
  return out;
}

/** Prepare templates and send them on, a batch at a time. */
function sendAll(templates: Iterable<GlyphTemplate>): void {
  let batch: LookupGlyph[] = [];
  const flush = () => {
    if (batch.length === 0) return;
    scope.postMessage({ kind: "batch", glyphs: batch }, batch.flatMap(buffersOf));
    batch = [];
  };
  for (const template of templates) {
    // Sending a glyph hands its buffers over, and a template being kept to
    // save afterwards must keep its own; so the glyph gets copies.
    batch.push(
      prepare({
        ...template,
        cell: template.cell.slice(),
        shape: template.shape.slice(),
        hist: template.hist?.slice() ?? null,
      }),
    );
    if (batch.length === BATCH) flush();
  }
  flush();
}

scope.onmessage = async (event) => {
  const { key, chars } = event.data;
  const kept = await loadTemplates(key);
  if (kept) {
    sendAll(kept);
    scope.postMessage({ kind: "finished", built: false });
    return;
  }
  const templater = createTemplater(offscreenSurface);
  if (!templater) {
    scope.postMessage({ kind: "unavailable" });
    return;
  }
  const built: GlyphTemplate[] = [];
  function* drawn(): Generator<GlyphTemplate> {
    for (const [char, width] of chars) {
      const template = templater?.(char, width);
      if (!template) continue;
      built.push(template);
      yield template;
    }
  }
  sendAll(drawn());
  await saveTemplates(key, built);
  scope.postMessage({ kind: "finished", built: true });
};
