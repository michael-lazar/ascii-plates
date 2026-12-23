/**
 * Replace Default Colors. Out of the Document menu for now, as too fringe
 * to earn its row; the dialog and its command are kept, wired up, so
 * putting the row back in `electron/menu.ts` is all it takes.
 *
 * Shows where each default colour will go before anything changes, and
 * lets either be changed: a row each, the default on the left and a
 * picker on the right holding the sixteen and the Swatches. Each starts
 * on the slot that holds the default exactly, and otherwise on the default
 * itself, which joins the Swatches on Replace so it stays to hand. The
 * dialog opens even with nothing to replace, Replace greyed and a line
 * saying why, so the command never seems to do nothing.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  type ColorRef,
  extendedHex,
  isExtendedColor,
  isPaletteIndex,
  PALETTE_SIZE,
} from "@/core/colors";
import { countDefaultColors, defaultTargets } from "@/core/ops";
import { colorName } from "@/core/themes";
import { useEditor, useStore } from "@/ui/hooks";
import { LEGEND_ARROW_ICON } from "@/ui/icons";
import { Modal } from "@/ui/Modal";
import { arrowsIn } from "@/ui/roving";

type Role = "fg" | "bg";

const ROLE_NAME: Record<Role, string> = { fg: "Foreground", bg: "Background" };

const SWATCH = "[data-replace-swatch]";

export function ReplaceDefaultsDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  const { plate } = useEditor();
  const store = useStore();
  const counts = useMemo(() => countDefaultColors(plate), [plate]);
  const [to, setTo] = useState(() => defaultTargets(plate));
  const [open, setOpen] = useState<Role | null>(null);
  const nothing = counts.fg === 0 && counts.bg === 0;

  const hexOf = (color: ColorRef): string =>
    isPaletteIndex(color) ? plate.palette[color]! : (extendedHex(color) ?? "");

  const submit = () => {
    if (nothing) return;
    store.replaceDefaultColors(to);
    onClose();
  };

  const row = (role: Role) => {
    const color = to[role];
    const none = counts[role] === 0;
    return (
      <div className="replace-row" key={role}>
        <span className="replace-label">{ROLE_NAME[role]}</span>
        <span
          className="replace-from"
          title={`Default ${role === "fg" ? "foreground" : "background"}`}
          style={{ background: extendedHex(plate.defaultColors[role]) ?? undefined }}
        />
        <span className="replace-arrow">{LEGEND_ARROW_ICON}</span>
        <div className="replace-to">
          <button
            type="button"
            className="replace-combo"
            disabled={none}
            aria-haspopup="true"
            aria-expanded={open === role}
            aria-label={`${ROLE_NAME[role]} becomes ${colorName(color)}`}
            onClick={() => {
              setOpen(open === role ? null : role);
            }}
          >
            <span className="replace-combo-swatch" style={{ background: hexOf(color) }} />
            <span
              className={isExtendedColor(color) ? "replace-combo-name mono" : "replace-combo-name"}
            >
              {colorName(color)}
            </span>
          </button>
          {open === role ? (
            <ReplacePicker
              chosen={color}
              start={defaultTargets(plate)[role]}
              palette={plate.palette}
              swatches={plate.swatches}
              onPick={(picked) => {
                setTo({ ...to, [role]: picked });
                setOpen(null);
              }}
              onClose={() => {
                setOpen(null);
              }}
            />
          ) : null}
        </div>
        <span className={none ? "replace-count muted" : "replace-count"}>
          {counts[role].toLocaleString("en-US")} {counts[role] === 1 ? "cell" : "cells"}
        </span>
      </div>
    );
  };

  return (
    <Modal
      title="Replace Default Colors"
      className="replace-defaults"
      onClose={onClose}
      onSubmit={submit}
    >
      <p className="modal-note">
        Replace the default foreground and background colors with another color from the theme, or a
        default swatch.
      </p>
      <fieldset className="replace-colors">
        <legend>Colors</legend>
        {row("fg")}
        {row("bg")}
      </fieldset>
      {nothing ? <p className="hint">No cells are currently using the default colors.</p> : null}
      <div className="row modal-actions">
        {/* biome-ignore lint/a11y/noAutofocus: Replace is the default, and Undo takes it back */}
        <button type="submit" className="grow" disabled={nothing} autoFocus={!nothing}>
          Replace
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface ReplacePickerProps {
  chosen: ColorRef;
  /** What the row started on: a colour outside the Swatches is shown at their end. */
  start: ColorRef;
  palette: readonly string[];
  swatches: readonly ColorRef[];
  onPick: (color: ColorRef) => void;
  onClose: () => void;
}

/**
 * The sixteen and the Swatches, down from a row's colour. The focus
 * starts on the chosen one.
 */
function ReplacePicker({
  chosen,
  start,
  palette,
  swatches,
  onPick,
  onClose,
}: ReplacePickerProps): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const kept =
    isExtendedColor(start) && !swatches.includes(start) ? [...swatches, start] : swatches;

  /** Give the focus back to the row's colour, which the picker came down from. */
  const backToRow = () => {
    ref.current?.parentElement?.querySelector<HTMLElement>(".replace-combo")?.focus();
  };

  // Fixed under its row, since the dialog's body would clip it. Placed
  // before it is painted, and before the focus goes into it.
  useLayoutEffect(() => {
    const popup = ref.current;
    const row = popup?.parentElement?.getBoundingClientRect();
    if (!popup || !row) return;
    popup.style.left = `${row.left}px`;
    popup.style.top = `${row.bottom + 1}px`;
  }, []);

  useEffect(() => {
    const popup = ref.current;
    popup?.querySelector<HTMLElement>(`${SWATCH}[aria-pressed="true"]`)?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // The row's own button closes it with its click.
      if (popup?.contains(target) || popup?.parentElement?.contains(target)) return;
      close.current();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);

  const swatch = (color: ColorRef, hex: string) => (
    <button
      key={color}
      type="button"
      data-replace-swatch=""
      className="swatch"
      aria-pressed={chosen === color}
      aria-label={colorName(color)}
      title={colorName(color)}
      style={{ background: hex }}
      onClick={() => {
        backToRow();
        onPick(color);
      }}
    />
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the arrows and Escape for the swatches in it
    <div
      ref={ref}
      className="menu replace-picker"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          backToRow();
          onClose();
          return;
        }
        arrowsIn(event, SWATCH);
      }}
    >
      <div className="replace-picker-heading">Palette</div>
      <div className="swatch-well replace-picker-well">
        {palette.slice(0, PALETTE_SIZE).map((hex, slot) => swatch(slot, hex))}
      </div>
      {kept.length > 0 ? (
        <>
          <div className="replace-picker-heading">Swatches</div>
          <div className="swatch-well replace-picker-well">
            {kept.map((color) => swatch(color, extendedHex(color) ?? ""))}
          </div>
        </>
      ) : null}
    </div>
  );
}
