import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { APP_MARK, APP_NAME_PLAIN, HOMEPAGE_LABEL, HOMEPAGE_URL } from "@/ui/brand";
import { DELETE_KEY, focusCanvas } from "@/ui/dom";
import { savesInPlace } from "@/ui/files";
import { useEditor, useStore } from "@/ui/hooks";
import { chooseTheme, commandMap, menuStateOf } from "@/ui/useDesktopMenu";
import { accelLabel } from "@/ui/webKeys";
import { type MenuNode, menuTemplate, THEME_COMMAND } from "../../electron/menu";

export interface MenuActions {
  newDocument: () => void;
  open: () => void;
  /** Open in Current Window. Desktop only: in the browser, Open already does it. */
  openHere: () => void;
  openReference: () => void;
  save: () => void;
  saveAs: () => void;
  revert: () => void;
  exportText: (format: "txt" | "ans" | "ans24") => void;
  exportPng: (scale: number) => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  showCanvasSize: () => void;
  /** Convert Default Colors…, which shows where the defaults go first. */
  showConvertDefaults: () => void;
  /** Rename Layer…, which asks for the active layer's new name. */
  renameLayer: () => void;
  /** Rename…, which asks for the document's new name. Browser only. */
  renameDocument: () => void;
  showSettings: () => void;
  showAbout: () => void;
}

/**
 * An item's shortcut as this bar shows it: an accelerator through the
 * browser's key table, which moves the keys a browser keeps, and a bare
 * key as the keyboard prints it.
 */
function shortcutOf(node: MenuNode): string | undefined {
  const accelerator = node.accelerator;
  if (!accelerator) return undefined;
  if (accelerator.startsWith("CmdOrCtrl+")) {
    return accelLabel(accelerator.slice("CmdOrCtrl+".length).replace(/(^|\+)Plus$/, "$1="));
  }
  return accelerator === "Delete" ? DELETE_KEY : accelerator;
}

/** The items of one menu or submenu, from its element, that the keyboard can land on. */
function itemsIn(menu: Element | null | undefined): HTMLElement[] {
  if (!menu) return [];
  return [
    ...menu.querySelectorAll<HTMLElement>(
      ":scope > .menu-item:not(:disabled), :scope > .menu-sub > .menu-item:not(:disabled)",
    ),
  ];
}

/**
 * The program's own menu, first on the bar: About and Settings, under
 * the fish in bold, which a screen reader reads as the name, as the Mac's application menu has them. Settings
 * stays at the foot of Edit and About at the foot of Help as well, where
 * Windows and Linux keep them: the page is read on every desktop, and
 * each kind of user finds the two where their own taught them to look.
 * Both are dialogs with nothing to keep in step. At its foot, a link home
 * to ascii.mozz.us, which the web build lives on, in that site's title
 * type.
 */
const APP_MENU: MenuNode & { label: string; submenu: MenuNode[] } = {
  label: APP_MARK,
  submenu: [
    { label: `About ${APP_NAME_PLAIN}`, command: "showAbout" },
    { type: "separator" },
    { label: "Settings…", accelerator: "CmdOrCtrl+,", command: "settings" },
    { type: "separator" },
    { label: HOMEPAGE_LABEL, href: HOMEPAGE_URL },
  ],
};

/**
 * The browser's menu bar.
 *
 * Drawn from the same template as the native menu (electron/menu.ts),
 * with what a browser cannot do left out, and running the same commands,
 * so the two cannot drift apart. Submenus go one level deep, as the
 * template's do: a menu item with one opens it to the right.
 *
 * The bar stands in for the two rows a desktop supplies and a page does
 * not: the system's menu bar, which names the program, and the window's
 * title bar, which names the document. So it opens with the program's
 * name, as a menu, and carries the document's name in the middle of what
 * the titles leave, with the asterisk the tab title gives unsaved
 * changes. Under it the window is laid out as the desktop's is.
 */
