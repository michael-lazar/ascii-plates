/**
 * The browser's kept copy: which copy a page reopens, and when it is
 * written, replaced and let go.
 */

import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deserializePlate, serializePlate } from "@/core/format";
import { createPlate } from "@/core/plate";
import { rectSelection } from "@/core/selection";
import { store } from "@/test/utils";
import { AUTOSAVE_IDLE_MS } from "@/ui/autosave";
import {
  browserPlace,
  type CopyPlace,
  type CopyShelf,
  indexedShelf,
  type KeptCopy,
  keepInBrowser,
  keepSession,
  keptBeforeLeaving,
  reopenKeptCopy,
  SESSION_IDLE_MS,
} from "@/ui/browserCopy";
import { hasSavedFile, newDocument, restoreSavedFile, savePlate } from "@/ui/files";

/** Copies in a map, locks in a set, and the tab's id in a plain record. */
function fakePlace(copies: KeptCopy[] = [], held: string[] = [], own?: string) {
  const kept = new Map(copies.map((copy) => [copy.id, copy]));
  const locks = new Set(held);
  const session = new Map<string, string>();
  if (own) session.set("ascii-plates.tab", own);
  /** Whether the browser takes what is put, as it does unless storage is off or full. */
  const takes = { later: true, now: true };
  const shelf: CopyShelf = {
    all: async () => [...kept.values()],
    put: async (copy) => {
      if (takes.later) kept.set(copy.id, copy);
      return takes.later;
    },
    putNow: (copy) => {
      if (takes.now) kept.set(copy.id, copy);
      return takes.now;
    },
    remove: async (id) => {
      kept.delete(id);
    },
  };
  const place: CopyPlace = {
    shelf,
    claim: async (id) => {
      if (locks.has(id)) return false;
      locks.add(id);
      return true;
    },
    session: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => {
        session.set(key, value);
      },
    },
  };
  return { place, kept, session, takes };
}

function copyOf(id: string, fileName: string, dirty: boolean, keptAt = 1): KeptCopy {
  const plate = createPlate(10, 4);
  plate.layers[0]!.grid.chars[0] = "Q";
  return { id, fileName, plate: serializePlate(plate), dirty, keptAt, file: null };
}

function edit(text = "a") {
  act(() => {
    store.setCursor(0, 0);
    store.typeText(text);
  });
}

/** Let the shelf's promises settle. */
const settle = () => Promise.resolve().then(() => Promise.resolve());

describe("reopenKeptCopy", () => {
  it("reopens the tab's own copy after a reload, unsaved changes and all", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], [], "tab-1");

    expect(await reopenKeptCopy(store, place)).toBe("tab-1");

    const state = store.getState();
    expect(state.fileName).toBe("harbor");
    expect(state.dirty).toBe(true);
    expect(state.plate.layers[0]!.grid.chars[0]).toBe("Q");
    expect(state.message).toBe("Reopened harbor from browser storage");
  });

  it("reopens a saved copy as saved", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor.plate", false)], [], "tab-1");

    await reopenKeptCopy(store, place);

    expect(store.getState().fileName).toBe("harbor.plate");
    expect(store.getState().dirty).toBe(false);
  });

  it("takes the newest copy no tab holds, in a new tab", async () => {
    const { place, session } = fakePlace(
      [
        copyOf("old", "boats", true, 1),
        copyOf("open", "harbor", true, 3),
        copyOf("new", "moon", true, 2),
      ],
      ["open"],
    );

    expect(await reopenKeptCopy(store, place)).toBe("new");

    expect(store.getState().fileName).toBe("moon");
    expect(session.get("ascii-plates.tab")).toBe("new");
  });

  it("starts empty under an id of its own when every copy is open in a tab", async () => {
    // A duplicated tab brings its original's id, which the original holds.
    const { place, session } = fakePlace([copyOf("tab-1", "harbor", true)], ["tab-1"], "tab-1");

    const id = await reopenKeptCopy(store, place);

    expect(id).not.toBe("tab-1");
    expect(session.get("ascii-plates.tab")).toBe(id);
    expect(store.getState().fileName).toBe("Untitled");
    expect(store.getState().message).toBe("");
  });

  it("mints its id outside a secure context, where randomUUID is missing", async () => {
    const randomUUID = vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("crypto.randomUUID is not a function");
    });
    const { place, session } = fakePlace();

    const id = await reopenKeptCopy(store, place);

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(session.get("ascii-plates.tab")).toBe(id);
    randomUUID.mockRestore();
  });

  // Plain http on a local network has no Web Locks, and nor has jsdom, so
  // the browser's own claim is the one without them.
  it("reopens its own copy without Web Locks", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], [], "tab-1");
    place.claim = browserPlace().claim;

    expect(await reopenKeptCopy(store, place)).toBe("tab-1");
    expect(store.getState().fileName).toBe("harbor");
  });

  it("starts empty without Web Locks rather than take a copy another tab may have open", async () => {
    const { place } = fakePlace([copyOf("tab-2", "moon", true)]);
    place.claim = browserPlace().claim;

    expect(await reopenKeptCopy(store, place)).not.toBe("tab-2");
    expect(store.getState().fileName).toBe("Untitled");
  });

  it("says so and lets the copy go when it cannot be read", async () => {
    const damaged = { ...copyOf("tab-1", "harbor", true), plate: "{" };
    const { place, kept } = fakePlace([damaged], [], "tab-1");

    await reopenKeptCopy(store, place);
    await settle();

    expect(store.getState().fileName).toBe("Untitled");
    expect(store.getState().message).toBe(
      "Could not reopen harbor. Its copy in browser storage is damaged or from a newer version.",
    );
    expect(kept.has("tab-1")).toBe(false);
  });

  it("leaves work begun before the copy was found", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], [], "tab-1");
    edit("z");

    await reopenKeptCopy(store, place);

    expect(store.getState().fileName).toBe("Untitled");
    expect(store.getState().plate.layers[0]!.grid.chars[0]).toBe("z");
  });

  it("gives back the file a copy remembered, so Save writes there", async () => {
    const file = { name: "harbor.plate" } as FileSystemFileHandle;
    const { place } = fakePlace([{ ...copyOf("tab-1", "harbor.plate", false), file }], [], "tab-1");

    await reopenKeptCopy(store, place);

    expect(hasSavedFile()).toBe(true);
  });
});

