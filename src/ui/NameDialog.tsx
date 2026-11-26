/**
 * A dialog that asks what to call something: a hotkey set being made,
 * copied or renamed, or a layer renamed from the menu bar.
 */

import { useId, useState } from "react";
import { Modal } from "@/ui/Modal";

interface NameDialogProps {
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

export function NameDialog({
  title,
  action,
  initialName,
  note,
  onSubmit,
  onClose,
}: NameDialogProps): React.ReactElement {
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
