/**
 * The last session's file, against a temporary folder: the main process's
 * module, with nothing of Electron's in it.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SESSION, readSession, writeSession } from "../../electron/session";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "ascii-plates-session-"));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("the last session", () => {
  it("reopens by default, with nothing to reopen, before any has been written", () => {
    expect(readSession(folder)).toEqual(DEFAULT_SESSION);
  });

  it("reads back what was written", () => {
    writeSession(folder, { reopen: false, documents: ["/a.plate", "/b.plate"] });

    expect(readSession(folder)).toEqual({ reopen: false, documents: ["/a.plate", "/b.plate"] });
  });

  it("falls back to the default for a file it cannot read", () => {
    writeFileSync(path.join(folder, "session.json"), "{ not json");

    expect(readSession(folder)).toEqual(DEFAULT_SESSION);
  });

  it("keeps only the paths among the documents", () => {
    writeFileSync(
      path.join(folder, "session.json"),
      JSON.stringify({ reopen: "yes", documents: ["/a.plate", 4, null] }),
    );

    expect(readSession(folder)).toEqual({ reopen: true, documents: ["/a.plate"] });
  });

  it("does not throw when the folder cannot be written", () => {
    expect(() => {
      writeSession(path.join(folder, "missing", "deeper"), DEFAULT_SESSION);
    }).not.toThrow();
  });
});
