/**
 * The questions the hotkey set's Manage menu asks besides a name (which
 * `NameDialog` asks): whether a built-in one's edits are to be dropped,
 * and whether a saved one is really to go. As the Theme row's dialogs, so
 * the two lists are looked after alike.
 */

import { useStore } from "@/ui/hooks";
import { Modal } from "@/ui/Modal";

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
        {"”"}? This can’t be undone.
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
        Reset the hotkey set {"“"}
        {name}
        {"”"} back to its original state? Your changes will be lost.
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