export function MenuBar({ actions }: { actions: MenuActions }): React.ReactElement {
  // Drawn again whenever the editor changes, so ticks and greyed items
  // follow it, as the native menu is rebuilt.
  const { fileName, dirty } = useEditor();
  const store = useStore();
  const [open, setOpen] = useState<string | null>(null);
  /** The submenu open inside the open menu, by its item's label. */
  const [sub, setSub] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  /**
   * The menu that hovering just opened.
   *
   * Moving onto another title while a menu is open opens that one, and the
   * click that carried the pointer there arrives immediately after. Without
   * knowing the hover did it, that click reads as a second click on an open
   * menu and shuts it again -- so clicking straight from File to Edit would
   * leave nothing open.
   */
  const openedByHover = useRef<string | null>(null);
  /**
   * Whether the keyboard is working the menus, and so where the focus
   * goes when one closes: back to its title, for the next key. A menu the
   * pointer opened gives the keyboard back to the canvas instead.
   */
  const byKeyboard = useRef(false);
  /** Which item to focus once the menu or submenu just opened is drawn. */
  const focusOnOpen = useRef<"first" | "last" | null>(null);

  const menus = [
    APP_MENU,
    ...menuTemplate({
      appName: APP_NAME_PLAIN,
      // The Windows and Linux shape: Settings at the foot of Edit and
      // About at the foot of Help. The program's menu is this bar's own.
      isMac: false,
      isDev: false,
      web: true,
      saveInPlace: savesInPlace(),
      state: menuStateOf(store),
    }).filter((menu): menu is MenuNode & { label: string; submenu: MenuNode[] } =>
      Boolean(menu.label && menu.submenu),
    ),
  ];

  const run = (command: string | undefined) => {
    if (!command) return;
    if (command.startsWith(THEME_COMMAND)) chooseTheme(store, command.slice(THEME_COMMAND.length));
    else commandMap(store, actions)[command]?.();
  };

  const titleOf = (name: string) =>
    barRef.current?.querySelector<HTMLElement>(`[data-menu="${name}"]`) ?? null;
  const openMenu = () => barRef.current?.querySelector(".menu[data-level='0']");
  const openSubmenu = () => barRef.current?.querySelector(".menu[data-level='1']");
  const parentOf = (label: string) =>
    openMenu()?.querySelector<HTMLElement>(`.menu-item[data-submenu="${CSS.escape(label)}"]`) ??
    null;

  /** Open a menu from the keyboard, with the focus on its first or last item. */
  const openWithKeys = (name: string, at: "first" | "last" = "first") => {
    byKeyboard.current = true;
    focusOnOpen.current = at;
    openedByHover.current = null;
    setSub(null);
    setOpen(name);
  };

  /** Close the open menu, putting the focus back where the next key should go. */
  const close = () => {
    const was = open;
    openedByHover.current = null;
    setSub(null);
    setOpen(null);
    if (byKeyboard.current && was !== null) titleOf(was)?.focus();
    else if (barRef.current?.contains(document.activeElement)) focusCanvas();
    byKeyboard.current = false;
  };

  /** Close the open submenu, back to the item that opened it. */
  const closeSub = () => {
    const was = sub;
    setSub(null);
    if (was !== null) parentOf(was)?.focus();
  };

  // Once a menu or submenu the keyboard opened is drawn, onto its first
  // or last item.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when either level opens
  useLayoutEffect(() => {
    const at = focusOnOpen.current;
    if (open === null || at === null) return;
    focusOnOpen.current = null;
    const items = itemsIn(sub === null ? openMenu() : openSubmenu());
    (at === "first" ? items[0] : items[items.length - 1])?.focus();
  }, [open, sub]);

  // A click anywhere else, or Escape, closes the open menu. While one is
  // open its keys are the menu's, wherever the focus is: a menu opened by
  // the pointer answers the arrows too, as a system menu does.
  useEffect(() => {
    if (open === null) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && barRef.current?.contains(event.target)) return;
      byKeyboard.current = false;
      setSub(null);
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) return;
      const names = menus.map((menu) => menu.label);
      const at = names.indexOf(open);
      const focusedEl = document.activeElement as HTMLElement | null;
      // The level the keyboard is in: the submenu's when the focus is in it.
      const inSub = Boolean(focusedEl && openSubmenu()?.contains(focusedEl));
      const items = itemsIn(inSub ? openSubmenu() : openMenu());
      const focused = focusedEl ? items.indexOf(focusedEl) : -1;
      const take = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      switch (event.key) {
        case "Escape":
          take();
          if (inSub) closeSub();
          else close();
          return;
        case "ArrowDown":
        case "ArrowUp": {
          take();
          byKeyboard.current = true;
          const way = event.key === "ArrowDown" ? 1 : -1;
          const next =
            focused < 0
              ? way > 0
                ? 0
                : items.length - 1
              : (focused + way + items.length) % items.length;
          items[next]?.focus();
          return;
        }
        case "Home":
        case "End":
          take();
          byKeyboard.current = true;
          items[event.key === "Home" ? 0 : items.length - 1]?.focus();
          return;
        case "ArrowRight": {
          take();
          // Into a submenu from the item that has one.
          const into = focused >= 0 ? items[focused]?.dataset.submenu : undefined;
          if (!inSub && into !== undefined) {
            byKeyboard.current = true;
            focusOnOpen.current = "first";
            setSub(into);
            return;
          }
          const next = names[(at + 1) % names.length]!;
          if (focused >= 0) openWithKeys(next);
          else {
            openedByHover.current = null;
            setSub(null);
            setOpen(next);
            if (byKeyboard.current) titleOf(next)?.focus();
          }
          return;
        }
        case "ArrowLeft": {
          take();
          // Out of a submenu, back to its item.
          if (inSub) {
            closeSub();
            return;
          }
          const next = names[(at - 1 + names.length) % names.length]!;
          // Into the next menu's items if the keyboard was in this one's.
          if (focused >= 0) openWithKeys(next);
          else {
            openedByHover.current = null;
            setSub(null);
            setOpen(next);
            if (byKeyboard.current) titleOf(next)?.focus();
          }
          return;
        }
        case "Tab":
          // Leaves the menu, from its title, so Tab goes on along the bar
          // rather than starting again from the top of the window.
          if (focused >= 0) titleOf(open)?.focus();
          byKeyboard.current = false;
          setSub(null);
          setOpen(null);
          return;
        case "Enter":
        case " ":
          // An item with the focus is pressed by the key; with none, the
          // key is the menu's and does nothing, rather than reach the canvas.
          if (focused < 0) take();
          return;
        default:
          // A typed character does not go on to the canvas under an open menu.
          if ([...event.key].length === 1 && !event.altKey) take();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    // Capture, so the window's own handler never sees a key the menu took.
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", onKey, true);
    };
  });

  /** One menu's items, a separator, a command, a switch or a submenu each. */
  const renderItems = (nodes: readonly MenuNode[], level: 0 | 1) =>
    nodes.map((node, index) => {
      if (node.type === "separator") {
        // Separators carry no label, so position is their identity.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        return <div key={`sep-${index}`} className="menu-separator" />;
      }
      const label = node.label ?? "";
      if (node.submenu && level === 0) {
        const expanded = sub === label;
        return (
          <div key={label} className="menu-sub">
            <button
              type="button"
              className="menu-item"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={expanded}
              data-submenu={label}
              disabled={node.enabled === false || node.submenu.length === 0}
              onClick={(event) => {
                // From Enter or Space, which give a click no count, onto
                // the submenu's first item.
                if (event.detail === 0) {
                  byKeyboard.current = true;
                  focusOnOpen.current = "first";
                }
                setSub(expanded && event.detail !== 0 ? null : label);
              }}
              onPointerEnter={(event) => {
                // A finger enters and clicks in the one tap, and the click
                // would shut what the entering had just opened.
                if (event.pointerType !== "mouse") return;
                setSub(label);
                if (barRef.current?.querySelector(".menu-item:focus")) {
                  event.currentTarget.focus();
                }
              }}
            >
              <span>{label}</span>
            </button>
            {expanded ? (
              <div className="menu menu-submenu" role="menu" data-level="1">
                {renderItems(node.submenu, 1)}
              </div>
            ) : null}
          </div>
        );
      }
      if (node.href) {
        // A link, opened in a new tab so the plate stays open here. Enter
        // on it follows it as a click does.
        return (
          <a
            key={node.href}
            className="menu-item menu-link"
            role="menuitem"
            href={node.href}
            target="_blank"
            rel="noopener"
            onClick={() => close()}
            onPointerEnter={(event) => {
              if (level === 0) setSub(null);
              if (barRef.current?.querySelector(".menu-item:focus")) {
                event.currentTarget.focus();
              }
            }}
          >
            <span>{label}</span>
            <span className="menu-shortcut">↗</span>
          </a>
        );
      }
      const shortcut = shortcutOf(node);
      const role =
        node.type === "checkbox"
          ? "menuitemcheckbox"
          : node.type === "radio"
            ? "menuitemradio"
            : "menuitem";
      return (
        <button
          key={node.command ?? label}
          type="button"
          className="menu-item"
          role={role}
          {...(role === "menuitem"
            ? {}
            : { "aria-checked": node.checked === true, "data-checked": node.checked === true })}
          disabled={node.enabled === false}
          onClick={() => {
            close();
            run(node.command);
          }}
          // With the keyboard in the menu, the pointer moves its
          // highlight, so only ever one item is lit. Onto an item of the
          // menu itself, any submenu open beside it closes.
          onPointerEnter={(event) => {
            if (level === 0) setSub(null);
            if (barRef.current?.querySelector(".menu-item:focus")) {
              event.currentTarget.focus();
            }
          }}
        >
          <span>{label}</span>
          {shortcut ? <span className="menu-shortcut">{shortcut}</span> : null}
        </button>
      );
    });

  return (
    <div className="menubar" ref={barRef}>
      {menus.map((menu) => (
        <div key={menu.label} className="menubar-item">
          <button
            type="button"
            className={menu === APP_MENU ? "menubar-button menubar-name" : "menubar-button"}
            data-menu={menu.label}
            aria-label={menu === APP_MENU ? APP_NAME_PLAIN : undefined}
            aria-expanded={open === menu.label}
            aria-haspopup="menu"
            onClick={(event) => {
              if (openedByHover.current === menu.label) {
                openedByHover.current = null;
                return;
              }
              if (open === menu.label) {
                close();
                return;
              }
              // From Enter or Space, which give a click no count.
              if (event.detail === 0) openWithKeys(menu.label);
              else {
                setSub(null);
                setOpen(menu.label);
              }
            }}
            onKeyDown={(event) => {
              // With nothing open: Down and Up open the menu, Left and
              // Right go along the bar. Once one is open the menu's own
              // keys take over.
              if (open !== null || event.altKey || event.metaKey || event.ctrlKey) return;
              const names = menus.map((entry) => entry.label);
              const at = names.indexOf(menu.label);
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                event.stopPropagation();
                openWithKeys(menu.label, event.key === "ArrowDown" ? "first" : "last");
              } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                const way = event.key === "ArrowRight" ? 1 : -1;
                titleOf(names[(at + way + names.length) % names.length]!)?.focus();
              }
            }}
            onPointerEnter={() => {
              // Once a menu is open, hovering moves between them.
              if (open === null || open === menu.label) return;
              openedByHover.current = menu.label;
              setSub(null);
              setOpen(menu.label);
            }}
            onPointerLeave={() => {
              if (openedByHover.current === menu.label) openedByHover.current = null;
            }}
          >
            {menu.label}
          </button>

          {open === menu.label ? (
            <div className="menu" role="menu" data-level="0">
              {renderItems(menu.submenu, 0)}
            </div>
          ) : null}
        </div>
      ))}
      <div className="menubar-title">
        <span>
          {fileName}
          {dirty ? "*" : ""}
        </span>
      </div>
    </div>
  );
}
