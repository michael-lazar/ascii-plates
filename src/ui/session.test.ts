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
    const session = {
      reopen: false,
      documents: ["/a.plate", "/b.plate"],
      agent: true,
      appearance: "dark" as const,
    };
    writeSession(folder, session);

    expect(readSession(folder)).toEqual(session);
  });

  it("reads an appearance it does not know as the system's", () => {
    writeFileSync(path.join(folder, "session.json"), JSON.stringify({ appearance: "dim" }));

    expect(readSession(folder).appearance).toBe("system");
  });

  it("falls back to the default for a file it cannot read", () => {
    writeFileSync(path.join(folder, "session.json"), "{ not json");

    expect(readSession(folder)).toEqual(DEFAULT_SESSION);
  });

  it("keeps only the paths among the documents", () => {
    writeFileSync(
      path.join(folder, "session.json"),
      JSON.stringify({ reopen: "yes", documents: ["/a.plate", 4, null], agent: "yes" }),
    );

    // The agent bridge is on only for a plain true: anything else is off.
    expect(readSession(folder)).toEqual({
      reopen: true,
      documents: ["/a.plate"],
      agent: false,
      appearance: "system",
    });
  });

  it("does not throw when the folder cannot be written", () => {
    expect(() => {
      writeSession(path.join(folder, "missing", "deeper"), DEFAULT_SESSION);
    }).not.toThrow();
  });
});
