/**
 * What the machine can tell the app about its fonts.
 *
 * Three questions, each answered by the one place that knows: which
 * families are installed (the local font API), which characters a family
 * has (its own font file, read by `parseCoverage`), and which font
 * actually drew some text (Chromium, through the desktop bridge). The
 * last has no web API at all, so in a plain browser it has no answer.
 */

import { type Faces, facesOf } from "@/core/faces";
import { type Coverage, parseCoverage } from "@/render/coverage";

/** One face, as the local font API reports it. */
export interface LocalFont {
  family: string;
  style: string;
  postscriptName: string;
  blob(): Promise<Blob>;
}

type FontQuery = () => Promise<LocalFont[]>;

/** The local font API, bound to the window, where the browser has one. */
function fontQuery(): FontQuery | null {
  const query = (window as unknown as { queryLocalFonts?: FontQuery }).queryLocalFonts;
  return typeof query === "function" ? query.bind(window) : null;
}

export function canListFonts(): boolean {
  return fontQuery() !== null;
}

let installed: Promise<LocalFont[]> | null = null;
/** The API the cached answers came from, so a different one is asked afresh. */
let answeredBy: unknown = null;

const coverages = new Map<string, Promise<FontCharacters>>();

/** Who is told when the installed fonts have been read again. */
const readers = new Set<(fonts: LocalFont[]) => void>();

/**
 * Hear of every fresh reading of the installed fonts, whoever asked for
 * it, so that a refresh in one place refills the list in every other.
 * Returns how to stop.
 */
export function onFontsRead(listener: (fonts: LocalFont[]) => void): () => void {
  readers.add(listener);
  return () => {
    readers.delete(listener);
  };
}

/** Forget what was learned from a font API that is no longer the one installed. */
function checkSource(): void {
  const source = (window as unknown as { queryLocalFonts?: unknown }).queryLocalFonts;
  if (source === answeredBy) return;
  answeredBy = source;
  installed = null;
  coverages.clear();
}

/**
 * Whether the fonts can be read without the browser asking first. The
 * desktop grants them itself; a browser does once it has been allowed.
 * Where the permission cannot be looked up, nothing says a prompt would
 * follow.
 */
async function readableUnasked(): Promise<boolean> {
  if (window.asciiPlates !== undefined) return true;
  try {
    const permission = await navigator.permissions.query({
      name: "local-fonts" as PermissionName,
    });
    return permission.state === "granted";
  } catch {
    return true;
  }
}

/**
 * Settles once the page can be seen. Chromium will not list fonts for a
 * page that cannot -- a minimised or hidden window -- and on the desktop
 * that refusal used to be taken for the browser wanting to be asked.
 */
function whenVisible(): Promise<void> {
  if (document.visibilityState !== "hidden") return Promise.resolve();
  return new Promise((resolve) => {
    const shown = () => {
      if (document.visibilityState === "hidden") return;
      document.removeEventListener("visibilitychange", shown);
      resolve();
    };
    document.addEventListener("visibilitychange", shown);
  });
}

/**
 * Every installed face, read once and shared.
 *
 * Only a fresh reading may put the browser's prompt up, since one is
 * asked for by a press -- Refresh, or opening the Font Browser. Otherwise
 * the fonts are read only where nobody would be asked: anything opened by
 * a click carries that click's leave to prompt, and Settings opening is
 * no reason to ask about fonts. A refusal is not kept, so the next ask
 * can succeed.
 */
export function installedFonts(fresh = false): Promise<LocalFont[]> {
  checkSource();
  const query = fontQuery();
  if (!query) return Promise.reject(new Error("This browser cannot list fonts"));
  if (fresh || !installed) {
    // Called straight away when fresh, while the press that asked still
    // counts as one. A page out of sight has had no press, and waits.
    const ask = () =>
      fresh
        ? query()
        : readableUnasked().then((ok) =>
            ok ? query() : Promise.reject(new Error("The fonts have not been asked for")),
          );
    const read = document.visibilityState === "hidden" ? whenVisible().then(ask) : ask();
    // A browser that was asked and told no does not refuse: it answers with
    // no fonts at all. No machine has none, so that is a refusal too.
    const asked = read.then((fonts) => {
      if (fonts.length === 0) throw new Error("The browser listed no fonts");
      return fonts;
    });
    installed = asked;
    coverages.clear();
    asked.then(
      (fonts) => {
        if (installed === asked) for (const reader of readers) reader(fonts);
      },
      () => {
        if (installed === asked) installed = null;
      },
    );
  }
  return installed;
}

/** Whether the installed fonts have been read, and the answer is still held. */
export function haveInstalledFonts(): boolean {
  checkSource();
  return installed !== null;
}

/**
 * Something to tell this machine's installed fonts apart by, cheaply: the
 * families, hashed, or "unlisted" where they cannot be listed. What is
 * measured against the fonts -- which characters draw, Character Lookup's
 * index -- is kept under it, and measured again when it changes.
 */
