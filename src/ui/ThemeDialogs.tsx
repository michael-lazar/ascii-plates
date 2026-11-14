/**
 * The questions the Theme rows ask: what to call a theme being saved,
 * what to rename a saved one to, and whether a saved one is really to go.
 */

import { useId, useState } from "react";
import { useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

interface SaveThemeDialogProps {
  /** What the field starts as: the theme's own name, when it is a saved one. */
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
      title="Save Theme"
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
      <p className="muted modal-note">
        Saves the sixteen colors and the two default colors. A theme already saved under this name
        is replaced.
      </p>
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
        {"\u201d"}? This plate goes back to the default theme; other plates that use it keep their
        colors.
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
