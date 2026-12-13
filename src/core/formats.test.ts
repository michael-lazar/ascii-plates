import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { serializePlate } from "@/core/format";
import {
  extensionOf,
  isImagePath,
  OPENABLE_EXTENSIONS,
  opensAsDocument,
  withoutBom,
} from "@/core/formats";
import { createPlate } from "@/core/plate";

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

  it("opens UTF-8 ANSI, and not a CP437 .ans, which it cannot read", () => {
    expect(opensAsDocument("harbor.utf8ans")).toBe(true);
    expect(opensAsDocument("HARBOR.UTF8ANS")).toBe(true);
    expect(opensAsDocument("harbor.ans")).toBe(false);
    expect(opensAsDocument("harbor.utf8.ans")).toBe(false);
  });
});

describe("isImagePath", () => {
  it("takes the pictures the reference image can show", () => {
    expect(isImagePath("sketch.PNG")).toBe(true);
    expect(isImagePath("photo.jpeg")).toBe(true);
    expect(isImagePath("harbor.plate")).toBe(false);
  });
});

describe("withoutBom", () => {
  it("drops a byte order mark at the start, so a document still parses", () => {
    const plate = serializePlate(createPlate());
    expect(JSON.parse(withoutBom(`﻿${plate}`))).toEqual(JSON.parse(plate));
    expect(withoutBom("﻿harbor")).toBe("harbor");
  });

  it("leaves text without one, and one further in, as it is", () => {
    expect(withoutBom("harbor")).toBe("harbor");
    expect(withoutBom("har﻿bor")).toBe("har﻿bor");
    expect(withoutBom("")).toBe("");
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
