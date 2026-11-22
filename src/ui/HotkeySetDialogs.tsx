/**
 * The questions the hotkey set's Manage menu asks: what to call a set
 * being made, copied or renamed, whether a built-in one's edits are to be
 * dropped, and whether a saved one is really to go. As the Theme row's
 * dialogs, so the two lists are looked after alike.
 */

import { useId, useState } from "react";
import { useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

interface HotkeySetNameDialogProps {
  /** The dialog's title, which also names it to a screen reader. */
  title: string;
  /** The submit button's label. */
  action: string;
  initialName: string;
  /** What the dialog does besides naming, when that needs saying. */
  note?: string;
  /** Act on the name. False leaves the dialog up, the reason in the status bar. */
  onSubmit: (name: string) => boolean;
  onClose: () => void;
}

export function HotkeySetNameDialog({
  title,
  action,
  initialName,
  note,
  onSubmit,
  onClose,
}: HotkeySetNameDialogProps): React.ReactElement {
  const [name, setName] = useState(initialName);
  const nameId = useId();

  return (
    <Modal
      title={title}
      onClose={onClose}
      onSubmit={() => {
        if (onSubmit(name)) onClose();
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
      {note ? <p className="muted modal-note">{note}</p> : null}
      <div className="row modal-actions">
        <button type="submit" className="grow" disabled={name.trim() === ""}>
          {action}
        </button>
        <button type="button" className="grow" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

interface DeleteHotkeySetDialogProps {
  setId: string;
  name: string;
  onClose: () => void;
}

export function DeleteHotkeySetDialog({
  setId,
  name,
  onClose,
}: DeleteHotkeySetDialogProps): React.ReactElement {
  const store = useStore();

  return (
    <Modal
      title="Delete Hotkey Set"
      onClose={onClose}
      onSubmit={() => {
        store.deleteHotkeySet(setId);
        onClose();
      }}
    >
      <p className="modal-note">
        Delete the hotkey set {"“"}
        {name}
        {"”"}? The keys go back to the default set.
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

interface ResetHotkeySetDialogProps {
  setId: string;
  name: string;
  onClose: () => void;
}

/** Put a built-in set's keys back as they ship, once confirmed: the keys bound since are lost. */
export function ResetHotkeySetDialog({
  setId,
  name,
  onClose,
}: ResetHotkeySetDialogProps): React.ReactElement {
  const store = useStore();

  return (
    <Modal
      title="Reset Hotkey Set"
      onClose={onClose}
      onSubmit={() => {
        store.resetHotkeySet(setId);
        onClose();
      }}
    >
      <p className="modal-note">
        Put the keys of {"“"}
        {name}
        {"”"} back as they ship? The keys you bound in it are lost. To keep them, duplicate the set
        first.
      </p>
      <div className="row modal-actions">
        <button type="submit" className="grow">
          Reset
        </button>
        {/* biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the hand */}
        <button type="button" className="grow" autoFocus onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
