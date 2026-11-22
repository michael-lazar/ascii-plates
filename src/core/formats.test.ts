import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extensionOf, isImagePath, OPENABLE_EXTENSIONS, opensAsDocument } from "@/core/formats";

describe("extensionOf", () => {
  it("reads the last extension of the file's own name, lowercased", () => {
    expect(extensionOf("/Users/a/art.v2/Harbor.ANS")).toBe("ans");
    expect(extensionOf("C:\\art\\harbor.txt")).toBe("txt");
    expect(extensionOf("archive.tar.gz")).toBe("gz");
  });

  it("finds none on a bare name, a dotfile or a dotted folder", () => {
    expect(extensionOf("README")).toBe("");
    expect(extensionOf(".plate")).toBe("");
    expect(extensionOf("/art.v2/README")).toBe("");
  });
});

describe("opensAsDocument", () => {
  it("opens documents and text, and nothing else", () => {
    expect(opensAsDocument("harbor.plate")).toBe(true);
    expect(opensAsDocument("notes.md")).toBe(true);
    expect(opensAsDocument("ACID.NFO")).toBe(true);
    expect(opensAsDocument("sketch.png")).toBe(false);
    expect(opensAsDocument("linux.torrent")).toBe(false);
    expect(opensAsDocument("page.htm")).toBe(false);
    expect(opensAsDocument("Calculator.app")).toBe(false);
  });
});

describe("isImagePath", () => {
  it("takes the pictures the reference image can show", () => {
    expect(isImagePath("sketch.PNG")).toBe(true);
    expect(isImagePath("photo.jpeg")).toBe(true);
    expect(isImagePath("harbor.plate")).toBe(false);
  });
});

describe("the system's file associations", () => {
  it("only claim kinds that open", () => {
    const yml = readFileSync("electron-builder.yml", "utf8");
    const claimed = [...yml.matchAll(/^\s*- ext: (\w+)/gm)].map((m) => m[1]);
    expect(claimed.length).toBeGreaterThan(0);
    for (const ext of claimed) expect(OPENABLE_EXTENSIONS).toContain(ext);
  });
});
