/**
 * Recovery copies, against a temporary folder: the main process's module,
 * with nothing of Electron's in it.
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { leftoverRecoveries, RecoveryCopies, readRecovery } from "../../electron/recovery";

let folder: string;

beforeEach(() => {
  folder = path.join(mkdtempSync(path.join(tmpdir(), "ascii-plates-recovery-")), "Recovery");
});

afterEach(() => {
  rmSync(path.dirname(folder), { recursive: true, force: true });
});

const A = "0b6c4f7e-1d2a-4c3b-9e8f-7a6b5c4d3e2f";
const B = "1c7d5a8f-2e3b-4d4c-8f9a-8b7c6d5e4f3a";

function entry(plate: string, filePath: string | null = null) {
  return { fileName: filePath ? path.basename(filePath) : "Untitled", filePath, plate };
}

describe("writing and deleting copies", () => {
  it("writes a copy that is found again at the next launch", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry('{"one":1}', "/Users/me/Desktop/harbor.plate"));
    await copies.settled();

    const [copy] = await leftoverRecoveries(folder);
    expect(copy).toMatchObject({
      id: A,
      fileName: "harbor.plate",
      filePath: "/Users/me/Desktop/harbor.plate",
      plate: '{"one":1}',
    });
    expect(Date.parse(copy!.savedAt)).not.toBeNaN();
  });

  it("leaves nothing once the copy is deleted", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry("{}"));
    copies.delete(A);
    await copies.settled();
    expect(await leftoverRecoveries(folder)).toEqual([]);
  });

  it("lands a delete sent after a write, even while the write is under way", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry("{}"));
    // The first write has started; this one waits, and the delete replaces it.
    copies.write(A, entry('{"two":2}'));
    copies.delete(A);
    await copies.settled();
    expect(existsSync(path.join(folder, `${A}.json`))).toBe(false);
  });

  it("keeps only the latest of several writes that arrive together", async () => {
    const copies = new RecoveryCopies(folder);
    for (let n = 0; n < 5; n++) copies.write(A, entry(`{"n":${n}}`));
    await copies.settled();
    expect((await readRecovery(folder, A))!.plate).toBe('{"n":4}');
  });

  it("keeps each window's copy apart", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry('{"a":1}'));
    copies.write(B, entry('{"b":1}'));
    copies.delete(A);
    await copies.settled();
    expect((await leftoverRecoveries(folder)).map((c) => c.id)).toEqual([B]);
  });

  it("leaves no temporary file behind", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry("{}"));
    await copies.settled();
    expect(readdirSync(folder)).toEqual([`${A}.json`]);
  });

  it("writes nothing for an id that is not one", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write("../escape", entry("{}"));
    await copies.settled();
    expect(existsSync(folder)).toBe(false);
  });

  it("is busy until everything has reached the disk", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry("{}"));
    expect(copies.busy).toBe(true);
    await copies.settled();
    expect(copies.busy).toBe(false);
  });
});

describe("what a crash left behind", () => {
  it("is nothing when there is no folder", async () => {
    expect(await leftoverRecoveries(folder)).toEqual([]);
  });

  it("clears out a write that never finished, and keeps the copy before it whole", async () => {
    const copies = new RecoveryCopies(folder);
    copies.write(A, entry('{"whole":true}'));
    await copies.settled();
    // A crash between writing the temporary file and renaming it.
    writeFileSync(path.join(folder, `${A}.json.999.tmp`), '{"half');

    const found = await leftoverRecoveries(folder);
    expect(found.map((c) => c.plate)).toEqual(['{"whole":true}']);
    expect(readdirSync(folder)).toEqual([`${A}.json`]);
  });

  it("skips a copy it cannot read, and leaves it where it is", async () => {
    mkdirSync(folder, { recursive: true });
    const damaged = path.join(folder, `${A}.json`);
    writeFileSync(damaged, "{ not json");
    writeFileSync(
      path.join(folder, `${B}.json`),
      JSON.stringify({ kind: "ascii-plates-recovery", version: 99, plate: "{}" }),
    );
    writeFileSync(path.join(folder, "notes.txt"), "mine");

    expect(await leftoverRecoveries(folder)).toEqual([]);
    expect(readFileSync(damaged, "utf8")).toBe("{ not json");
    expect(readdirSync(folder).sort()).toHaveLength(3);
  });

  it("comes back oldest first", async () => {
    mkdirSync(folder, { recursive: true });
    const copy = (savedAt: string) =>
      JSON.stringify({
        kind: "ascii-plates-recovery",
        version: 1,
        savedAt,
        fileName: "Untitled",
        filePath: null,
        plate: "{}",
      });
    writeFileSync(path.join(folder, `${A}.json`), copy("2026-11-17T12:00:00.000Z"));
    writeFileSync(path.join(folder, `${B}.json`), copy("2026-11-17T09:00:00.000Z"));
    expect((await leftoverRecoveries(folder)).map((c) => c.id)).toEqual([B, A]);
  });
});