describe("keepInBrowser", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the document a moment after editing stops", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);

    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(kept.get("tab-1")).toMatchObject({ fileName: "Untitled", dirty: true, file: null });
    expect(kept.get("tab-1")!.plate).toBe(serializePlate(store.getState().plate));
    stop();
  });

  it("keeps nothing for a new document nothing has been done to", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);

    act(() => {
      store.setTool("pan");
    });
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(kept.size).toBe(0);
    stop();
  });

  it("keeps the copy once the document is downloaded, marked as saved", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    edit();
    await savePlate(store, false);
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(kept.get("tab-1")).toMatchObject({ fileName: "Untitled.plate", dirty: false });
    stop();
  });

  it("lets the copy go for a new document", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();
    expect(kept.has("tab-1")).toBe(true);

    act(() => {
      store.markSaved("Untitled.plate", null);
    });
    await newDocument(store);
    await settle();

    expect(kept.has("tab-1")).toBe(false);
    stop();
  });

  it("keeps the file the document was saved to", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    const file = { name: "harbor.plate" } as FileSystemFileHandle;

    restoreSavedFile(file);
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(kept.get("tab-1")!.file).toBe(file);
    stop();
  });

  it("writes a copy that is due before the page has gone", () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);

    edit();
    window.dispatchEvent(new Event("pagehide"));

    expect(kept.get("tab-1")!.dirty).toBe(true);
    expect(kept.get("tab-1")!.plate).toBe(serializePlate(store.getState().plate));
    stop();
  });

  it("writes nothing as the page goes when the copy is up to date", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();
    const putNow = vi.spyOn(place.shelf, "putNow");

    window.dispatchEvent(new Event("pagehide"));

    expect(putNow).not.toHaveBeenCalled();
    expect(kept.has("tab-1")).toBe(true);
    stop();
  });
});

describe("a block lifted and not set down", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const lift = () => {
    edit("A");
    act(() => {
      const { width, height } = store.getState().plate;
      store.liftSelection(rectSelection({ x: 0, y: 0, width: 1, height: 1 }, width, height)!);
    });
  };
  const keptChars = (copy: KeptCopy) => deserializePlate(copy.plate).layers[0]!.grid.chars;

  it("is in the copy, where it was lifted from", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);

    lift();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(keptChars(kept.get("tab-1")!)[0]).toBe("A");
    stop();
  });

  it("is in the copy where it was carried to, as the page goes", async () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);

    lift();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();
    act(() => {
      store.nudgeFloating(2, 0);
    });
    window.dispatchEvent(new Event("pagehide"));

    const chars = keptChars(kept.get("tab-1")!);
    expect(chars[0]).toBe("");
    expect(chars[2]).toBe("A");
    stop();
  });
});

describe("what the tab was in the middle of", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Leave the tab with a tool up and the reference image hidden, as a reload would. */
  const leave = (place: CopyPlace) => {
    const stop = keepSession(store, place.session);
    act(() => {
      store.setTool("brush");
      store.toggleReference();
    });
    window.dispatchEvent(new Event("pagehide"));
    stop();
    act(() => {
      store.reset();
    });
  };

  it("is put back after a reload, with the tab's own copy", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], [], "tab-1");
    leave(place);

    await reopenKeptCopy(store, place);

    expect(store.getState().fileName).toBe("harbor");
    expect(store.getState().tool).toBe("brush");
    expect(store.getState().prefs.showReference).toBe(false);
  });

  it("is put back after a reload of a document nothing was done to", async () => {
    const { place } = fakePlace([], [], "tab-1");
    leave(place);

    await reopenKeptCopy(store, place);

    expect(store.getState().tool).toBe("brush");
  });

  it("is not put back in a tab duplicated from this one", async () => {
    // The duplicate brings the original's sessionStorage, id and all.
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], ["tab-1"], "tab-1");
    leave(place);

    await reopenKeptCopy(store, place);

    expect(store.getState().tool).toBe("type");
    expect(store.getState().prefs.showReference).toBe(true);
  });

  it("is not put back over work begun before the copy was found", async () => {
    const { place } = fakePlace([copyOf("tab-1", "harbor", true)], [], "tab-1");
    leave(place);
    edit();

    await reopenKeptCopy(store, place);

    expect(store.getState().tool).toBe("type");
  });

  it("is written a moment after it changes", () => {
    const { place, session } = fakePlace();
    const stop = keepSession(store, place.session);

    act(() => {
      store.setTool("erase");
    });
    expect(session.has("ascii-plates.session.v1")).toBe(false);
    vi.advanceTimersByTime(SESSION_IDLE_MS);

    expect(JSON.parse(session.get("ascii-plates.session.v1")!).tool).toBe("erase");
    stop();
  });
});

