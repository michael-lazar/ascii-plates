import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  bindingLabel,
  getBinding,
  HOTKEY_COUNT,
  HOTKEY_KEYS,
  HOTKEY_SETS,
  isBuiltInHotkeySet,
  isHotkeySetModified,
} from "@/core/hotkeys";
import {
  DeleteHotkeySetDialog,
  HotkeySetNameDialog,
  ResetHotkeySetDialog,
} from "@/ui/HotkeySetDialogs";
import { useEditor, useStore } from "@/ui/hooks";
import { MORE_ICON } from "@/ui/icons";

/** Keys to a bank, as on a keyboard: F1-F4, F5-F8, F9-F12. */
const BANK_SIZE = 4;

/** Each bank's key indexes. */
const BANKS: readonly (readonly number[])[] = Array.from(
  { length: HOTKEY_COUNT / BANK_SIZE },
  (_, bank) => Array.from({ length: BANK_SIZE }, (_, i) => bank * BANK_SIZE + i),
);

type Asking = "rename" | "new" | "duplicate" | "reset" | "delete";

/** A key's menu, and where it was asked for. */
interface KeyMenuAt {
  index: number;
  x: number;
  y: number;
}

/**
 * Close a menu on a press anywhere outside it, or on Escape. Escape is
 * caught on the way down so it does not also reach the editor and clear
 * the selection. `keep` is what a press may land on without closing it:
 * the menu, and the button that toggles it on its own click.
 */
