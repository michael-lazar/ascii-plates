/**
 * A strip of tabs over the sheet they open, one style and one set of keys
 * for every window that has them: Settings, the Color dialog, Character
 * Lookup and the Themes window.
 *
 * Only the chosen tab is a tab stop, so Tab goes past the strip in one
 * press. Left and Right open the tab beside it, wrapping at the ends.
 */

export interface TabEntry<T extends string> {
  id: T;
  label: string;
  title?: string;
}

interface TabStripProps<T extends string> {
  tabs: readonly TabEntry<T>[];
  selected: T;
  onSelect: (id: T) => void;
  label: string;
  /** From useId in the window, so the sheet can name the tab it shows. */
  idPrefix: string;
}

/** Where Left or Right takes the strip from `index`, or null for any other key. */
export function nextTab(key: string, index: number, count: number): number | null {
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  return null;
}

/** What the sheet under a strip is given, to be named by its tab. */
export function tabSheetProps(
  idPrefix: string,
  selected: string,
): { id: string; role: "tabpanel"; "aria-labelledby": string } {
  return {
    id: `${idPrefix}-sheet`,
    role: "tabpanel",
    "aria-labelledby": `${idPrefix}-${selected}`,
  };
}

export function TabStrip<T extends string>({
  tabs,
  selected,
  onSelect,
  label,
  idPrefix,
}: TabStripProps<T>): React.ReactElement {
  const onKeyDown = (event: React.KeyboardEvent) => {
    const index = tabs.findIndex((entry) => entry.id === selected);
    const next = nextTab(event.key, index, tabs.length);
    if (next === null) return;
    event.preventDefault();
    const entry = tabs[next]!;
    onSelect(entry.id);
    document.getElementById(`${idPrefix}-${entry.id}`)?.focus();
  };

  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((entry) => (
        <button
          key={entry.id}
          id={`${idPrefix}-${entry.id}`}
          type="button"
          role="tab"
          title={entry.title}
          aria-selected={selected === entry.id}
          aria-controls={`${idPrefix}-sheet`}
          tabIndex={selected === entry.id ? 0 : -1}
          onClick={() => {
            onSelect(entry.id);
          }}
          onKeyDown={onKeyDown}
        >
          {entry.label}
        </button>
      ))}
    </div>
  );
}
