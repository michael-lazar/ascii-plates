import { useState } from "react";
import {
  COLOR_DEFAULT,
  COLOR_INHERIT,
  type ColorRef,
  directFromHex,
  extendedHex,
  isExtendedColor,
  resolveColor,
} from "@/core/colors";
import { MAX_RECENT_COLORS, plateTheme } from "@/core/plate";
import {
  colorName,
  isBuiltInTheme,
  PALETTE_SLOT_NAMES,
  THEMES,
  themeLabel,
  themeName,
  themeStatus,
} from "@/core/themes";
import { ColorDialog } from "@/ui/ColorDialog";
import { useEditor, useStore } from "@/ui/hooks";
import { SWAP_ICON } from "@/ui/icons";
import { Panel } from "@/ui/panels/Panel";
import { DeleteThemeDialog, SaveThemeDialog } from "@/ui/ThemeDialogs";

type Role = "fg" | "bg";

const ROLE_NAME: Record<Role, string> = { fg: "Foreground", bg: "Background" };

const CHECKER = "repeating-linear-gradient(45deg, #fff 0 3px, #bbb 3px 6px)";

/** What the colour window has been opened for, or null while it is shut. */
type Picking = { kind: "brush"; role: Role } | { kind: "slot"; slot: number } | null;

/**
 * Which channel a press is for.
 *
 * The one rule of the panel: the left button is the foreground and the
 * right button the background, on every swatch alike. Shift with the
 * left button is the right button, for a trackpad and for the keyboard.
 * There is no switch to be in the wrong position of.
 */
function roleOf(event: React.MouseEvent): Role {
  return event.type === "contextmenu" || event.shiftKey ? "bg" : "fg";
}

