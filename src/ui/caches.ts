/**
 * Cached data: what the app keeps between launches that it can work out
 * again by itself, from the machine and its fonts. Never anything made or
 * chosen -- documents, preferences, the library, the window layout --
 * which are kept under their own names. Everything here is stored under
 * an `ascii-plates.cache.` name, so it can be told from the rest wherever
 * it is kept, and is listed below, so Help ▸ Clear Cached Data clears all
 * of it.
 *
 * Clearing drops the kept copy and the one each open window holds, and
 * each is worked out again when it is next wanted, so nothing needs a
 * restart. A cache that could not be dropped while the app runs would
 * need one, and is not something to add lightly.
 */

import { drawableGlyphs } from "@/ui/drawableGlyphs";
import { lookupIndex } from "@/ui/lookupIndex";

/** Every cache, as how to clear it: its kept copy and this window's. */
const CACHES: ReadonlyArray<() => void | Promise<void>> = [
  () => lookupIndex.clear(),
  () => {
    drawableGlyphs.clear();
  },
];

/** Where caches were kept before they had `ascii-plates.cache.` names. */
const OLD_STORAGE_KEYS = ["ascii-plates.undrawable.v1"];
const OLD_DATABASES = ["ascii-plates.lookup"];

/** How a window that clears the caches tells the others to drop theirs. */
const CHANNEL = "ascii-plates.cache";

async function clearHere(): Promise<void> {
  await Promise.all(CACHES.map((clear) => clear()));
}

/** Clear every cache, kept and in memory, in this window and every other one open. */
export async function clearCachedData(): Promise<void> {
  for (const key of OLD_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing stored.
    }
  }
  for (const name of OLD_DATABASES) {
    try {
      indexedDB.deleteDatabase(name);
    } catch {
      // No database to delete.
    }
  }
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage("clear");
    channel.close();
  }
  await clearHere();
}

/** Drop this window's caches whenever another window clears them. Returns how to stop. */
export function followCacheClears(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = () => {
    void clearHere();
  };
  return () => {
    channel.close();
  };
}
