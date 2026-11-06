import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  type CharacterCatalog,
  type CharEntry,
  codePointLabel,
  expandRange,
  loadCatalog,
  searchCatalog,
} from "@/core/characters";
import { useEditor, useStore } from "@/ui/hooks";
import { Panel } from "@/ui/panels/Panel";

const RECENT_ID = "recent";
const ALL_ID = "";
const RESULT_LIMIT = 600;

export function CharacterPanel(): React.ReactElement {
  const { brush, prefs } = useEditor();
  const store = useStore();

  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string>(RECENT_ID);
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then(
      (loaded) => {
        if (!cancelled) setCatalog(loaded);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo((): CharEntry[] => {
    if (!catalog) return [];

    // Recents are their own view, but a search looks at everything.
    if (categoryId === RECENT_ID && deferredQuery.trim() === "") {
      return prefs.recentChars.map((char) => ({
        char,
        name: codePointLabel(char),
        categoryId: RECENT_ID,
        width: 1,
      }));
    }

    const category = catalog.categories.find((c) => c.id === categoryId);
    if (category?.kind === "range") {
      const entries = expandRange(category);
      const needle = deferredQuery.trim().toLowerCase();
      const filtered =
        needle === "" ? entries : entries.filter((e) => e.name.toLowerCase().includes(needle));
      return filtered.slice(0, RESULT_LIMIT);
    }

    return searchCatalog(catalog, deferredQuery, {
      categoryId: categoryId === RECENT_ID || categoryId === ALL_ID ? undefined : categoryId,
      limit: RESULT_LIMIT,
    });
  }, [catalog, categoryId, deferredQuery, prefs.recentChars]);

  return (
    <Panel title="Characters">
      <div className="row">
        <input
          type="search"
          className="grow"
          placeholder="Search"
          aria-label="Search characters"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
      </div>
      <div className="row">
        <select
          className="grow"
          aria-label="Category"
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
          }}
        >
          <option value={RECENT_ID}>Recent</option>
          <option value={ALL_ID}>All</option>
          {catalog?.categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      <div className="char-grid" style={{ height: 196, marginTop: 2 }}>
        {results.map((entry) => (
          <button
            // The same character can appear under more than one name, so the
            // name is part of what makes a result distinct.
            key={`${entry.char}\u0000${entry.name}`}
            type="button"
            className="char-cell"
            aria-pressed={brush.char === entry.char}
            title={`${entry.name}\n${codePointLabel(entry.char)}`}
            onClick={() => {
              store.setBrushChar(entry.char);
            }}
            onDoubleClick={() => {
              // Double-click places it without binding it to a key first.
              store.typeText(entry.char);
            }}
          >
            {entry.char}
          </button>
        ))}
      </div>

      <div className="row">
        <span className="muted grow">
          {failed ? "Character data unavailable" : catalog ? `${results.length} shown` : "Loading"}
        </span>
        <button
          type="button"
          title="Place the selected character at the cursor"
          disabled={brush.char === ""}
          onClick={() => {
            store.typeText(brush.char);
          }}
        >
          Insert
        </button>
      </div>
    </Panel>
  );
}