export async function installedFontsKey(): Promise<string> {
  let families: string[];
  try {
    families = [...new Set((await installedFonts()).map((face) => face.family))].sort();
  } catch {
    return "unlisted";
  }
  let hash = 0x811c9dc5;
  for (const family of families) {
    for (let i = 0; i < family.length; i++) {
      hash ^= family.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0x2c;
  }
  return `${families.length}:${(hash >>> 0).toString(16)}`;
}

/** The face a family's coverage is read from: its regular one, else whichever comes first. */
function regularFace(faces: LocalFont[], family: string): LocalFont | undefined {
  const own = faces.filter((face) => face.family === family);
  return own.find((face) => /^(regular|book|roman|normal)$/i.test(face.style)) ?? own[0];
}

/**
 * What can be learned of a family's characters, and if nothing, why not.
 *
 * - `ready`: read from its file.
 * - `unsupported`: the browser has no way to read fonts at all.
 * - `ask`: the browser would, once the site is allowed, which a press asks.
 * - `denied`: the site was told no, and the browser will not ask again.
 * - `missing`: the fonts were read, and the family is not among them.
 * - `unreadable`: its file is not one the parser understands.
 */
export type FontCharacters =
  | { state: "ready"; coverage: Coverage }
  | { state: "unsupported" | "ask" | "denied" | "missing" | "unreadable" };

/**
 * The characters a family has glyphs for, and what stood in the way where
 * they cannot be read. Kept per family until the fonts are read again,
 * which is also what follows the browser being allowed.
 */
export function fontCharacters(family: string): Promise<FontCharacters> {
  checkSource();
  if (!fontQuery()) return Promise.resolve({ state: "unsupported" });
  let pending = coverages.get(family);
  if (!pending) {
    pending = (async (): Promise<FontCharacters> => {
      let faces: LocalFont[];
      try {
        faces = await installedFonts();
      } catch {
        return { state: (await fontsBlocked()) ? "denied" : "ask" };
      }
      const face = regularFace(faces, family);
      if (!face) return { state: "missing" };
      try {
        const bytes = await (await face.blob()).arrayBuffer();
        return { state: "ready", coverage: parseCoverage(bytes, face.postscriptName) };
      } catch {
        return { state: "unreadable" };
      }
    })();
    coverages.set(family, pending);
  }
  return pending;
}

/**
 * The characters a family has glyphs for, or null where that cannot be
 * read -- no font API, a family that is not installed, or a file the
 * parser does not understand. Callers treat null as "do not know" and
 * show everything rather than guess.
 */
export function fontCoverage(family: string): Promise<Coverage | null> {
  return fontCharacters(family).then((read) => (read.state === "ready" ? read.coverage : null));
}

/**
 * Whether this site has been told it may not list fonts, which a browser
 * remembers and does not ask about again. False where that cannot be
 * found out.
 */
export async function fontsBlocked(): Promise<boolean> {
  try {
    const permission = await navigator.permissions.query({
      name: "local-fonts" as PermissionName,
    });
    return permission.state === "denied";
  } catch {
    return false;
  }
}

/**
 * Which of bold and italic a family has faces of its own for, or null
 * where its faces cannot be listed.
 */
export async function familyFaces(family: string): Promise<Faces | null> {
  try {
    const own = (await installedFonts()).filter((face) => face.family === family);
    return own.length > 0 ? facesOf(own.map((face) => face.style)) : null;
  } catch {
    return null;
  }
}

/** The system's own place for adding and removing fonts, as this platform names it. */
export function fontManagerName(): string {
  const platform = typeof navigator === "undefined" ? "" : navigator.platform;
  if (/Mac/i.test(platform)) return "Font Book";
  return /Win/i.test(platform) ? "Font Settings" : "Fonts Folder";
}

/** Whether the app can open the system's font manager. Only on the desktop. */
export function canOpenFontManager(): boolean {
  return typeof window !== "undefined" && window.asciiPlates?.openFontManager !== undefined;
}

export function openFontManager(): void {
  window.asciiPlates?.openFontManager?.();
}

/** Whether the app can ask which font drew something. Only on the desktop. */
export function canAskRenderedFonts(): boolean {
  return typeof window !== "undefined" && window.asciiPlates?.renderedFonts !== undefined;
}

/**
 * The fonts Chromium drew an element with, most glyphs first, or [] where
 * it cannot be asked.
 */
export async function renderedFonts(selector: string): Promise<string[]> {
  const ask = window.asciiPlates?.renderedFonts;
  if (!ask) return [];
  try {
    return await ask(selector);
  } catch {
    return [];
  }
}

/** Letters every monospace face has, so the probe is drawn by the face itself. */
const DEFAULT_PROBE_TEXT = "Mg";

/**
 * The real name of the face CSS `monospace` draws in, or null where it
 * cannot be found out.
 *
 * Asked of Chromium rather than worked out: the generic family is a
 * browser setting, different on each platform, and nothing in the page
 * can read it back.
 */
export async function resolveMonospace(): Promise<string | null> {
  if (!canAskRenderedFonts()) return null;
  const probe = document.createElement("span");
  probe.dataset.fontProbe = "monospace";
  probe.textContent = DEFAULT_PROBE_TEXT;
  Object.assign(probe.style, {
    position: "absolute",
    left: "-9999px",
    top: "0",
    fontFamily: "monospace",
    // Off the page, but not hidden: Chromium names no font for text it
    // does not draw, and a hidden probe always came back empty.
  });
  document.body.appendChild(probe);
  // Laid out now: Chromium reports the fonts the text was shaped with, and
  // a window not yet drawing -- hidden, or still opening -- may not have
  // shaped it by the time the question arrives.
  void probe.offsetWidth;
  try {
    const [family] = await renderedFonts('[data-font-probe="monospace"]');
    return family ?? null;
  } finally {
    probe.remove();
  }
}
