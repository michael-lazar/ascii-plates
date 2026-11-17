/**
 * Reference images, kept by the app rather than inside the plate.
 *
 * A plate names its picture and the picture lives here, in the app's own
 * folder, so a .plate file stays small and the picture cannot be moved
 * out from under it. Each is named by the SHA-256 of its bytes: the same
 * picture set on two plates is kept once, and a name can never point at
 * the wrong picture.
 *
 * Nothing here is ever deleted by the app. A plate anywhere on the disk
 * may still name a picture, and there is no asking which. A plate whose
 * picture is gone opens as though it had none.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { isKeptReferenceName } from "../src/core/reference";

const FOLDER = "References";

/** Where the pictures are, under a data folder. */
export function referencesFolder(userData: string): string {
  return path.join(userData, FOLDER);
}

/** The extension a picture of this type is kept under. */
function extensionFor(type: string): string {
  const subtype = type.toLowerCase().replace(/^image\//, "");
  if (subtype === "jpeg") return "jpg";
  if (subtype === "svg+xml") return "svg";
  const plain = subtype.replace(/[^a-z0-9]/g, "");
  return plain.length > 0 && plain.length <= 8 ? plain : "img";
}

/** The type a kept picture is served as, from its extension. */
export function typeForName(name: string): string {
  const ext = name.slice(name.lastIndexOf(".") + 1);
  if (ext === "jpg") return "image/jpeg";
  if (ext === "svg") return "image/svg+xml";
  return `image/${ext}`;
}

/**
 * Keep a picture, and say what it is called.
 *
 * A picture that is already here is not written again. A new one is
 * written beside its final name and renamed into place, so a crash part
 * way through never leaves half a picture under a good name.
 */
export async function keepReference(
  folder: string,
  bytes: Uint8Array,
  type: string,
): Promise<string> {
  const hash = createHash("sha256").update(bytes).digest("hex");
  const name = `sha256-${hash}.${extensionFor(type)}`;
  const target = path.join(folder, name);
  try {
    await stat(target);
    return name;
  } catch {
    // Not kept yet.
  }
  await mkdir(folder, { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, bytes);
  await rename(temp, target);
  return name;
}

/** A kept picture's bytes, or null for a name that is not one or a picture that is gone. */
export async function readReference(folder: string, name: string): Promise<Uint8Array | null> {
  if (!isKeptReferenceName(name)) return null;
  try {
    return await readFile(path.join(folder, name));
  } catch {
    return null;
  }
}
