/**
 * What travels between the `plates` command and a document.
 *
 * One request, one reply, both JSON. The command sends a request to the
 * app's socket; the main process answers the few that are about windows
 * itself and hands the rest to the page of the window they are for,
 * which answers them here. The same requests are answered without the
 * app, over a file, by the command on its own.
 */

import type { Rect } from "@/core/border";

/** Which layer a read is of: an id, a name, "active", or "composite" for all of them flattened. */
export type LayerRef = string;

export type AgentRequest =
  /** Nothing but which document this is, which every reply says. */
  | { cmd: "info" }
  /** Everything about the editor but the cells. */
  | { cmd: "state" }
  /** The canvas as text. */
  | { cmd: "view"; layer?: LayerRef; rect?: Rect; colors?: boolean; rulers?: boolean }
  /** A rectangle's cells, exactly. */
  | { cmd: "cells"; layer?: LayerRef; rect?: Rect }
  /** The cells that hold something. */
  | {
      cmd: "find";
      layer?: LayerRef;
      rect?: Rect;
      char?: string | string[];
      fg?: number;
      bg?: number;
      attrs?: number;
      empty?: boolean;
    }
  /** What differs from the canvas as it was at a revision read earlier. */
  | { cmd: "changed"; since: number }
  /** Run a script against the editor. */
  | {
      cmd: "run";
      code: string;
      /** What the step is called in the Edit menu. */
      label?: string;
      /** Run against a copy and say what would change. */
      dryRun?: boolean;
      /** Refuse unless the document is still at this revision. */
      ifRevision?: number;
      /** Let the script do what cannot be undone. */
      allowDestructive?: boolean;
      /** Handed to the script as `args`. */
      args?: unknown;
    }
  | { cmd: "undo"; steps?: number; to?: string }
  | { cmd: "redo"; steps?: number }
  /** Mark where the history stands, for `undo` to come back to. */
  | { cmd: "checkpoint"; name?: string }
  /** Fold every step since a checkpoint into one, under one name. */
  | { cmd: "group"; since: string; label?: string }
  /** The preferences as they were before a script last changed them. */
  | { cmd: "prefs"; action: "status" | "restore" }
  /** How wide each character is, whether it can be drawn, and where its ink sits. */
  | { cmd: "glyphs"; chars: string; bitmap?: boolean }
  /**
   * Characters by name, or a whole Unicode block or picker category,
   * narrowed by name when a query comes with it. With `sheet`, drawn as
   * a picture in the document's font too.
   */
  | {
      cmd: "chars";
      query?: string;
      block?: string;
      category?: string;
      limit?: number;
      skip?: number;
      sheet?: boolean;
    }
  /** The canvas as a picture. */
  | { cmd: "png"; scale?: number; editor?: boolean }
  /** The reference image and where it sits. */
  | { cmd: "reference" }
  /** Outline part of the canvas, and scroll to it. */
  | { cmd: "show"; rect: Rect; reveal?: boolean }
  /** The document as an export would write it. */
  | { cmd: "export"; format: "txt" | "ans" | "ans24" | "plate" }
  /** Save the document, to its own file or another. */
  | { cmd: "save"; path?: string };

/** Which document a reply is about, on every reply, so it cannot be the wrong one unnoticed. */
export interface DocumentInfo {
  fileName: string;
  filePath: string | null;
  dirty: boolean;
  revision: number;
}

/**
 * Why a request was turned down, for the command to act on: `busy` is
 * tried again, `stale` means look again, `destructive` means ask first.
 */
export type ErrorCode = "busy" | "stale" | "destructive" | "unsupported" | "script" | "bad-request";

export type AgentReply =
  | { ok: true; document: DocumentInfo; result: unknown }
  | { ok: false; document?: DocumentInfo; error: string; code: ErrorCode };

/** A request turned down for a reason the command can act on. */
export class AgentError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
