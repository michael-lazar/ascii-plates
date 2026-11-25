import { useCallback, useRef, useState } from "react";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  directFromHex,
  extendedHex,
  isExtendedColor,
  isPaletteIndex,
  PALETTE_SIZE,
  resolveColor,
} from "@/core/colors";
import { MAX_SWATCHES, plateTheme } from "@/core/plate";
import {
  colorName,
  PALETTE_SLOT_NAMES,
  THEMES,
  themeLabel,
  themeName,
  themeStatus,
} from "@/core/themes";
import { ColorDialog } from "@/ui/ColorDialog";
import { TRANSPARENT_SWATCH } from "@/ui/checker";
import { CLICK_FOCUS_ATTR } from "@/ui/dom";
import { exportTheme } from "@/ui/files";
import { useEditor, useStore } from "@/ui/hooks";
import { SWATCH_PLUS_ICON } from "@/ui/icons";
import { ManageMenu } from "@/ui/ManageMenu";
import { PaletteMenu } from "@/ui/PaletteMenu";
import { Panel } from "@/ui/panels/Panel";
import { type Roving, useRoving } from "@/ui/roving";
import {
  DeleteThemeDialog,
  ImportThemeDialog,
  RenameThemeDialog,
  SaveThemeDialog,
} from "@/ui/ThemeDialogs";
import { ThemesWindow } from "@/ui/ThemesWindow";

type Role = "fg" | "bg";

const ROLE_NAME: Record<Role, string> = { fg: "Foreground", bg: "Background" };

/** A row of the Swatches grid. */
const SWATCH_ROW = 8;

/** What the colour window has been opened for, or null while it is shut. */
type Picking =
  | { kind: "brush"; role: Role }
  | { kind: "slot"; slot: number }
  | { kind: "swatch"; index: number }
  | { kind: "default"; role: Role }
  | null;

/**
 * Which channel a press on a swatch is for.
 *
 * Only the Swatches grid needs asking: it is one set for both channels,
 * where the palette has a set each. The left button is the foreground and
 * the right button the background; Shift with the left button is the
 * right button, for a trackpad and for the keyboard.
 */
function roleOf(event: React.MouseEvent): Role {
  return event.type === "contextmenu" || event.shiftKey ? "bg" : "fg";
}

/** The list's tooltip for a theme that is not as saved. */
function themeStatusLabel(name: string, status: "modified" | "unsaved"): string {
  return status === "modified" ? `${name} (modified)` : `${name} (not saved)`;
}