describe("keptBeforeLeaving", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is false until the document is being kept", () => {
    expect(keptBeforeLeaving()).toBe(false);
  });

  it("is true when the copy is up to date", async () => {
    const { place } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(keptBeforeLeaving()).toBe(true);
    stop();
    expect(keptBeforeLeaving()).toBe(false);
  });

  it("keeps a change not yet copied, and is true once it has", () => {
    const { place, kept } = fakePlace();
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();

    expect(keptBeforeLeaving()).toBe(true);
    expect(kept.get("tab-1")!.plate).toBe(serializePlate(store.getState().plate));
    stop();
  });

  it("is false when a change not yet copied will not go into storage", () => {
    const { place, takes } = fakePlace();
    takes.now = false;
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();

    expect(keptBeforeLeaving()).toBe(false);
    // Staying on the page, the change is still due a copy.
    takes.now = true;
    expect(keptBeforeLeaving()).toBe(true);
    stop();
  });

  it("is false when the last copy did not go into storage", async () => {
    const { place, takes } = fakePlace();
    takes.later = false;
    const stop = keepInBrowser(store, "tab-1", place.shelf);
    edit();
    vi.advanceTimersByTime(AUTOSAVE_IDLE_MS);
    await settle();

    expect(keptBeforeLeaving()).toBe(false);
    stop();
  });
});

describe("the browser's shelf", () => {
  it("finds a copy written as the page was left, on the next load, and takes it in", async () => {
    const copy = copyOf("tab-1", "harbor", true);
    browserPlace().shelf.putNow(copy);

    const found = await browserPlace().shelf.all();

    expect(found).toEqual([copy]);
    expect(Object.keys(localStorage).filter((key) => key.includes("tab-1"))).toEqual([]);
  });

  it("forgets a copy written as the page was left when the copy is let go", async () => {
    const shelf = browserPlace().shelf;
    shelf.putNow(copyOf("tab-1", "harbor", true));

    await shelf.remove("tab-1");

    expect(await browserPlace().shelf.all()).toEqual([]);
  });
});

describe("the shelf in IndexedDB", () => {
  /**
   * A database whose requests all succeed, and whose transactions then
   * commit or not as `commits` says: a full disk refuses a write only
   * when it is committed, after its request has succeeded.
   */
  function fakeDatabase() {
    const rows = new Map<string, KeptCopy>();
    const state = { commits: true };
    const database = {
      transaction: () => {
        const transaction = {
          oncomplete: null as (() => void) | null,
          onabort: null as (() => void) | null,
          onerror: null as (() => void) | null,
          objectStore: () => objectStore,
        };
        const respond = (result: unknown, apply?: () => void) => {
          const request = {
            result,
            onsuccess: null as (() => void) | null,
            onerror: null as (() => void) | null,
          };
          setTimeout(() => {
            request.onsuccess?.();
            if (state.commits) {
              apply?.();
              transaction.oncomplete?.();
            } else {
              transaction.onabort?.();
            }
          });
          return request;
        };
        const objectStore = {
          put: (copy: KeptCopy) => respond(copy.id, () => rows.set(copy.id, copy)),
          getAll: () => respond([...rows.values()]),
          delete: (id: string) => respond(undefined, () => rows.delete(id)),
        };
        return transaction;
      },
    };
    return { database: database as unknown as IDBDatabase, rows, state };
  }

  it("keeps a copy once its write is committed", async () => {
    const { database, rows } = fakeDatabase();
    const shelf = indexedShelf(null, async () => database);
    const copy = copyOf("tab-1", "harbor", true);

    expect(await shelf.put(copy)).toBe(true);
    expect(rows.get("tab-1")).toEqual(copy);
    expect(await shelf.all()).toEqual([copy]);
  });

  it("does not count a copy as kept when its write fails as it is committed", async () => {
    const { database, rows, state } = fakeDatabase();
    state.commits = false;
    const shelf = indexedShelf(null, async () => database);

    expect(await shelf.put(copyOf("tab-1", "harbor", true))).toBe(false);
    expect(rows.size).toBe(0);
  });
});
