import { useState } from "react";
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
import { useEditor, useStore } from "@/ui/hooks";
import { MORE_ICON, SWATCH_PLUS_ICON } from "@/ui/icons";
import { Panel } from "@/ui/panels/Panel";
import { useRoving } from "@/ui/roving";
import { ThemesWindow } from "@/ui/ThemesWindow";

type Role = "fg" | "bg";

const ROLE_NAME: Record<Role, string> = { fg: "Foreground", bg: "Background" };

/** A row of the Swatches grid. */
const SWATCH_ROW = 8;

/**
 * The palette grid's entries in the order the arrows take them: the
 * sixteen, then Default and Transparent, which sit in a ninth column.
 */
const GRID: readonly ColorRef[] = [
  ...Array.from({ length: PALETTE_SIZE }, (_, i) => i),
  COLOR_DEFAULT,
  COLOR_INHERIT,
];

/** What the colour window has been opened for, or null while it is shut. */
type Picking = { kind: "brush"; role: Role } | { kind: "swatch"; index: number } | null;

/**
 * Which channel a press is for, everywhere in the panel: the left button
 * is the foreground and the right button the background. Shift with the
 * left button is the right button, for a trackpad and for the keyboard.
 */
function roleOf(event: React.MouseEvent): Role {
  return event.type === "contextmenu" || event.shiftKey ? "bg" : "fg";
}

/** Said when a press asks for a transparent foreground, which there is not. */
const TRANSPARENT_FOREGROUND = "Only the background can be transparent";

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
  const [browsing, setBrowsing] = useState(false);

  // The palette grid is one tab stop, entered on the foreground's colour.
  const paletteGroup = useRoving(GRID.length, Math.max(0, GRID.indexOf(brush.fg)));
  // The Swatches too, with the plus while there is room for another.
  const swatchGroup = useRoving(
    swatches.length + (swatches.length < MAX_SWATCHES ? 1 : 0),
    Math.max(0, swatches.indexOf(brush.fg)),
  );

  const status = themeStatus(plate.themeId, plate.palette, defaultColors, prefs.themes);

  const paint = (color: ColorRef, role: Role) =>
    color === COLOR_INHERIT ? TRANSPARENT_SWATCH : resolveColor(color, theme, role, defaultColors);

  /** Put a colour on a channel; a transparent foreground is refused, and says why. */
  const take = (role: Role, color: ColorRef) => {
    if (role === "fg" && color === COLOR_INHERIT) {
      store.setMessage(TRANSPARENT_FOREGROUND);
      return;
    }
    store.setBrushColor(role, color);
  };

  /**
   * What every swatch answers: the left button for the foreground, the
   * right button or Shift for the background, and Shift+Enter for the
   * background from the keyboard, since a click made by Enter may not
   * carry the Shift.
   */
  const press = (color: ColorRef) => ({
    onClick: (event: React.MouseEvent) => {
      take(roleOf(event), color);
    },
    onContextMenu: (event: React.MouseEvent) => {
      event.preventDefault();
      take("bg", color);
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key !== "Enter" || !event.shiftKey) return;
      event.preventDefault();
      take("bg", color);
    },
  });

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

  /** One entry of the palette grid: a slot, Default or Transparent. */
  const gridSwatch = (color: ColorRef, index: number) => {
    let name: string;
    let title: string;
    let face: React.ReactNode = null;
    let style: React.CSSProperties;
    let className = `swatch${marks(color)}`;
    if (isPaletteIndex(color)) {
      name = PALETTE_SLOT_NAMES[color]!;
      title = name;
      style = {
        gridRow: color < 8 ? 1 : 2,
        gridColumn: (color % 8) + 1,
        background: plate.palette[color],
      };
    } else if (color === COLOR_DEFAULT) {
      // The default pair, drawn as both: an A in the ink on the paper.
      name = "Default";
      title = "Default foreground and background";
      face = "A";
      className += " color-default";
      style = {
        gridRow: 1,
        gridColumn: 10,
        background: paint(COLOR_DEFAULT, "bg"),
        color: paint(COLOR_DEFAULT, "fg"),
      };
    } else {
      name = "Transparent";
      title = "Transparent background (right-click)";
      style = { gridRow: 2, gridColumn: 10, background: TRANSPARENT_SWATCH };
    }
    return (
      <button
        key={name}
        type="button"
        {...paletteGroup.item(index)}
        className={className}
        aria-label={`${name}${held(color)}`}
        title={title}
        style={style}
        {...press(color)}
      >
        {face}
      </button>
    );
  };

  /** Rows of eight, one more than the swatches need for the plus, up to the limit. */
  const wells = Math.min(
    MAX_SWATCHES,
    Math.max(SWATCH_ROW, Math.ceil((swatches.length + 1) / SWATCH_ROW) * SWATCH_ROW),
  );

  /** The colour the window opens on: the one being changed, as a colour of its own. */
  const startingColor = (): ColorRef => {
    if (picking?.kind === "swatch") return swatches[picking.index]!;
    const role = picking?.kind === "brush" ? picking.role : "fg";
    const now = brush[role];
    if (isExtendedColor(now)) return now;
    return directFromHex(resolveColor(now, theme, role, defaultColors))!;
  };

  /** What the window is changing, as it looks now. */
  const currentPaint = (): string => {
    if (picking?.kind === "swatch") return extendedHex(swatches[picking.index]!) ?? "";
    const role = picking?.kind === "brush" ? picking.role : "fg";
    return paint(brush[role], role);
  };

  const choose = (color: ColorRef) => {
    if (picking?.kind === "swatch") {
      store.editSwatch(picking.index, color);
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
            className="button-compact"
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
            className="button-compact"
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

      {/*
       * One grid for both channels, under one rule: left button for the
       * foreground, right button for the background. The sixteen, then
       * Default and Transparent in a column of their own. Nothing here
       * changes the theme; the Themes window does that.
       */}
      <div className="panel-rule" />
      <div className="color-grid" {...paletteGroup.group}>
        {GRID.map((color, i) => gridSwatch(color, i))}
      </div>
      <div className="color-hint muted">Click: foreground · Right-click: background</div>

      {/* Colours from outside the palette, kept to hand, under the same rule. */}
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
                {...press(color)}
                onDoubleClick={() => {
                  setPicking({ kind: "swatch", index: i });
                }}
                onKeyDown={(event) => {
                  press(color).onKeyDown(event);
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
        <button
          type="button"
          className="manage-button"
          title="Browse, edit and import themes"
          aria-label="Themes…"
          onClick={() => {
            setBrowsing(true);
          }}
        >
          {MORE_ICON}
        </button>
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
      {browsing ? (
        <ThemesWindow
          onClose={() => {
            setBrowsing(false);
          }}
        />
      ) : null}
    </Panel>
  );
}
