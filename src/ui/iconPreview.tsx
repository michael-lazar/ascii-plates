/**
 * TEMPORARY: the Fluent icons picked for the tool column, to judge them in
 * place against the shipped ones.
 *
 * The app opens on the Fluent picks
 * (https://claude.ai/artifact/2ToEFnJFoyodbEdXeUZJ3z) unless the shipped
 * icons were chosen. Ctrl+Alt+] and Ctrl+Alt+[ step through three sets:
 * the shipped icons, the Fluent picks, and the Fluent picks with the
 * shipped style switches. Ctrl+Alt+\ goes back to the shipped icons, and
 * the status bar names the set. Each icon is shown at 20px, the size
 * Fluent draws it at, unscaled.
 *
 * Ctrl+Alt+click on a Fluent icon switches it between Regular and Filled,
 * in both Fluent sets, without pressing the button. Ctrl+Alt+/ lists what
 * differs from the picks, and Ctrl+Alt+Backspace puts the picks back. The
 * press is caught rather than the click: on a Mac, Ctrl+click opens the
 * context menu and never clicks.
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

type Weight = "regular" | "filled";

interface PreviewIcon {
  /** The Fluent file, without its weight, or what the drawn one shows. */
  name: string;
  regular: string;
  /** Missing for an icon drawn in one weight. */
  filled?: string;
  /** The weight picked for it. */
  weight: Weight;
}

interface PreviewSet {
  id: string;
  name: string;
  size: number;
  icons: Partial<Record<ToolId, PreviewIcon>>;
  /** A set without these keeps the shipped style switches. */
  attrs?: Partial<Record<AttrId, PreviewIcon>>;
  views?: Partial<Record<ViewToggle, PreviewIcon>>;
}

export interface IconPreview {
  tool(id: ToolId, shipped: React.ReactElement): React.ReactElement;
  attr(id: AttrId, shipped: React.ReactElement): React.ReactElement;
  view(id: ViewToggle, shipped: React.ReactElement, greyed: boolean): React.ReactElement;
}

const SETS = data as PreviewSet[];
const STORAGE_KEY = "iconPreview";
const WEIGHTS_KEY = "iconPreviewWeights";
/** Stored for the shipped icons, which are chosen rather than the default. */
const SHIPPED = "shipped";
/** Marks a previewed icon with its group and id, as "tool:stamp". */
const SLOT_ATTR = "data-icon-preview";

/** -1 is the shipped icons; nothing chosen yet is the Fluent picks. */
let current = (() => {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    if (id === null) return 0;
    return SETS.findIndex((set) => set.id === id);
  } catch {
    return 0;
  }
})();
/** The weights changed from the picks, by slot, shared by both Fluent sets. */
let weights: Record<string, Weight> = (() => {
  try {
    return JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? "{}") as Record<string, Weight>;
  } catch {
    return {};
  }
})();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function choose(index: number): void {
  current = index;
  try {
    localStorage.setItem(STORAGE_KEY, index < 0 ? SHIPPED : (SETS[index]?.id ?? SHIPPED));
  } catch {
    // Not remembered, which is fine for a preview.
  }
  notify();
}