export function ColorPanel(): React.ReactElement {
  const { plate, brush, prefs } = useEditor();
  const store = useStore();
  const theme = plateTheme(plate);
  const { ground } = plate;
  const [picking, setPicking] = useState<Picking>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const status = themeStatus(plate.themeId, plate.palette, prefs.themes);
  const saved = prefs.themes.some((entry) => entry.id === plate.themeId);

  /** A swatch says in its name which channels are on it, as its corners do. */
  const held = (color: ColorRef): string => {
    const fg = brush.fg === color;
    const bg = brush.bg === color;
    if (fg && bg) return ", foreground and background";
    if (fg) return ", foreground";
    return bg ? ", background" : "";
  };

  const marks = (color: ColorRef): string =>
    `${brush.fg === color ? " is-fg" : ""}${brush.bg === color ? " is-bg" : ""}`;

  /** The two presses every swatch answers, as props. */
  const press = (act: (role: Role) => void) => ({
    onClick: (event: React.MouseEvent) => {
      act(roleOf(event));
    },
    onContextMenu: (event: React.MouseEvent) => {
      event.preventDefault();
      act("bg");
    },
  });

  const colorSwatch = (color: ColorRef, name: string, onDoubleClick?: () => void) => (
    <button
      key={color}
      type="button"
      className={`swatch${marks(color)}`}
      aria-label={`${name}${held(color)}`}
      title={name}
      style={{ background: resolveColor(color, theme, "fg", ground) }}
      onDoubleClick={onDoubleClick}
      {...press((role) => {
        store.setBrushColor(role, color);
      })}
    />
  );

  const chip = (role: Role) => (
    <button
      type="button"
      className={`color-chip-${role}`}
      aria-label={`${ROLE_NAME[role]} color`}
      title={`${ROLE_NAME[role]}: ${colorName(brush[role])}. Click for any color`}
      style={{
        background:
          role === "bg" && brush.bg === COLOR_INHERIT
            ? CHECKER
            : resolveColor(brush[role], theme, role, ground),
      }}
      onClick={() => {
        setPicking({ kind: "brush", role });
      }}
    />
  );

  /** The colour the window opens on: the one in hand, as a colour of its own. */
  const startingColor = (): ColorRef => {
    if (picking?.kind === "slot") return directFromHex(plate.palette[picking.slot]!)!;
    const role = picking?.kind === "brush" ? picking.role : "fg";
    const current = brush[role];
    if (isExtendedColor(current)) return current;
    return directFromHex(resolveColor(current, theme, role, ground))!;
  };

  const choose = (color: ColorRef) => {
    if (picking?.kind === "slot") {
      store.setPaletteColor(picking.slot, extendedHex(color)!);
    } else if (picking?.kind === "brush") {
      store.setBrushColor(picking.role, color);
      store.noteColorUsed(color);
    }
    setPicking(null);
  };

  const recent = plate.recentColors;

  return (
    <Panel id="colors" title="Colors">
      <div className="row color-current">
        <div className="color-chips">
          {chip("fg")}
          {chip("bg")}
          <button
            type="button"
            className="color-swap"
            aria-label="Swap"
            title="Swap foreground and background"
            onClick={() => {
              store.swapBrushColors();
            }}
          >
            {SWAP_ICON}
          </button>
        </div>
        {/*
         * What each channel holds, by name. The chips show it, but a
         * colour from outside the palette is on no swatch below, and its
         * value is the only other way to know which one it is.
         */}
        <dl className="color-readout grow">
          <dt>Fg</dt>
          <dd className="mono">{colorName(brush.fg)}</dd>
          <dt>Bg</dt>
          <dd className="mono">{colorName(brush.bg)}</dd>
        </dl>
      </div>

      {/*
       * The palette, and beside it the two colours that are not in it.
       * They are swatches like the rest and answer the same two presses,
       * rather than buttons with a channel of their own to keep track of.
       */}
      <div className="swatch-block">
        <div className="palette">
          {PALETTE_SLOT_NAMES.map((name, slot) =>
            colorSwatch(slot, name, () => {
              setPicking({ kind: "slot", slot });
            }),
          )}
        </div>
        <div className="swatch-side">
          {/*
           * Default is a different colour for each channel, so it is
           * drawn as both: a letter in the ground's ink on its paper.
           */}
          <button
            type="button"
            className={`swatch swatch-glyph${marks(COLOR_DEFAULT)}`}
            aria-label={`Default${held(COLOR_DEFAULT)}`}
            title="Default: the ground's color"
            style={{
              background: resolveColor(COLOR_DEFAULT, theme, "bg", ground),
              color: resolveColor(COLOR_DEFAULT, theme, "fg", ground),
            }}
            {...press((role) => {
              store.setBrushColor(role, COLOR_DEFAULT);
            })}
          >
            A
          </button>
          {/*
           * Only a background can be transparent, so only the press that
           * means background does anything here. The left button does
           * nothing rather than something else: the rule stays the rule.
           */}
          <button
            type="button"
            className={`swatch${brush.bg === COLOR_INHERIT ? " is-bg" : ""}`}
            aria-label={`Transparent${brush.bg === COLOR_INHERIT ? ", background" : ""}`}
            title="Transparent: background only (right-click)"
            style={{ backgroundImage: CHECKER }}
            {...press((role) => {
              if (role === "bg") store.setBrushColor("bg", COLOR_INHERIT);
            })}
          />
        </div>
      </div>

      {/*
       * The colours lately picked from outside the palette. The row is
       * there while it is empty, so the panel does not change height the
       * first time the dropper lands on such a colour, and so the plus
       * has somewhere to be before there is one.
       */}
      <div className="swatch-heading muted">Recent</div>
      <div className="swatch-block">
        <div className="palette">
          {Array.from({ length: MAX_RECENT_COLORS }, (_, i) => {
            const color = recent[i];
            return color === undefined ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: an empty well is its position
              <span key={`empty-${i}`} className="swatch swatch-empty" />
            ) : (
              colorSwatch(color, colorName(color))
            );
          })}
        </div>
        <div className="swatch-side">
          <button
            type="button"
            className="swatch-plus"
            aria-label="Other color"
            title="Other color… (right-click for the background)"
            {...press((role) => {
              setPicking({ kind: "brush", role });
            })}
          >
            +
          </button>
        </div>
      </div>
      <div className="color-hint">Click: foreground · Right-click: background</div>

      <div className="panel-rule" />
      <div className="row">
        <span className="row-label">Theme</span>
        <select
          className="grow"
          aria-label="Theme"
          value={plate.themeId}
          onChange={(event) => {
            store.setTheme(event.target.value);
          }}
        >
          {[...THEMES, ...prefs.themes].map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.id === plate.themeId
                ? themeLabel(entry.id, plate.palette, prefs.themes)
                : entry.name}
            </option>
          ))}
          {/* A theme this machine does not have still has to be what is shown. */}
          {status === "unsaved" ? (
            <option value={plate.themeId}>
              {themeLabel(plate.themeId, plate.palette, prefs.themes)}
            </option>
          ) : null}
        </select>
      </div>
      <div className="row">
        <span className="row-label" />
        <button
          type="button"
          className="grow"
          disabled={status === "clean"}
          title="Save these colors as a theme"
          onClick={() => {
            setSaving(true);
          }}
        >
          Save…
        </button>
        <button
          type="button"
          className="grow"
          disabled={status !== "modified"}
          title="Put the theme's colors back"
          onClick={() => {
            store.revertPalette();
          }}
        >
          Revert
        </button>
        <button
          type="button"
          className="grow"
          disabled={!saved}
          title="Delete this saved theme"
          onClick={() => {
            setDeleting(true);
          }}
        >
          Delete
        </button>
      </div>

      {picking ? (
        <ColorDialog
          title={
            picking.kind === "slot"
              ? `Slot ${picking.slot}: ${PALETTE_SLOT_NAMES[picking.slot]}`
              : `${ROLE_NAME[picking.role]} Color`
          }
          initial={startingColor()}
          onChoose={choose}
          onClose={() => {
            setPicking(null);
          }}
        />
      ) : null}
      {saving ? (
        <SaveThemeDialog
          initialName={isBuiltInTheme(plate.themeId) ? "" : themeName(plate.themeId)}
          onClose={() => {
            setSaving(false);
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