function useCloseOnOutside(
  open: boolean,
  keep: () => (Element | null)[],
  close: (byEscape: boolean) => void,
): void {
  const latest = useRef({ keep, close });
  latest.current = { keep, close };
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (latest.current.keep().some((element) => element?.contains(target))) return;
      latest.current.close(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      latest.current.close(true);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
}

/**
 * The function-key row.
 *
 * The set follows the keys, after a rule, and sits beside them rather
 * than across the window. It goes unlabelled: a list of set names in front of twelve keys says
 * what it is, and its tooltip names it. The list picks a set and is as
 * wide as its longest name; the button after it, three dots, opens
 * Manage, what can be done to a set, each item asking first in a dialog,
 * as Theme does.
 *
 * Clicking a key types its binding. Right-clicking one gives its menu:
 * bind the current character, or clear it. Shift-click and Alt-click do
 * the same without the menu, and the menu says so.
 *
 * The keys sit in banks of four, as on a keyboard, so one can be found by
 * eye.
 *
 * A built-in set that has been rebound stays one entry in the list,
 * marked with an asterisk as an edited file is, whether or not it is the
 * one in use, and Manage has Reset to put its keys back.
 */
export function HotkeyBar(): React.ReactElement {
  const { prefs, brush } = useEditor();
  const store = useStore();
  const [manageOpen, setManageOpen] = useState(false);
  const [keyMenu, setKeyMenu] = useState<KeyMenuAt | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const manageMenuRef = useRef<HTMLDivElement>(null);
  const manageRef = useRef<HTMLButtonElement>(null);
  const keyMenuRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<HTMLDivElement>(null);

  const saved = prefs.hotkeySets;
  const active = store.activeHotkeySet();
  const builtIn = isBuiltInHotkeySet(active.id);
  const modified = isHotkeySetModified(active.id, prefs.hotkeyEdits);

  // Opened, the menu takes the focus so the keyboard can reach it.
  useEffect(() => {
    if (manageOpen)
      manageMenuRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [manageOpen]);

  useCloseOnOutside(
    manageOpen,
    () => [manageMenuRef.current, manageRef.current],
    (byEscape) => {
      setManageOpen(false);
      if (byEscape) manageRef.current?.focus();
    },
  );

  useCloseOnOutside(
    keyMenu !== null,
    () => [keyMenuRef.current],
    (byEscape) => {
      const index = keyMenu?.index;
      setKeyMenu(null);
      if (byEscape && index !== undefined)
        keysRef.current
          ?.querySelector<HTMLElement>(`[data-shortcut="${HOTKEY_KEYS[index]}"]`)
          ?.focus();
    },
  );

  const ask = (what: Asking) => () => {
    setManageOpen(false);
    setAsking(what);
  };
  const closeDialog = () => {
    setAsking(null);
  };

  const manageButton = (
    <div className="hotkey-manage">
      <button
        ref={manageRef}
        type="button"
        className="hotkey-manage-button"
        aria-label="Manage hotkey sets"
        title="Manage hotkey sets: add, copy, rename, reset or delete"
        aria-haspopup="menu"
        aria-expanded={manageOpen}
        onClick={() => {
          setManageOpen((open) => !open);
        }}
      >
        {MORE_ICON}
      </button>
      {manageOpen ? (
        <div
          ref={manageMenuRef}
          className="menu hotkey-menu"
          role="menu"
          aria-label="Manage hotkey sets"
        >
          <button type="button" className="menu-item" role="menuitem" onClick={ask("new")}>
            <span>New Set…</span>
          </button>
          <button type="button" className="menu-item" role="menuitem" onClick={ask("duplicate")}>
            <span>Duplicate Set…</span>
          </button>
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={builtIn}
            onClick={ask("rename")}
          >
            <span>Rename Set…</span>
          </button>
          <div className="menu-separator" />
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={!modified}
            onClick={ask("reset")}
          >
            <span>Reset {active.name}…</span>
          </button>
          <button
            type="button"
            className="menu-item"
            role="menuitem"
            disabled={builtIn}
            onClick={ask("delete")}
          >
            <span>Delete Set…</span>
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="hotkeybar">
      <div ref={keysRef} className="hotkey-banks">
        {BANKS.map((bank) => (
          <div key={bank[0]} className="hotkey-bank">
            {bank.map((index) => {
              const key = HOTKEY_KEYS[index]!;
              const binding = getBinding(active, index);
              return (
                <button
                  key={key}
                  type="button"
                  className="hotkey"
                  data-shortcut={key}
                  data-menu-open={keyMenu?.index === index ? "" : undefined}
                  title={
                    binding === ""
                      ? `${key}: unbound (right-click to bind the current character)`
                      : `${key}: ${binding} (right-click to bind or clear)`
                  }
                  onClick={(event) => {
                    if (event.shiftKey) store.bindHotkey(index, brush.char);
                    else if (event.altKey) store.bindHotkey(index, "");
                    else store.pressHotkey(index);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    // From the keyboard's menu key there is no pointer: hang
                    // the menu from the key instead.
                    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
                    const box = event.currentTarget.getBoundingClientRect();
                    setManageOpen(false);
                    setKeyMenu({
                      index,
                      x: fromKeyboard ? box.left : event.clientX,
                      y: fromKeyboard ? box.top : event.clientY,
                    });
                  }}
                >
                  <span className="hotkey-glyph">{bindingLabel(binding, 2)}</span>
                  <span className="hotkey-key">{key}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <span className="tool-options-rule" aria-hidden="true" />

      <div className="hotkey-set">
        <select
          className="hotkey-set-select"
          title={modified ? `${active.name}, modified` : undefined}
          aria-label="Hotkey set"
          value={active.id}
          onChange={(event) => {
            store.setActiveHotkeySet(event.target.value);
          }}
        >
          <optgroup label="Built-in">
            {HOTKEY_SETS.map((set) => (
              <option key={set.id} value={set.id}>
                {isHotkeySetModified(set.id, prefs.hotkeyEdits) ? `${set.name}*` : set.name}
              </option>
            ))}
          </optgroup>
          {saved.length > 0 ? (
            <optgroup label="Saved">
              {saved.map((set) => (
                <option key={set.id} value={set.id}>
                  {set.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        {manageButton}
      </div>

      {keyMenu ? (
        <KeyMenu
          menuRef={keyMenuRef}
          at={keyMenu}
          binding={getBinding(active, keyMenu.index)}
          char={brush.char}
          onBind={() => {
            store.bindHotkey(keyMenu.index, brush.char);
          }}
          onClear={() => {
            store.bindHotkey(keyMenu.index, "");
          }}
          onClose={() => {
            setKeyMenu(null);
          }}
        />
      ) : null}

      {asking === "rename" ? (
        <HotkeySetNameDialog
          title="Rename Hotkey Set"
          action="Rename"
          initialName={active.name}
          onSubmit={(name) => store.renameHotkeySet(active.id, name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "new" ? (
        <HotkeySetNameDialog
          title="New Hotkey Set"
          action="Create"
          initialName={store.nextHotkeySetName()}
          note="Starts with every key unbound. Right-click a key to bind the current character."
          onSubmit={(name) => store.addHotkeySet(name)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "duplicate" ? (
        <HotkeySetNameDialog
          title="Duplicate Hotkey Set"
          action="Duplicate"
          initialName={`${active.name} copy`}
          note="Copies all twelve keys into a new set of your own."
          onSubmit={(name) => store.addHotkeySet(name, active.bindings)}
          onClose={closeDialog}
        />
      ) : null}
      {asking === "reset" ? (
        <ResetHotkeySetDialog setId={active.id} name={active.name} onClose={closeDialog} />
      ) : null}
      {asking === "delete" ? (
        <DeleteHotkeySetDialog setId={active.id} name={active.name} onClose={closeDialog} />
      ) : null}
    </div>
  );
}

interface KeyMenuProps {
  menuRef: React.RefObject<HTMLDivElement | null>;
  at: KeyMenuAt;
  binding: string;
  char: string;
  onBind: () => void;
  onClear: () => void;
  onClose: () => void;
}

/**
 * A key's own menu, from a right-click: bind the current character, or
 * clear the key. Each item names the click that does it without the
 * menu. It opens upward from the press, the bar being at the window's
 * foot, and is kept on screen.
 */
function KeyMenu({
  menuRef,
  at,
  binding,
  char,
  onBind,
  onClear,
  onClose,
}: KeyMenuProps): React.ReactElement {
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  const key = HOTKEY_KEYS[at.index]!;

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    setPlace({
      left: Math.max(0, Math.min(at.x, window.innerWidth - menu.offsetWidth)),
      top: Math.max(0, at.y - menu.offsetHeight),
    });
    menu.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [menuRef, at.x, at.y]);

  const choose = (run: () => void) => () => {
    onClose();
    run();
  };

  return (
    <div
      ref={menuRef}
      className="menu hotkey-key-menu"
      role="menu"
      aria-label={key}
      style={{ position: "fixed", ...place }}
    >
      <button
        type="button"
        className="menu-item"
        role="menuitem"
        disabled={binding === char}
        onClick={choose(onBind)}
      >
        <span>Bind “{bindingLabel(char, 3)}”</span>
        <span className="menu-shortcut">Shift-click</span>
      </button>
      <button
        type="button"
        className="menu-item"
        role="menuitem"
        disabled={binding === ""}
        onClick={choose(onClear)}
      >
        <span>Clear {key}</span>
        <span className="menu-shortcut">Alt-click</span>
      </button>
    </div>
  );
}
