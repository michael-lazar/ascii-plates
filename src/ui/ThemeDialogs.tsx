/**
 * The questions the Theme menu asks: what to call a new theme, what to
 * rename a saved one to, and whether a saved one is really to go. As the
 * hotkey set's dialogs, so the two lists are looked after alike. And the
 * one that brings a theme in from a Windows Terminal color scheme.
 */

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  readThemeFile,
  type ThemeProblem,
  type ThemeRead,
  windowsTerminalScheme,
} from "@/core/themeFiles";
import { PALETTE_SLOT_NAMES, themeName } from "@/core/themes";
import { useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

interface SaveThemeDialogProps {
  /** What the field starts as. */
  initialName: string;
  onClose: () => void;
}

export function SaveThemeDialog({
  initialName,
  onClose,
}: SaveThemeDialogProps): React.ReactElement {
  const store = useStore();
  const [name, setName] = useState(initialName);
  const nameId = useId();

  return (
    <Modal
      title="Save as New Theme"
      onClose={onClose}
      onSubmit={() => {
        // A refused name leaves the dialog up, with the reason in the
        // status bar, so it can be changed rather than typed again.
        if (store.saveTheme(name)) onClose();
      }}
    >
      <div className="row">
        <label className="row-label" htmlFor={nameId}>
          Name
        </label>
        <input
          id={nameId}
          type="text"
          className="grow"
          value={name}
          // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this name
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>
      <p className="muted modal-note">The current colors will be saved as a new theme.</p>
      <div className="row modal-actions">
        <button type="submit" className="grow" disabled={name.trim() === ""}>
          Save
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface RenameThemeDialogProps {
  themeId: string;
  /** The theme's name now, which the field starts as. */
  name: string;
  onClose: () => void;
}

export function RenameThemeDialog({
  themeId,
  name: initialName,
  onClose,
}: RenameThemeDialogProps): React.ReactElement {
  const store = useStore();
  const [name, setName] = useState(initialName);
  const nameId = useId();

  return (
    <Modal
      title="Rename Theme"
      onClose={onClose}
      onSubmit={() => {
        // As Save: a refused name leaves the dialog up, the reason in the
        // status bar.
        if (store.renameTheme(themeId, name)) onClose();
      }}
    >
      <div className="row">
        <label className="row-label" htmlFor={nameId}>
          Name
        </label>
        <input
          id={nameId}
          type="text"
          className="grow"
          value={name}
          // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this name
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>
      <div className="row modal-actions">
        <button type="submit" className="grow" disabled={name.trim() === ""}>
          Rename
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface DeleteThemeDialogProps {
  themeId: string;
  name: string;
  onClose: () => void;
}

export function DeleteThemeDialog({
  themeId,
  name,
  onClose,
}: DeleteThemeDialogProps): React.ReactElement {
  const store = useStore();

  return (
    <Modal
      title="Delete Theme"
      onClose={onClose}
      onSubmit={() => {
        store.deleteTheme(themeId);
        onClose();
      }}
    >
      <p className="modal-note">
        Delete the theme {"\u201c"}
        {name}
        {"\u201d"}? This can’t be undone. This document will switch to the default theme.
      </p>
      <div className="row modal-actions">
        <button type="submit" className="grow">
          Delete
        </button>
        {/* biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the hand */}
        <button type="button" className="grow" autoFocus onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

/** Larger than any theme file; anything bigger is not one. */
const MAX_THEME_FILE = 1024 * 1024;

/** The name a theme gets when neither it nor its file says one. */
const UNNAMED_THEME = "Imported Theme";

/** Where the text being read came from, for what a problem says. */
type Source = { kind: "paste" } | { kind: "file"; name: string };

/** What a slot is called in a message: its name, or the foreground or background. */
function slotLabel(slot: number | "foreground" | "background"): string {
  return typeof slot === "number" ? PALETTE_SLOT_NAMES[slot]! : `the ${slot}`;
}

/** What to say about a theme that did not read. */
function problemMessage(problem: ThemeProblem, source: Source): string {
  switch (problem.kind) {
    case "missing":
      return `There is no color for ${PALETTE_SLOT_NAMES[problem.slot]} (${problem.key}).`;
    case "badColor":
      return `Could not read “${problem.value}” as the color for ${slotLabel(problem.slot)}.`;
    case "unreadable":
      return source.kind === "file"
        ? `Could not read ${source.name}. Choose a theme file.`
        : "Could not read this as a theme.";
  }
}

/** A file's name without its extension: dracula.json as dracula. */
function fileStem(name: string): string {
  return name.replace(/\.[^.]*$/, "").trim();
}

interface ImportThemeDialogProps {
  onClose: () => void;
}

/**
 * Bring a theme in from a Windows Terminal color scheme: chosen, dropped
 * on the dialog, or pasted. What was read shows as it is read, the sixteen and
 * the default colours, so a wrong one is seen before it is saved. The
 * name is the theme's own, or the file's, until it is typed over.
 *
 * It opens on the document's own colours written as a scheme, which shows
 * what one looks like, selected so a paste replaces it. There is nothing
 * to import until it is replaced or changed.
 */
export function ImportThemeDialog({ onClose }: ImportThemeDialogProps): React.ReactElement {
  const store = useStore();
  const [current] = useState(() => {
    const { plate } = store.getState();
    return windowsTerminalScheme(themeName(plate.themeId), plate.palette, plate.defaultColors);
  });
  const [text, setText] = useState(current);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [source, setSource] = useState<Source>({ kind: "paste" });
  // A chosen file that is not text, or too large to be a theme.
  const [refused, setRefused] = useState<string | null>(null);
  const [typedName, setTypedName] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const nameId = useId();

  const read: ThemeRead | null = useMemo(
    () => (text.trim() === "" ? null : readThemeFile(text)),
    [text],
  );
  const scheme = read?.ok ? read.scheme : null;
  const suggestedName = scheme
    ? scheme.name || (source.kind === "file" ? fileStem(source.name) : "") || UNNAMED_THEME
    : "";
  const name = typedName ?? suggestedName;

  // Before the dialog's own focus, which leaves a field that already has it.
  useEffect(() => {
    textRef.current?.focus();
    textRef.current?.select();
  }, []);

  /** Take a file's text, or null for one that is not text or too large to be a theme. */
  const takeText = (fileName: string, contents: string | null) => {
    // A file chosen afresh names the theme afresh.
    setTypedName(null);
    setSource({ kind: "file", name: fileName });
    if (contents === null || contents.includes("\u0000")) {
      setText("");
      setRefused(`Could not read ${fileName}. Choose a theme file.`);
      return;
    }
    setRefused(null);
    setText(contents);
  };

  const takeFile = async (file: File) => {
    takeText(file.name, file.size > MAX_THEME_FILE ? null : await file.text());
  };

  /**
   * The system's Open dialog on the desktop, which can name the file type;
   * the browser's file chooser elsewhere.
   */
  const chooseFile = () => {
    const desktop = typeof window !== "undefined" ? window.asciiPlates : undefined;
    if (!desktop) {
      fileInput.current?.click();
      return;
    }
    void desktop.chooseTheme().then((picked) => {
      if (picked) takeText(picked.name, picked.contents);
    });
  };

  let status: React.ReactNode;
  if (refused) {
    status = <p className="modal-note import-theme-problem">{refused}</p>;
  } else if (!read) {
    status = null;
  } else if (!read.ok) {
    status = (
      <p className="modal-note import-theme-problem">{problemMessage(read.problem, source)}</p>
    );
  } else {
    status = (
      <>
        {/* biome-ignore lint/a11y/useSemanticElements: colour samples, not a set of form controls */}
        <div className="import-theme-preview" role="group" aria-label="Preview">
          <div className="import-theme-palette">
            {read.scheme.palette.map((hex, slot) => (
              <span
                key={PALETTE_SLOT_NAMES[slot]}
                className="import-theme-swatch"
                role="img"
                aria-label={PALETTE_SLOT_NAMES[slot]}
                title={PALETTE_SLOT_NAMES[slot]}
                style={{ background: hex }}
              />
            ))}
          </div>
          <span
            className="import-theme-default"
            role="img"
            aria-label="Default colors"
            title="Default colors"
            style={{ color: read.scheme.foreground, background: read.scheme.background }}
          >
            Aa
          </span>
        </div>
        <div className="row">
          <label className="row-label" htmlFor={nameId}>
            Name
          </label>
          <input
            id={nameId}
            type="text"
            className="grow"
            value={name}
            onChange={(event) => {
              setTypedName(event.target.value);
            }}
          />
        </div>
      </>
    );
  }

  return (
    <Modal
      title="Import Theme"
      className="modal-import-theme"
      onClose={onClose}
      onSubmit={() => {
        // A refused name leaves the dialog up, the reason in the status bar.
        if (scheme && store.importTheme(name, scheme)) onClose();
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a drop target for a theme file */}
      <div
        className="import-theme"
        // A file dropped here is the theme, not a document to open: kept
        // from the window's own drop, which would open it as one.
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onDrop={(event) => {
          const file = event.dataTransfer.files[0];
          if (!file) return;
          event.preventDefault();
          event.stopPropagation();
          void takeFile(file);
        }}
      >
        <div className="row">
          <button type="button" onClick={chooseFile}>
            Choose File…
          </button>
          <span className="import-theme-file muted">
            {source.kind === "file"
              ? source.name
              : "Or paste a Windows Terminal color scheme below."}
          </span>
          <input
            ref={fileInput}
            type="file"
            accept=".json"
            hidden
            tabIndex={-1}
            aria-hidden="true"
            data-testid="theme-file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void takeFile(file);
            }}
          />
        </div>
        <textarea
          ref={textRef}
          className="import-theme-text"
          aria-label="Theme text"
          placeholder="Or paste a theme here"
          rows={10}
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSource({ kind: "paste" });
            setRefused(null);
          }}
        />
        {/* As tall as the preview and the name, so the dialog keeps its size as the text reads or not. */}
        <div className="import-theme-status">{status}</div>
        <div className="row modal-actions">
          <button
            type="submit"
            className="grow"
            disabled={!scheme || text === current || name.trim() === ""}
          >
            Import
          </button>
          <button type="button" className="grow" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
