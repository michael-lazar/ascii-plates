/**
 * The folder the desktop app keeps reference images in.
 *
 * Exercised against a temporary folder: the main process's module, but
 * with nothing of Electron's in it, so it runs here.
 */

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isKeptReferenceName } from "@/core/reference";
import { keepReference, readReference, typeForName } from "../../electron/references";

let folder: string;

beforeEach(() => {
  folder = path.join(mkdtempSync(path.join(tmpdir(), "ascii-plates-refs-")), "References");
});

afterEach(() => {
  rmSync(path.dirname(folder), { recursive: true, force: true });
});

const RED = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

describe("keeping a reference image", () => {
  it("names it by its contents, and reads it back by that name", async () => {
    const name = await keepReference(folder, RED, "image/png");
    expect(isKeptReferenceName(name)).toBe(true);
    expect(name).toMatch(/\.png$/);
    expect(await readReference(folder, name)).toEqual(Buffer.from(RED));
  });

  it("keeps the same picture once, however often it is set", async () => {
    const first = await keepReference(folder, RED, "image/png");
    const second = await keepReference(folder, new Uint8Array(RED), "image/png");
    expect(second).toBe(first);
    expect(readdirSync(folder)).toEqual([first]);
  });

  it("gives different pictures different names", async () => {
    const a = await keepReference(folder, RED, "image/png");
    const b = await keepReference(folder, new Uint8Array([1]), "image/png");
    expect(a).not.toBe(b);
  });

  it("leaves no temporary file behind", async () => {
    await keepReference(folder, RED, "image/jpeg");
    expect(readdirSync(folder).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("names the extension after the type", async () => {
    expect(await keepReference(folder, RED, "image/jpeg")).toMatch(/\.jpg$/);
    expect(await keepReference(folder, RED, "image/svg+xml")).toMatch(/\.svg$/);
    expect(await keepReference(folder, RED, "")).toMatch(/\.img$/);
  });

  it("serves each back as the type it was kept as", () => {
    expect(typeForName("sha256-x.jpg")).toBe("image/jpeg");
    expect(typeForName("sha256-x.svg")).toBe("image/svg+xml");
    expect(typeForName("sha256-x.webp")).toBe("image/webp");
  });
});

describe("reading a reference image", () => {
  it("is null for a picture that is not on this computer", async () => {
    expect(await readReference(folder, `sha256-${"0".repeat(64)}.png`)).toBeNull();
  });

  it("reads nothing by a name that is not a kept picture's", async () => {
    // A file beside the folder, which a crafted name would try to reach.
    writeFileSync(path.join(path.dirname(folder), "secret.png"), "secret");
    expect(await readReference(folder, "../secret.png")).toBeNull();
  });
});