export function ColorPanel(): React.ReactElement {
  const { plate, brush, prefs } = useEditor();
  const store = useStore();
  const theme = plateTheme(plate);
  const { defaultColors, swatches } = plate;
  const [picking, setPicking] = useState<Picking>(null);
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  // Which channel's Default is having its slot chosen, or null.
  const [changing, setChanging] = useState<Role | null>(null);
  const fgDefaultRef = useRef<HTMLButtonElement>(null);
  const bgDefaultRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => {
    setChanging(null);
  }, []);

  // Each channel is one tab stop, its sixteen and its Default (and the
  // background's Transparent), entered on the one the brush is on.
  const channelStop = (color: ColorRef) => {
    if (isPaletteIndex(color)) return color;
    if (color === COLOR_DEFAULT) return PALETTE_SIZE;
    return color === COLOR_INHERIT ? PALETTE_SIZE + 1 : 0;
  };
  const fgGroup = useRoving(PALETTE_SIZE + 1, channelStop(brush.fg));
  const bgGroup = useRoving(PALETTE_SIZE + 2, channelStop(brush.bg));
  // The Swatches too, with the plus while there is room for another.
  const swatchGroup = useRoving(
    swatches.length + (swatches.length < MAX_SWATCHES ? 1 : 0),
    Math.max(0, swatches.indexOf(brush.fg)),
  );

  const status = themeStatus(plate.themeId, plate.palette, defaultColors, prefs.themes);
  const saved = prefs.themes.some((entry) => entry.id === plate.themeId);

  const paint = (color: ColorRef, role: Role) =>
    color === COLOR_INHERIT ? TRANSPARENT_SWATCH : resolveColor(color, theme, role, defaultColors);

  const chip = (role: Role) => (
    <button
      type="button"
      className={`color-chip-${role}`}
      aria-label={`${ROLE_NAME[role]} color`}
      title={`${ROLE_NAME[role]}: click for any color`}
      style={{ background: paint(brush[role], role) }}
      onClick={() => {
        setPicking({ kind: "brush", role });
      }}
    />
  );

  /** One channel's sixteen: a click sets that channel, a double-click edits the slot. */
  const palette = (role: Role, group: Roving) => (
    <div className="palette grow">
      {PALETTE_SLOT_NAMES.map((name, slot) => (
        <button
          key={name}
          type="button"
          {...group.item(slot)}
          className="swatch"
          aria-pressed={brush[role] === slot}
          aria-label={`${ROLE_NAME[role]} ${name}`}
          title={`${name} (double-click to edit)`}
          style={{ background: plate.palette[slot] }}
          onClick={() => {
            store.setBrushColor(role, slot);
          }}
          onDoubleClick={() => {
            setPicking({ kind: "slot", slot });
          }}
        />
      ))}
    </div>
  );

  /**
   * Default, under its channel's sixteen: pressed like a swatch, and
   * double-clicked like one to change what it is. What it is is usually a
   * palette slot, so the menu that opens is the palette, with a way on to
   * the colour window for anything else.
   */
  const defaultSwatch = (role: Role, group: Roving) => {
    const anchor = role === "fg" ? fgDefaultRef : bgDefaultRef;
    return (
      <div className="color-special-cell">
        <button
          type="button"
          {...group.item(PALETTE_SIZE)}
          ref={anchor}
          className="color-special"
          aria-pressed={brush[role] === COLOR_DEFAULT}
          aria-label={`${ROLE_NAME[role]} Default`}
          aria-haspopup="true"
          aria-expanded={changing === role}
          title={`Default: ${colorName(defaultColors[role])} (double-click to change)`}
          onClick={() => {
            store.setBrushColor(role, COLOR_DEFAULT);
          }}
          onDoubleClick={() => {
            setChanging(role);
          }}
          // There is no double-click from the keyboard; Alt+Down opens a
          // menu here as it opens a select.
          onKeyDown={(event) => {
            if (!event.altKey || event.key !== "ArrowDown") return;
            event.preventDefault();
            setChanging(role);
          }}
        >
          <span
            className="color-special-swatch"
            style={{ background: paint(COLOR_DEFAULT, role) }}
          />
          <span className="color-special-name">Default</span>
        </button>
        {changing === role ? (
          <PaletteMenu
            label={`Default ${ROLE_NAME[role].toLowerCase()}`}
            value={defaultColors[role]}
            palette={plate.palette}
            anchor={anchor}
            onChoose={(color) => {
              store.setDefaultColor(role, color);
            }}
            onMore={() => {
              setChanging(null);
              setPicking({ kind: "default", role });
            }}
            onClose={closeMenu}
          />
        ) : null}
      </div>
    );
  };

  /** Which channels a swatch holds, in its name as in its corners. */
  const held = (color: ColorRef): string => {
    const fg = brush.fg === color;
    const bg = brush.bg === color;
    if (fg && bg) return ", foreground and background";
    if (fg) return ", foreground";
    return bg ? ", background" : "";
  };

  const marks = (color: ColorRef): string =>
    `${brush.fg === color ? " is-fg" : ""}${brush.bg === color ? " is-bg" : ""}`;

  /** Rows of eight, one more than the swatches need for the plus, up to the limit. */
  const wells = Math.min(
    MAX_SWATCHES,
    Math.max(SWATCH_ROW, Math.ceil((swatches.length + 1) / SWATCH_ROW) * SWATCH_ROW),
  );

  /** The colour the window opens on: the one being changed, as a colour of its own. */
  const startingColor = (): ColorRef => {
    if (picking?.kind === "slot") return directFromHex(plate.palette[picking.slot]!)!;
    if (picking?.kind === "swatch") return swatches[picking.index]!;
    const role = picking?.kind === "brush" || picking?.kind === "default" ? picking.role : "fg";
    const now = picking?.kind === "default" ? defaultColors[role] : brush[role];
    if (isExtendedColor(now)) return now;
    return directFromHex(resolveColor(now, theme, role, defaultColors))!;
  };

  /** What the window is changing, as it looks now. */
  const currentPaint = (): string => {
    if (picking?.kind === "slot") return plate.palette[picking.slot]!;
    if (picking?.kind === "swatch") return extendedHex(swatches[picking.index]!) ?? "";
    if (picking?.kind === "default") return paint(COLOR_DEFAULT, picking.role);
    const role = picking?.kind === "brush" ? picking.role : "fg";
    return paint(brush[role], role);
  };

  const choose = (color: ColorRef) => {
    if (picking?.kind === "slot") {
      store.setPaletteColor(picking.slot, extendedHex(color)!);
    } else if (picking?.kind === "swatch") {
      store.editSwatch(picking.index, color);
    } else if (picking?.kind === "default") {
      store.setDefaultColor(picking.role, color);
    } else if (picking?.kind === "brush") {
      store.setBrushColor(picking.role, color);
      store.addSwatch(color);
    }
    setPicking(null);
  };

  const customThemes = [...prefs.themes];
  const currentName = themeName(plate.themeId);
  /*
   * A theme this machine does not have (deleted since, or saved on
   * another machine) has no entry in the list to mark, so it is shown on
   * its own at the top. A modified theme is marked in its own entry.
   */
  const unsaved = status === "unsaved";
  const currentLabel = themeLabel(plate.themeId, plate.palette, defaultColors, prefs.themes);

  return (
    <Panel id="colors" title="Colors">
      <div className="row color-current">
        <div className="color-chips">
          {chip("fg")}
          {chip("bg")}
        </div>
        <dl className="color-readout grow">
          <dt title="Foreground">Fg:</dt>
          <dd className={isExtendedColor(brush.fg) ? "mono" : undefined}>{colorName(brush.fg)}</dd>
          <dt title="Background">Bg:</dt>
          <dd className={isExtendedColor(brush.bg) ? "mono" : undefined}>{colorName(brush.bg)}</dd>
        </dl>
        <div className="stack color-current-actions">
          {/*
           * Not with a transparent background: the foreground cannot be
           * transparent, so the swap would have to change a colour, and
           * swapping back would not undo it.
           */}
          <button
            type="button"
            disabled={brush.bg === COLOR_INHERIT}
            title={
              brush.bg === COLOR_INHERIT
                ? "Cannot swap, because the foreground cannot be transparent"
                : "Swap foreground and background (X)"
            }
            onClick={() => {
              store.swapBrushColors();
            }}
          >
            Swap
          </button>
          <button
            type="button"
            disabled={brush.fg === COLOR_DEFAULT && brush.bg === COLOR_INHERIT}
            title="Default on Transparent (D)"
            onClick={() => {
              store.resetBrushColors();
            }}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="panel-rule" />
      <div className="color-channel" {...fgGroup.group}>
        <div className="row">
          <span className="color-section">Fg</span>
          {palette("fg", fgGroup)}
        </div>
        <div className="row">
          <span className="color-section" />
          <div className="palette grow">{defaultSwatch("fg", fgGroup)}</div>
        </div>
      </div>

      <div className="color-channel" {...bgGroup.group}>
        <div className="row color-section-gap">
          <span className="color-section">Bg</span>
          {palette("bg", bgGroup)}
        </div>
        <div className="row">
          <span className="color-section" />
          <div className="palette grow">
            {defaultSwatch("bg", bgGroup)}
            <div className="color-special-cell">
              <button
                type="button"
                {...bgGroup.item(PALETTE_SIZE + 1)}
                className="color-special"
                aria-pressed={brush.bg === COLOR_INHERIT}
                title="Make the background transparent"
                onClick={() => {
                  store.setBrushColor("bg", COLOR_INHERIT);
                }}
              >
                <span className="color-special-swatch" style={{ background: TRANSPARENT_SWATCH }} />
                <span className="color-special-name">Transparent</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/*
       * Colours from outside the palette, kept to hand. Here one set
       * serves both channels, so the press says which: left for the
       * foreground, right for the background, as the hint says.
       */}
      <div className="panel-rule" />
      <div className="swatch-heading">
        <span>Swatches</span>
        <span className="muted">
          {swatches.length} of {MAX_SWATCHES}
        </span>
      </div>
      {/* Delete removes the focused swatch, so a click leaves it focused. */}
      <div className="palette" {...swatchGroup.group} {...{ [CLICK_FOCUS_ATTR]: "" }}>
        {Array.from({ length: wells }, (_, i) => {
          const color = swatches[i];
          if (color !== undefined) {
            const name = colorName(color);
            return (
              <button
                key={color}
                type="button"
                {...swatchGroup.item(i)}
                className={`swatch${marks(color)}`}
                aria-label={`${name}${held(color)}`}
                title={`${name} (double-click to edit)`}
                style={{ background: extendedHex(color) ?? undefined }}
                onClick={(event) => {
                  store.setBrushColor(roleOf(event), color);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  store.setBrushColor("bg", color);
                }}
                onDoubleClick={() => {
                  setPicking({ kind: "swatch", index: i });
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Delete" && event.key !== "Backspace") return;
                  event.preventDefault();
                  // Not the window's handler too, which would clear cells.
                  event.stopPropagation();
                  // Focus moves to the swatch that takes this one's place.
                  const grid = event.currentTarget.parentElement;
                  store.deleteSwatch(i);
                  requestAnimationFrame(() => {
                    const next = grid?.querySelectorAll<HTMLElement>("button")[i];
                    next?.focus();
                  });
                }}
              />
            );
          }
          if (i === swatches.length) {
            return (
              <button
                key="add"
                type="button"
                {...swatchGroup.item(i)}
                className="swatch swatch-add"
                aria-label="Add a color"
                title="Add a color…"
                // For the foreground, always: the plus adds a colour, and
                // the new swatch can be right-clicked for the background.
                onClick={() => {
                  setPicking({ kind: "brush", role: "fg" });
                }}
              >
                {SWATCH_PLUS_ICON}
              </button>
            );
          }
          // A well with nothing in it yet. Not a button: there is nothing to press.
          // biome-ignore lint/suspicious/noArrayIndexKey: an empty well is its position
          return <span key={`empty-${i}`} className="swatch swatch-empty" />;
        })}
      </div>
      <div className="color-hint muted">Click: foreground · Right-click: background</div>

      <div className="panel-rule" />
      <div className="row">
        <span className="row-label">Theme</span>
        <select
          className="grow"
          aria-label="Theme"
          title={status === "clean" ? undefined : themeStatusLabel(currentName, status)}
          value={plate.themeId}
          onChange={(event) => {
            store.setTheme(event.target.value);
          }}
        >
          {/* First, so the select shows it. */}
          {unsaved ? <option value={plate.themeId}>{currentLabel}</option> : null}
          {/*
           * The built-in themes, then your own, each under its own heading.
           * The Saved heading only appears once there is something under it.
           */}
          <optgroup label="Built-in">
            {THEMES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.id === plate.themeId ? currentLabel : entry.name}
              </option>
            ))}
          </optgroup>
          {customThemes.length > 0 ? (
            <optgroup label="Saved">
              {customThemes.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.id === plate.themeId ? currentLabel : entry.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        <ManageMenu
          label="Manage themes"
          title="Manage themes"
          opens="down"
          items={[
            {
              label: "Themes…",
              onSelect: () => {
                setBrowsing(true);
              },
            },
            "separator",
            {
              label: "Save Theme Changes",
              disabled: !(saved && status === "modified"),
              onSelect: () => {
                store.saveThemeChanges();
              },
            },
            {
              label: "Save as New Theme…",
              onSelect: () => {
                setSaving(true);
              },
            },
            {
              label: "Rename Theme…",
              disabled: !saved,
              onSelect: () => {
                setRenaming(true);
              },
            },
            "separator",
            {
              label: "Import Theme…",
              onSelect: () => {
                setImporting(true);
              },
            },
            {
              label: "Export Theme…",
              onSelect: () => {
                void exportTheme(store);
              },
            },
            "separator",
            {
              label: "Reset Theme",
              disabled: status !== "modified",
              onSelect: () => {
                store.resetTheme();
              },
            },
            {
              label: "Delete Theme…",
              disabled: !saved,
              onSelect: () => {
                setDeleting(true);
              },
            },
          ]}
        />
      </div>

      {picking ? (
        <ColorDialog
          initial={startingColor()}
          current={currentPaint()}
          onChoose={choose}
          onClose={() => {
            setPicking(null);
          }}
          onDelete={
            picking.kind === "swatch"
              ? () => {
                  store.deleteSwatch(picking.index);
                  setPicking(null);
                }
              : undefined
          }
        />
      ) : null}
      {saving ? (
        <SaveThemeDialog
          initialName={unsaved ? currentName : `${currentName} copy`}
          onClose={() => {
            setSaving(false);
          }}
        />
      ) : null}
      {renaming ? (
        <RenameThemeDialog
          themeId={plate.themeId}
          name={themeName(plate.themeId)}
          onClose={() => {
            setRenaming(false);
          }}
        />
      ) : null}
      {browsing ? (
        <ThemesWindow
          onClose={() => {
            setBrowsing(false);
          }}
        />
      ) : null}
      {importing ? (
        <ImportThemeDialog
          onClose={() => {
            setImporting(false);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteThemeDialog
          themeId={plate.themeId}
          name={themeName(plate.themeId)}
          onClose={() => {
            setDeleting(false);
          }}
        />
      ) : null}
    </Panel>
  );
}
