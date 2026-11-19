/**
 * What the machine can tell the app about its fonts.
 *
 * Three questions, each answered by the one place that knows: which
 * families are installed (the local font API), which characters a family
 * has (its own font file, read by `parseCoverage`), and which font
 * actually drew some text (Chromium, through the desktop bridge). The
 * last has no web API at all, so in a plain browser it has no answer.
 */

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

const coverages = new Map<string, Promise<Coverage | null>>();

/** Forget what was learned from a font API that is no longer the one installed. */
function checkSource(): void {
  const source = (window as unknown as { queryLocalFonts?: unknown }).queryLocalFonts;
  if (source === answeredBy) return;
  answeredBy = source;
  installed = null;
  coverages.clear();
}

/**
 * Every installed face, read once and shared.
 *
 * A refusal is not kept: a browser turns the API down without a user
 * gesture behind the call, and the next ask -- from the refresh button --
 * carries one.
 */
export function installedFonts(fresh = false): Promise<LocalFont[]> {
  checkSource();
  const query = fontQuery();
  if (!query) return Promise.reject(new Error("This browser cannot list fonts"));
  if (fresh || !installed) {
    const asked = query();
    installed = asked;
    coverages.clear();
    asked.catch(() => {
      if (installed === asked) installed = null;
    });
  }
  return installed;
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
 * The characters a family has glyphs for, or null where that cannot be
 * read -- no font API, a family that is not installed, or a file the
 * parser does not understand. Callers treat null as "do not know" and
 * show everything rather than guess.
 */
export function fontCoverage(family: string): Promise<Coverage | null> {
  checkSource();
  let pending = coverages.get(family);
  if (!pending) {
    pending = (async () => {
      try {
        const face = regularFace(await installedFonts(), family);
        if (!face) return null;
        const bytes = await (await face.blob()).arrayBuffer();
        return parseCoverage(bytes, face.postscriptName);
      } catch {
        return null;
      }
    })();
    coverages.set(family, pending);
  }
  return pending;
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
