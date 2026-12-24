/**
 * TEMPORARY: other icon sets in the tool column, to judge them in place.
 *
 * Ctrl+Alt+] and Ctrl+Alt+[ step through the sets the icon sweep looked
 * at (https://claude.ai/artifact/8HFUykCgV5NVDzMTKAMKLf), Ctrl+Alt+\ goes
 * back to the shipped icons, and the status bar names the set. Each icon
 * is shown at the size its set was drawn at, unscaled. Fluent and Tabler
 * also cover the style and view switches. A tool the set has
 * no icon for keeps the shipped icon, faded, so a gap is visible.
 *
 * The artwork in `iconPreview.data.json` is under its sets' own licences,
 * several of them copyleft, and none of it is credited: remove this file,
 * the data file and its uses in ToolBar.tsx before a release.
 */

import { useEffect, useSyncExternalStore } from "react";
import type { EditorStore } from "@/state/store";
import type { AttrId, ToolId } from "@/state/types";
import data from "@/ui/iconPreview.data.json";
import type { ViewToggle } from "@/ui/icons";

interface PreviewSet {
  id: string;
  name: string;
  size: number;
  icons: Partial<Record<ToolId, string>>;
  /** Only the sets that were looked at for the whole column have these. */
  attrs?: Partial<Record<AttrId, string>>;
  views?: Partial<Record<ViewToggle, string>>;
}

export interface IconPreview {
  tool(id: ToolId, shipped: React.ReactElement): React.ReactElement;
  /** A set without attribute icons leaves the shipped ones alone. */
  attr(id: AttrId, shipped: React.ReactElement): React.ReactElement;
  view(id: ViewToggle, shipped: React.ReactElement, greyed: boolean): React.ReactElement;
}

const SETS = data as PreviewSet[];
const STORAGE_KEY = "iconPreview";

/** -1 is the shipped icons. */
let current = (() => {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    return SETS.findIndex((set) => set.id === id);
  } catch {
    return -1;
  }
})();
const listeners = new Set<() => void>();

function choose(index: number): void {
  current = index;
  try {
    if (index < 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, SETS[index]?.id ?? "");
  } catch {
    // Not remembered, which is fine for a preview.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function describe(): string {
  const keys = "Ctrl+Alt+[ or ] to change, Ctrl+Alt+\\ for yours";
  const set = SETS[current];
  if (!set) return `Icons: yours. ${keys}`;
  return `Icons: ${set.name}, ${set.size}px (${current + 1} of ${SETS.length}). ${keys}`;
}

/**
 * The set being previewed, and the keys that change it. Returns what to
 * draw for a button, given the icon that ships for it.
 */
export function useIconPreview(store: EditorStore): IconPreview {
  const index = useSyncExternalStore(subscribe, () => current);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.altKey || event.metaKey) return;
      const step =
        event.code === "BracketRight"
          ? 1
          : event.code === "BracketLeft"
            ? -1
            : event.code === "Backslash"
              ? 0
              : null;
      if (step === null) return;
      // Ahead of the editor's own keys: Alt+[ and Alt+] move between layers.
      event.preventDefault();
      event.stopImmediatePropagation();
      const total = SETS.length + 1;
      choose(step === 0 ? -1 : ((current + 1 + step + total) % total) - 1);
      store.setMessage(describe());
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [store]);

  const set = SETS[index];
  const img = (src: string, greyed = false) =>
    set && (
      <img
        src={src}
        width={set.size}
        height={set.size}
        alt=""
        draggable={false}
        style={{
          display: "block",
          imageRendering: src.startsWith("data:image/png") ? "pixelated" : undefined,
          opacity: greyed ? 0.35 : undefined,
        }}
      />
    );
  return {
    tool(id, shipped) {
      if (!set) return shipped;
      const src = set.icons[id];
      return src ? (
        img(src) || shipped
      ) : (
        <span style={{ opacity: 0.3, filter: "grayscale(1)" }}>{shipped}</span>
      );
    },
    attr(id, shipped) {
      const src = set?.attrs?.[id];
      return src ? img(src) || shipped : shipped;
    },
    view(id, shipped, greyed) {
      const src = set?.views?.[id];
      return src ? img(src, greyed) || shipped : shipped;
    },
  };
}
