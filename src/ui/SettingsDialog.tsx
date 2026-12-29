/**
 * Settings, from the application menu on a Mac and the foot of Edit
 * elsewhere, on Cmd+, or Ctrl+,.
 *
 * Two tabs, as a property sheet of the period has them. New Documents
 * holds what a new plate starts with: the fields a .plate file saves for
 * the sheet itself, laid out as the Document and Frame panels lay them
 * out, under the same names and tooltips. Changing them never touches a document
 * already open. General holds the few settings that are the app's own
 * and reach every window at once.
 *
 * Nothing is kept until OK. Each tab's Restore defaults puts that tab back
 * the way the app came, and is greyed out while it already is.
 */

import { useEffect, useId, useRef, useState } from "react";
import { BORDER_NONE_ID, BORDER_STYLES } from "@/core/border";
import {
  BUILT_IN_DEFAULTS,
  cloneDefaults,
  MAX_HEIGHT,
  MAX_WIDTH,
  MIN_DIMENSION,
  maxHeightFor,
  maxWidthFor,
  type NewDocumentDefaults,
} from "@/core/plate";
import { DEFAULT_THEME_ID, findTheme, THEMES } from "@/core/themes";
import {
  DEFAULT_FONT,
  type FontSpec,
  familyLabel,
  isGenericFamily,
  MAX_FONT_SIZE,
  MAX_LETTER_SPACING,
  MAX_LINE_HEIGHT,
  MIN_FONT_SIZE,
  MIN_LETTER_SPACING,
  MIN_LINE_HEIGHT,
} from "@/render/metrics";
import type { Backdrop, CursorStyle } from "@/render/renderer";
import { defaultPreferences } from "@/state/persistence";
import type { AppearanceSetting } from "@/state/types";
import { useEditor, useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";
import { NumberField } from "@/ui/NumberField";
import { type TabEntry, TabStrip, tabSheetProps } from "@/ui/TabStrip";
import {
  hostAgentBridge,
  hostReopenDocuments,
  setHostAgentBridge,
  setHostReopenDocuments,
} from "@/ui/useDesktopMenu";
import { useSystemFonts } from "@/ui/useSystemFonts";

type Tab = "new" | "general";

const TABS: readonly TabEntry<Tab>[] = [
  { id: "new", label: "New Documents" },
  { id: "general", label: "General" },
];

/** The Text tool's cursors, worded as the View menu has them. */
const CURSORS: readonly { id: CursorStyle; label: string; title: string }[] = [
  {
    id: "underline",
    label: "Underline",
    title: "Draw a line under the cursor cell",
  },
  {
    id: "blinking-underline",
    label: "Blinking underline",
    title: "Draw a blinking line under the cursor cell",
  },
  {
    id: "block",
    label: "Blinking block",
    title: "Blink the whole cursor cell",
  },
  {
    id: "outline",
    label: "Dotted outline",
    title: "Draw a dotted outline around the cursor cell",
  },
];

/**
 * What can be behind the canvas, each with the line said under the
 * dropdown while it is chosen: closed, a dropdown shows only its value,
 * and Match appearance does not say which grey that comes to.
 */
const BACKDROP_CHOICES: readonly { id: Backdrop; label: string; hint: string }[] = [
  {
    id: "appearance",
    label: "Match appearance",
    hint: "Dark in the dark appearance and light in the light one.",
  },
  {
    id: "paper",
    label: "Match canvas",
    hint: "Dark behind a dark canvas and light behind a light one.",
  },
  { id: "dark", label: "Dark", hint: "Always draws a dark backdrop." },
  { id: "light", label: "Light", hint: "Always draws a light backdrop." },
];

/** The window's light or dark chrome, or the system's. */
const APPEARANCE_CHOICES: readonly { id: AppearanceSetting; label: string }[] = [
  { id: "system", label: "Match system" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

/** What the dialog holds until OK. */
interface Draft {
  newDocument: NewDocumentDefaults;
  cursorStyle: CursorStyle;
  animateBlink: boolean;
  appearance: AppearanceSetting;
  backdrop: Backdrop;
  collapseSidebar: boolean;
  /** Null until a pen has touched the canvas, shown unticked. */
  penOnly: boolean | null;
  /** Null in the browser, which has no session to reopen, and until the host has said. */
  reopen: boolean | null;
  /** Allow control from other programs. Null in the browser, and until the host has said. */
  agent: boolean | null;
}

/** How the General tab came, from the defaults the preferences start with. */
const BUILT_IN_GENERAL = (() => {
  const prefs = defaultPreferences();
  return {
    cursorStyle: prefs.cursorStyle,
    animateBlink: prefs.animateBlink,
    appearance: prefs.appearance,
    backdrop: prefs.backdrop,
    collapseSidebar: prefs.collapseSidebar,
    penOnly: prefs.penOnly,
    reopen: true,
    agent: false,
  };
})();

function sameFont(a: FontSpec, b: FontSpec): boolean {
  return (
    a.family === b.family &&
    a.size === b.size &&
    a.letterSpacing === b.letterSpacing &&
    a.lineHeight === b.lineHeight &&
    a.ambiguousWidth === b.ambiguousWidth &&
    a.blocks === b.blocks
  );
}

function sameDefaults(a: NewDocumentDefaults, b: NewDocumentDefaults): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    sameFont(a.font, b.font) &&
    a.themeId === b.themeId &&
    a.frame.enabled === b.frame.enabled &&
    a.frame.masked === b.frame.masked &&
    a.frame.border === b.frame.border &&
    a.frame.inset.x === b.frame.inset.x &&
    a.frame.inset.y === b.frame.inset.y
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  const { prefs, monospaceFamily } = useEditor();
  const store = useStore();
  const [tab, setTab] = useState<Tab>("new");
  const [draft, setDraft] = useState<Draft>(() => {
    const newDocument = cloneDefaults(prefs.newDocument);
    // A saved theme deleted since shows as the one a new plate falls back to.
    if (!findTheme(newDocument.themeId, prefs.themes)) newDocument.themeId = DEFAULT_THEME_ID;
    return {
      newDocument,
      cursorStyle: prefs.cursorStyle,
      animateBlink: prefs.animateBlink,
      appearance: prefs.appearance,
      backdrop: prefs.backdrop,
      collapseSidebar: prefs.collapseSidebar,
      penOnly: prefs.penOnly,
      reopen: null,
      agent: null,
    };
  });
  // The draft as of the last change, for OK. A number field commits on
  // Enter, and the same Enter submits the form before React has drawn
  // the dialog again, so state read then would miss what was just typed.
  const latest = useRef(draft);
  const tabIds = useId();

  const update = (patch: Partial<Draft>) => {
    latest.current = { ...latest.current, ...patch };
    setDraft(latest.current);
  };
  const updateDefaults = (patch: Partial<NewDocumentDefaults>) => {
    update({ newDocument: { ...latest.current.newDocument, ...patch } });
  };
  const updateFont = (patch: Partial<FontSpec>) => {
    updateDefaults({ font: { ...latest.current.newDocument.font, ...patch } });
  };
  const updateFrame = (patch: Partial<NewDocumentDefaults["frame"]>) => {
    updateDefaults({ frame: { ...latest.current.newDocument.frame, ...patch } });
  };

  // The one setting the host keeps rather than the page: it has to be
  // known before any page has loaded.
  useEffect(() => {
    let cancelled = false;
    void hostReopenDocuments()?.then((reopen) => {
      if (cancelled) return;
      latest.current = { ...latest.current, reopen };
      setDraft(latest.current);
    });
    void hostAgentBridge()?.then((agent) => {
      if (cancelled) return;
      latest.current = { ...latest.current, agent };
      setDraft(latest.current);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = () => {
    const {
      newDocument,
      cursorStyle,
      animateBlink,
      appearance,
      backdrop,
      collapseSidebar,
      penOnly,
      reopen,
      agent,
    } = latest.current;
    store.applySettings({
      newDocument,
      cursorStyle,
      animateBlink,
      appearance,
      backdrop,
      collapseSidebar,
      penOnly,
    });
    if (reopen !== null) setHostReopenDocuments(reopen);
    if (agent !== null) setHostAgentBridge(agent);
    onClose();
  };

  const isBuiltIn =
    tab === "new"
      ? sameDefaults(draft.newDocument, BUILT_IN_DEFAULTS)
      : draft.cursorStyle === BUILT_IN_GENERAL.cursorStyle &&
        draft.animateBlink === BUILT_IN_GENERAL.animateBlink &&
        draft.appearance === BUILT_IN_GENERAL.appearance &&
        draft.backdrop === BUILT_IN_GENERAL.backdrop &&
        draft.collapseSidebar === BUILT_IN_GENERAL.collapseSidebar &&
        draft.penOnly === BUILT_IN_GENERAL.penOnly &&
        (draft.reopen === null || draft.reopen === BUILT_IN_GENERAL.reopen) &&
        (draft.agent === null || draft.agent === BUILT_IN_GENERAL.agent);

  const restore = () => {
    if (tab === "new") {
      update({ newDocument: cloneDefaults(BUILT_IN_DEFAULTS) });
    } else {
      update({
        cursorStyle: BUILT_IN_GENERAL.cursorStyle,
        animateBlink: BUILT_IN_GENERAL.animateBlink,
        appearance: BUILT_IN_GENERAL.appearance,
        backdrop: BUILT_IN_GENERAL.backdrop,
        collapseSidebar: BUILT_IN_GENERAL.collapseSidebar,
        penOnly: BUILT_IN_GENERAL.penOnly,
        reopen: latest.current.reopen === null ? null : BUILT_IN_GENERAL.reopen,
        agent: latest.current.agent === null ? null : BUILT_IN_GENERAL.agent,
      });
    }
  };

  return (
    <Modal
      title="Settings"
      className="modal-settings"
      bodyClassName="settings"
      onClose={onClose}
      onSubmit={submit}
    >
      <TabStrip tabs={TABS} selected={tab} onSelect={setTab} label="Settings" idPrefix={tabIds} />
      <div className="tab-body" {...tabSheetProps(tabIds, tab)}>
        {tab === "new" ? (
          <NewDocumentsTab
            defaults={draft.newDocument}
            monospaceFamily={monospaceFamily}
            updateDefaults={updateDefaults}
            updateFont={updateFont}
            updateFrame={updateFrame}
          />
        ) : (
          <GeneralTab draft={draft} update={update} />
        )}
        <div className="settings-foot">
          <button
            type="button"
            title="Reset this tab to the default settings"
            disabled={isBuiltIn}
            onClick={restore}
          >
            Restore defaults
          </button>
        </div>
      </div>
      <div className="row modal-actions modal-actions-end">
        <button type="submit">OK</button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface NewDocumentsTabProps {
  defaults: NewDocumentDefaults;
  monospaceFamily: string | null;
  updateDefaults: (patch: Partial<NewDocumentDefaults>) => void;
  updateFont: (patch: Partial<FontSpec>) => void;
  updateFrame: (patch: Partial<NewDocumentDefaults["frame"]>) => void;
}

/** The Document and Frame panels' settings, for a document not made yet. */
function NewDocumentsTab({
  defaults,
  monospaceFamily,
  updateDefaults,
  updateFont,
  updateFrame,
}: NewDocumentsTabProps): React.ReactElement {
  const { prefs } = useEditor();
  const { families, status } = useSystemFonts();
  const { font, frame } = defaults;
  // The machine's own monospaced face is kept as the keyword rather than
  // its name, so the default follows whichever face that is on the next
  // computer. It heads the list, then any family the default names that
  // this machine does not have, then the installed ones.
  const generic = isGenericFamily(font.family);
  const installed = families.filter((family) => family !== monospaceFamily);
  const missing = !generic && status === "ready" && !families.includes(font.family);
  const showOwn = !generic && (status !== "ready" || missing);
  const customThemes = prefs.themes;

  return (
    <div className="settings-columns">
      <div className="settings-column">
        <fieldset>
          <legend>Canvas</legend>
          <div className="row">
            <span className="row-label">Width</span>
            <NumberField
              integer
              label="Width"
              min={MIN_DIMENSION}
              max={maxWidthFor(defaults.height)}
              value={defaults.width}
              onCommit={(width) => {
                updateDefaults({ width });
              }}
            />
            <span className="muted">columns</span>
          </div>
          <div className="row">
            <span className="row-label">Height</span>
            <NumberField
              integer
              label="Height"
              min={MIN_DIMENSION}
              max={maxHeightFor(defaults.width)}
              value={defaults.height}
              onCommit={(height) => {
                updateDefaults({ height });
              }}
            />
            <span className="muted">rows</span>
          </div>
        </fieldset>

        <fieldset>
          <legend>Font</legend>
          <div className="row">
            <select
              className="grow"
              aria-label="Font family"
              value={generic ? DEFAULT_FONT.family : font.family}
              onChange={(event) => {
                updateFont({ family: event.target.value });
              }}
            >
              <option value={DEFAULT_FONT.family}>
                {monospaceFamily ?? familyLabel(DEFAULT_FONT.family)} (system)
              </option>
              {showOwn ? (
                <option value={font.family}>
                  {missing ? `${font.family} (not installed)` : font.family}
                </option>
              ) : null}
              {installed.map((family) => (
                <option key={family} value={family}>
                  {family}
                </option>
              ))}
              {status === "loading" ? <option disabled>Loading…</option> : null}
            </select>
          </div>
          <div className="row">
            <span className="row-label row-label-wide">Font size</span>
            <NumberField
              label="Font size"
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              value={font.size}
              onCommit={(size) => {
                updateFont({ size });
              }}
            />
          </div>
          <div className="row">
            <span className="row-label row-label-wide">Letter spacing</span>
            <NumberField
              label="Letter spacing"
              step={0.5}
              min={MIN_LETTER_SPACING}
              max={MAX_LETTER_SPACING}
              value={font.letterSpacing}
              title="Add width to every cell"
              onCommit={(letterSpacing) => {
                updateFont({ letterSpacing });
              }}
            />
          </div>
          <div className="row">
            <span className="row-label row-label-wide">Line height</span>
            <NumberField
              label="Line height"
              step={0.05}
              min={MIN_LINE_HEIGHT}
              max={MAX_LINE_HEIGHT}
              value={font.lineHeight}
              title="Set the cell height as a multiple of the font size"
              onCommit={(lineHeight) => {
                updateFont({ lineHeight });
              }}
            />
          </div>
          <div className="row">
            <span className="row-label row-label-wide">Ambiguous width</span>
            <select
              className="grow"
              aria-label="Ambiguous width"
              title="Treat ambiguous Unicode characters as 1 or 2 cells wide"
              value={font.ambiguousWidth}
              onChange={(event) => {
                updateFont({ ambiguousWidth: event.target.value === "2" ? 2 : 1 });
              }}
            >
              <option value={1}>Narrow (1 cell)</option>
              <option value={2}>Wide (2 cells)</option>
            </select>
          </div>
          <div className="row">
            <span className="row-label row-label-wide">Block drawing</span>
            <select
              className="grow"
              aria-label="Block drawing"
              title="Draw box-drawing, block, braille and mosaic characters so they connect cleanly across cells"
              value={font.blocks}
              onChange={(event) => {
                updateFont({ blocks: event.target.value === "font" ? "font" : "app" });
              }}
            >
              <option value="app">Override Font</option>
              <option value="font">Use Font Glyphs</option>
            </select>
          </div>
        </fieldset>
      </div>

      <div className="settings-column">
        <fieldset>
          <legend>Colors</legend>
          <div className="row">
            <span className="row-label">Theme</span>
            <select
              className="grow"
              aria-label="Theme"
              value={defaults.themeId}
              onChange={(event) => {
                updateDefaults({ themeId: event.target.value });
              }}
            >
              <optgroup label="Built-in">
                {THEMES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </optgroup>
              {customThemes.length > 0 ? (
                <optgroup label="Saved">
                  {customThemes.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>
        </fieldset>

        <fieldset>
          <legend>Frame</legend>
          <div className="row">
            <label title="Frame the canvas">
              <input
                type="checkbox"
                checked={frame.enabled}
                onChange={(event) => {
                  updateFrame({ enabled: event.target.checked });
                }}
              />
              Use frame
            </label>
          </div>
          <fieldset className="frame-settings" disabled={!frame.enabled}>
            <div className="row">
              <span className="row-label">Border</span>
              <select
                className="grow"
                aria-label="Border style"
                value={frame.border}
                onChange={(event) => {
                  updateFrame({ border: event.target.value });
                }}
              >
                <option value={BORDER_NONE_ID}>None</option>
                {BORDER_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.name} {style.topLeft}
                    {style.top}
                    {style.topRight}
                  </option>
                ))}
              </select>
            </div>
            <div className="row">
              <span className="row-label">Margin</span>
              <NumberField
                min={0}
                max={MAX_WIDTH}
                value={frame.inset.x}
                integer
                className="field-short"
                label="Margin columns"
                title="Set the left and right margin (columns)"
                onCommit={(x) => {
                  updateFrame({ inset: { ...frame.inset, x } });
                }}
              />
              <span className="muted">cols</span>
              <NumberField
                min={0}
                max={MAX_HEIGHT}
                value={frame.inset.y}
                integer
                className="field-short field-next-pair"
                label="Margin rows"
                title="Set the top and bottom margin (rows)"
                onCommit={(y) => {
                  updateFrame({ inset: { ...frame.inset, y } });
                }}
              />
              <span className="muted">rows</span>
            </div>
            <div className="row">
              <label>
                <input
                  type="checkbox"
                  checked={frame.masked}
                  onChange={(event) => {
                    updateFrame({ masked: event.target.checked });
                  }}
                />
                Hide art on the border and margin
              </label>
            </div>
          </fieldset>
        </fieldset>
      </div>
    </div>
  );
}

/** The app's own settings, which reach every window at once. */
function GeneralTab({
  draft,
  update,
}: {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
}): React.ReactElement {
  const hintId = useId();
  return (
    <div className="settings-columns">
      {/* Appearance first, then Backdrop, which can follow it. */}
      <div className="settings-column">
        <fieldset>
          <legend>Appearance</legend>
          <div className="row">
            <select
              className="grow"
              aria-label="Appearance"
              value={draft.appearance}
              onChange={(event) => {
                update({ appearance: event.target.value as AppearanceSetting });
              }}
            >
              {APPEARANCE_CHOICES.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        <fieldset>
          <legend>Backdrop</legend>
          <div className="row">
            <select
              className="grow"
              aria-label="Backdrop"
              aria-describedby={`${hintId}-backdrop`}
              value={draft.backdrop}
              onChange={(event) => {
                update({ backdrop: event.target.value as Backdrop });
              }}
            >
              {BACKDROP_CHOICES.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
          <div id={`${hintId}-backdrop`} className="hint settings-hint">
            {BACKDROP_CHOICES.find((choice) => choice.id === draft.backdrop)?.hint}
          </div>
        </fieldset>

        <fieldset>
          <legend>Text cursor</legend>
          <div className="row">
            <select
              className="grow"
              aria-label="Text cursor"
              title={CURSORS.find((cursor) => cursor.id === draft.cursorStyle)?.title}
              value={draft.cursorStyle}
              onChange={(event) => {
                update({ cursorStyle: event.target.value as CursorStyle });
              }}
            >
              {CURSORS.map((cursor) => (
                <option key={cursor.id} value={cursor.id} title={cursor.title}>
                  {cursor.label}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        <fieldset>
          <legend>Blinking</legend>
          <div className="row">
            <label title="Make blinking text blink on the canvas and in the preview">
              <input
                type="checkbox"
                checked={draft.animateBlink}
                onChange={(event) => {
                  update({ animateBlink: event.target.checked });
                }}
              />
              Animate blinking
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Touch</legend>
          <div className="row">
            <label title="Draw with a stylus and use fingers for panning">
              <input
                type="checkbox"
                checked={draft.penOnly === true}
                onChange={(event) => {
                  update({ penOnly: event.target.checked });
                }}
              />
              Pan with one finger
            </label>
          </div>
        </fieldset>
      </div>

      <div className="settings-column">
        <fieldset>
          <legend>Startup</legend>
          <div className="row">
            <label title="Open new windows with the sidebar collapsed">
              <input
                type="checkbox"
                checked={draft.collapseSidebar}
                onChange={(event) => {
                  update({ collapseSidebar: event.target.checked });
                }}
              />
              Collapse the sidebar
            </label>
          </div>
          {/* Desktop only: the browser has no session to reopen. */}
          {draft.reopen !== null ? (
            <div className="row">
              <label title="Open the documents that were open when you last quit">
                <input
                  type="checkbox"
                  checked={draft.reopen}
                  onChange={(event) => {
                    update({ reopen: event.target.checked });
                  }}
                />
                Reopen documents from last session
              </label>
            </div>
          ) : null}
        </fieldset>

        {/* Desktop only: the bridge is a socket the app listens on. */}
        {draft.agent !== null ? (
          <fieldset>
            <legend>Automation</legend>
            <div className="row">
              <label title="Let the plates command read and change the open documents">
                <input
                  type="checkbox"
                  checked={draft.agent}
                  onChange={(event) => {
                    update({ agent: event.target.checked });
                  }}
                />
                Allow control from other programs
              </label>
            </div>
          </fieldset>
        ) : null}
      </div>
    </div>
  );
}