function setWeights(next: Record<string, Weight>): void {
  weights = next;
  try {
    localStorage.setItem(WEIGHTS_KEY, JSON.stringify(weights));
  } catch {
    // Not remembered, which is fine for a preview.
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookup(set: PreviewSet | undefined, slot: string): PreviewIcon | undefined {
  const [group, id] = slot.split(":");
  const icons = group === "tool" ? set?.icons : group === "attr" ? set?.attrs : set?.views;
  return (icons as Record<string, PreviewIcon> | undefined)?.[id ?? ""];
}

function weightOf(icon: PreviewIcon, slot: string): Weight {
  return icon.filled ? (weights[slot] ?? icon.weight) : "regular";
}

const label = (weight: Weight) => (weight === "filled" ? "Filled" : "Regular");

function describe(): string {
  const keys = "Ctrl+Alt+[ or ] to change, Ctrl+Alt+\\ for the old icons";
  const name = SETS[current]?.name ?? "The old icons";
  return `Icons: ${name} (${current + 2} of ${SETS.length + 1}). ${keys}`;
}

/** What differs from the picks, as Ctrl+Alt+/ reports it. */
function describeChanges(): string {
  const set = SETS[0];
  const changed = Object.entries(weights).flatMap(([slot, weight]) => {
    const icon = lookup(set, slot);
    return icon ? [`${slot.split(":")[1]} ${label(weight)} (${icon.name})`] : [];
  });
  return changed.length === 0
    ? "Icons: no weights changed from the picks"
    : `Icons changed from the picks: ${changed.join(", ")}. Ctrl+Alt+Backspace puts the picks back`;
}

/**
 * The set being previewed, and the keys that change it. Returns what to
 * draw for a button, given the icon that ships for it.
 */
export function useIconPreview(store: EditorStore): IconPreview {
  const index = useSyncExternalStore(subscribe, () => current);
  useSyncExternalStore(subscribe, () => weights);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.altKey || event.metaKey) return;
      const key = event.code;
      if (!["BracketRight", "BracketLeft", "Backslash", "Slash", "Backspace"].includes(key)) {
        return;
      }
      // Ahead of the editor's own keys: Alt+[ and Alt+] move between layers.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (key === "Slash") {
        store.setMessage(describeChanges());
        return;
      }
      if (key === "Backspace") {
        setWeights({});
        store.setMessage("Icons: the picked weights are back");
        return;
      }
      const step = key === "BracketRight" ? 1 : key === "BracketLeft" ? -1 : 0;
      const total = SETS.length + 1;
      choose(step === 0 ? -1 : ((current + 1 + step + total) % total) - 1);
      store.setMessage(describe());
    };

    /** A Ctrl+Alt press on a tool column button, while a set is shown. */
    const target = (event: MouseEvent) =>
      current >= 0 &&
      event.ctrlKey &&
      event.altKey &&
      !event.metaKey &&
      event.target instanceof Element
        ? event.target.closest(".toolbar .tool-button")
        : null;
    const onPress = (event: PointerEvent) => {
      const button = target(event);
      if (!button || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const slot = button.querySelector(`[${SLOT_ATTR}]`)?.getAttribute(SLOT_ATTR);
      const icon = slot ? lookup(SETS[current], slot) : undefined;
      const name = button.getAttribute("aria-label") ?? "This icon";
      if (!slot || !icon) {
        store.setMessage(`Icons: ${name} shows the old icon, which has one weight`);
        return;
      }
      if (!icon.filled) {
        store.setMessage(`Icons: ${name} is ${icon.name}, drawn in one weight`);
        return;
      }
      const next: Weight = weightOf(icon, slot) === "filled" ? "regular" : "filled";
      const { [slot]: _, ...rest } = weights;
      setWeights(next === icon.weight ? rest : { ...rest, [slot]: next });
      store.setMessage(
        `Icons: ${name} ${label(next)} (${icon.name}, ${label(icon.weight)} in the picks). Ctrl+Alt+/ lists every change`,
      );
    };
    /** The rest of a caught press, kept from the button and the context menu. */
    const swallow = (event: MouseEvent) => {
      if (!target(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const followers = ["mousedown", "mouseup", "pointerup", "click", "dblclick", "contextmenu"];
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    for (const type of followers) window.addEventListener(type, swallow as EventListener, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      for (const type of followers)
        window.removeEventListener(type, swallow as EventListener, true);
    };
  }, [store]);

  const set = SETS[index];
  const img = (
    slot: string,
    icon: PreviewIcon | undefined,
    shipped: React.ReactElement,
    greyed = false,
  ) =>
    set && icon ? (
      <img
        src={weightOf(icon, slot) === "filled" ? icon.filled : icon.regular}
        width={set.size}
        height={set.size}
        alt=""
        draggable={false}
        {...{ [SLOT_ATTR]: slot }}
        style={{ display: "block", opacity: greyed ? 0.35 : undefined }}
      />
    ) : (
      shipped
    );
  return {
    tool: (id, shipped) => img(`tool:${id}`, set?.icons[id], shipped),
    attr: (id, shipped) => img(`attr:${id}`, set?.attrs?.[id], shipped),
    view: (id, shipped, greyed) => img(`view:${id}`, set?.views?.[id], shipped, greyed),
  };
}
