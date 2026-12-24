/**
 * TEMPORARY: the Fluent icons picked for the tool column, to judge them in
 * place against the shipped ones.
 *
 * Ctrl+Alt+] and Ctrl+Alt+[ step through three sets: the shipped icons,
 * the Fluent picks (https://claude.ai/artifact/2ToEFnJFoyodbEdXeUZJ3z),
 * and the Fluent picks with the shipped style switches. Ctrl+Alt+\ goes
 * back to the shipped icons, and the status bar names the set. Each icon
 * is shown at 20px, the size Fluent draws it at, unscaled.
 *
 * The Blink and Reverse icons in `iconPreview.data.json` are drawn for
 * this app in Fluent's style; the rest are Fluent UI System Icons, MIT,
 * whose licence text is not shipped yet: remove this file, the data file
 * and its uses in ToolBar.tsx before a release, or make the icons
 * permanent and credit them.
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
  /** A set without these keeps the shipped style switches. */
  attrs?: Partial<Record<AttrId, string>>;
  views?: Partial<Record<ViewToggle, string>>;
}

export interface IconPreview {
  tool(id: ToolId, shipped: React.ReactElement): React.ReactElement;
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
  const keys = "Ctrl+Alt+[ or ] to change, Ctrl+Alt+\\ for the old icons";
  const name = SETS[current]?.name ?? "The old icons";
  return `Icons: ${name} (${current + 2} of ${SETS.length + 1}). ${keys}`;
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
  const img = (src: string | undefined, shipped: React.ReactElement, greyed = false) =>
    set && src ? (
      <img
        src={src}
        width={set.size}
        height={set.size}
        alt=""
        draggable={false}
        style={{ display: "block", opacity: greyed ? 0.35 : undefined }}
      />
    ) : (
      shipped
    );
  return {
    tool: (id, shipped) => img(set?.icons[id], shipped),
    attr: (id, shipped) => img(set?.attrs?.[id], shipped),
    view: (id, shipped, greyed) => img(set?.views?.[id], shipped, greyed),
  };
}
