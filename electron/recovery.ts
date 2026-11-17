/**
 * Recovery copies: each window's unsaved changes, kept on disk as they
 * are made, so a crash does not take them.
 *
 * A window's copy is written a moment after each change and deleted as
 * soon as the window has nothing unsaved -- saved, reverted, or closed
 * with its changes knowingly thrown away. So a copy is only ever left
 * behind by a crash, a force quit or a power cut, and whatever is left
 * at launch is reopened.
 *
 * The copies live in the app's own data folder, never beside the
 * documents. The plate inside is the text a Save would write.
 */

import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";

const FOLDER = "Recovery";
const KIND = "ascii-plates-recovery";
const VERSION = 1;

/** A window's recovery id: what its copy is named by. */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** What a window sends to be kept. */
export interface RecoveryEntry {
  fileName: string;
  filePath: string | null;
  /** The plate, as serialized for a save. */
  plate: string;
}

/** A copy found at launch, with the id it was kept under. */
export interface Recovered extends RecoveryEntry {
  id: string;
  savedAt: string;
}

/** Where the copies are, under a data folder. */
export function recoveryFolder(userData: string): string {
  return path.join(userData, FOLDER);
}

function copyPath(folder: string, id: string): string {
  return path.join(folder, `${id}.json`);
}

/**
 * A rename that is retried a few times. On Windows another program --
 * antivirus, most often -- can hold a file that has just been written,
 * and the rename fails for a moment.
 */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const busy = code === "EPERM" || code === "EACCES" || code === "EBUSY";
      if (!busy || attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
}

/**
 * Write a copy whole or not at all.
 *
 * Written beside its name, flushed to the disk, then renamed over the old
 * copy: a crash or a power cut part way through leaves the old copy as it
 * was, never half of the new one.
 */
async function writeCopy(folder: string, id: string, entry: RecoveryEntry): Promise<void> {
  const target = copyPath(folder, id);
  const temp = `${target}.${process.pid}.tmp`;
  const text = JSON.stringify({
    kind: KIND,
    version: VERSION,
    savedAt: new Date().toISOString(),
    fileName: entry.fileName,
    filePath: entry.filePath,
    plate: entry.plate,
  });
  await mkdir(folder, { recursive: true });
  const handle = await open(temp, "w");
  try {
    await handle.writeFile(text, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await renameWithRetry(temp, target);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

type Operation = { kind: "write"; entry: RecoveryEntry } | { kind: "delete" };

/**
 * The writes and deletes for every window, one window at a time.
 *
 * Each window's operations run in order, so a delete sent after a write
 * lands after it. Only the latest operation waiting matters: a write that
 * arrives while another is under way replaces the one waiting rather than
 * queueing behind it, and a delete replaces a write it follows.
 */
export class RecoveryCopies {
  private readonly waiting = new Map<string, Operation>();
  private readonly running = new Map<string, Promise<void>>();

  private readonly folder: string;

  constructor(folder: string) {
    this.folder = folder;
  }

  write(id: string, entry: RecoveryEntry): void {
    this.schedule(id, { kind: "write", entry });
  }

  delete(id: string): void {
    this.schedule(id, { kind: "delete" });
  }

  /** Resolves once everything asked for so far has reached the disk. */
  async settled(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running.values());
  }

  /** True while something asked for has not reached the disk yet. */
  get busy(): boolean {
    return this.running.size > 0;
  }

  private schedule(id: string, operation: Operation): void {
    if (!ID.test(id)) return;
    this.waiting.set(id, operation);
    if (!this.running.has(id)) this.running.set(id, this.drain(id));
  }

  private async drain(id: string): Promise<void> {
    try {
      for (let next = this.waiting.get(id); next; next = this.waiting.get(id)) {
        this.waiting.delete(id);
        try {
          if (next.kind === "write") await writeCopy(this.folder, id, next.entry);
          else await rm(copyPath(this.folder, id), { force: true });
        } catch {
          // A copy that could not be written leaves the last one in place,
          // which is the best there is. The next change tries again.
        }
      }
    } finally {
      this.running.delete(id);
    }
  }
}

/** A copy's contents, or null for anything that is not one. */
function readCopy(id: string, text: string): Recovered | null {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof doc !== "object" || doc === null) return null;
  const obj = doc as Record<string, unknown>;
  if (obj.kind !== KIND || obj.version !== VERSION) return null;
  const { fileName, filePath, plate, savedAt } = obj;
  if (typeof fileName !== "string" || typeof plate !== "string" || typeof savedAt !== "string") {
    return null;
  }
  if (filePath !== null && typeof filePath !== "string") return null;
  return { id, fileName, filePath, plate, savedAt };
}

/**
 * The copies a crash left behind, oldest first.
 *
 * Temporary files from a write that never finished are deleted. A copy
 * that cannot be read is skipped and left where it is, in case a later
 * version can read it.
 */
export async function leftoverRecoveries(folder: string): Promise<Recovered[]> {
  let names: string[];
  try {
    names = await readdir(folder);
  } catch {
    return [];
  }
  const found: Recovered[] = [];
  for (const name of names) {
    if (name.endsWith(".tmp")) {
      await rm(path.join(folder, name), { force: true });
      continue;
    }
    const id = name.replace(/\.json$/, "");
    if (id === name || !ID.test(id)) continue;
    try {
      const copy = readCopy(id, await readFile(path.join(folder, name), "utf8"));
      if (copy) found.push(copy);
    } catch {
      // Unreadable now; left for another time.
    }
  }
  return found.sort((a, b) => a.savedAt.localeCompare(b.savedAt));
}

/** One window's copy, if it has one. */
export async function readRecovery(folder: string, id: string): Promise<Recovered | null> {
  if (!ID.test(id)) return null;
  try {
    return readCopy(id, await readFile(copyPath(folder, id), "utf8"));
  } catch {
    return null;
  }
}
