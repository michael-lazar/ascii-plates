/**
 * Writing a file whole or not at all.
 *
 * The new contents go to a file beside the target, are flushed to the
 * disk, and are then renamed over it: a crash, a power cut or a full disk
 * part way through leaves the old file as it was, never half of the new
 * one. A save that only wrote over the file in place could leave a
 * truncated .plate behind, which the recovery copy does not cover, since
 * that is only kept for changes not yet saved.
 */

import { open, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * A rename that is retried a few times. On Windows another program --
 * antivirus, most often -- can hold a file that has just been written,
 * and the rename fails for a moment.
 */
export async function renameWithRetry(from: string, to: string): Promise<void> {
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
 * The file a write should land in: through a symlink to the file it names,
 * so the link is kept rather than replaced by a file of its own.
 */
async function resolveTarget(target: string): Promise<string> {
  try {
    return await realpath(target);
  } catch {
    return target;
  }
}

/**
 * Write `data` to `target` by way of a temporary file and a rename.
 *
 * The temporary file is hidden and named for the target, in the same
 * folder, since a rename only replaces a file on the same disk. It takes
 * the old file's permissions. Where no file can be made in the folder --
 * a file that is writable in a folder that is not -- it falls back to
 * writing over the target in place, which is what a save did before.
 */
export async function writeFileAtomic(target: string, data: string | Uint8Array): Promise<void> {
  const file = await resolveTarget(target);
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  const mode = await stat(file).then(
    (stats) => stats.mode & 0o777,
    () => undefined,
  );
  let handle: Awaited<ReturnType<typeof open>>;
  try {
    handle = await open(temp, "w", mode);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EACCES" && code !== "EPERM" && code !== "EROFS") throw error;
    await writeFile(file, data);
    return;
  }
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
