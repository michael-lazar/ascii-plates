/**
 * Loads or builds Character Lookup's index, off the main thread.
 *
 * One way through, whichever it is: the index is a list of packed chunks,
 * and each goes to the page as soon as it exists, with how far along the
 * whole is. Kept, they are read back and sent as they are. Not kept, every
 * catalog character is drawn, measured and packed a chunk at a time, and
 * once the last is sent the lot is kept, so the next time is a read.
 */

import { chunkBuffers, type IndexChunk, type LookupGlyph, measure, packChunk } from "@/core/lookup";
import { createTemplater, offscreenSurface } from "@/render/glyphTemplates";
import { loadIndex, saveIndex } from "@/ui/lookupCache";

/** What the page asks for: the index for `key`, of these characters at these widths. */
export interface IndexRequest {
  key: string;
  chars: Array<[string, 1 | 2]>;
}

export type IndexReply =
  /** The next chunk, whether it was just built or read back, and how far along the whole is. */
  | { kind: "chunk"; chunk: IndexChunk; built: boolean; done: number; total: number }
  | { kind: "finished" }
  /** Characters cannot be drawn here, so there is no index to build. */
  | { kind: "unavailable" };

/** Glyphs to a chunk: enough to send progress often, few enough to keep the list short. */
const CHUNK = 200;

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<IndexRequest>) => void) | null;
  postMessage(message: IndexReply, transfer?: Transferable[]): void;
};

/**
 * Send a chunk. One just built is also being kept, and sending hands its
 * buffers over, so it goes as a copy.
 */
function send(chunk: IndexChunk, built: boolean, done: number, total: number): void {
  const sent = built ? structuredClone(chunk) : chunk;
  scope.postMessage({ kind: "chunk", chunk: sent, built, done, total }, chunkBuffers(sent));
}

scope.onmessage = async (event) => {
  const { key, chars } = event.data;
  const kept = await loadIndex(key);
  if (kept) {
    const total = kept.reduce((sum, chunk) => sum + chunk.chars.length, 0);
    let done = 0;
    for (const chunk of kept) {
      done += chunk.chars.length;
      send(chunk, false, done, total);
    }
    scope.postMessage({ kind: "finished" });
    return;
  }

  const templater = createTemplater(offscreenSurface);
  if (!templater) {
    scope.postMessage({ kind: "unavailable" });
    return;
  }
  const chunks: IndexChunk[] = [];
  let glyphs: LookupGlyph[] = [];
  let index = 0;
  for (const [char, width] of chars) {
    index++;
    const template = templater(char, width);
    if (template) glyphs.push(measure(template));
    if (glyphs.length === CHUNK || index === chars.length) {
      const chunk = packChunk(glyphs);
      chunks.push(chunk);
      send(chunk, true, index, chars.length);
      glyphs = [];
    }
  }
  await saveIndex(key, chunks);
  scope.postMessage({ kind: "finished" });
};
