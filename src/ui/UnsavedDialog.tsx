/**
 * The browser's unsaved-changes question.
 *
 * The desktop asks in the native alert, through the host. The browser has
 * no such alert to borrow, so the app mounts this dialog and registers it
 * as the asker; `confirmDiscard` in files.ts puts the question to whichever
 * is there. Same words as the native alert, so the two builds ask the same
 * question.
 */

import { useEffect, useState } from "react";
import { Modal } from "@/ui/Modal";

/** What to do with unsaved changes before something replaces them. */
export type SaveChoice = "save" | "discard" | "cancel";

type Asker = (fileName: string) => Promise<SaveChoice>;

let asker: Asker | null = null;

/**
 * Ask in the app's own dialog. With nothing mounted to ask in, the answer
 * is Cancel: nothing is thrown away without someone having said so.
 */
export function askInBrowser(fileName: string): Promise<SaveChoice> {
  return asker ? asker(fileName) : Promise.resolve("cancel");
}

interface Pending {
  fileName: string;
  answer: (choice: SaveChoice) => void;
}

/** Register the dialog as the asker, and render it while a question is open. */
export function useUnsavedDialog(): React.ReactElement | null {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let open = false;
    asker = (fileName) => {
      // One question at a time. A second, arriving while the first is
      // still on screen, is turned away rather than stacked behind it.
      if (open) return Promise.resolve("cancel");
      open = true;
      return new Promise((resolve) => {
        setPending({
          fileName,
          answer: (choice) => {
            open = false;
            setPending(null);
            resolve(choice);
          },
        });
      });
    };
    return () => {
      asker = null;
    };
  }, []);

  return pending ? <UnsavedDialog fileName={pending.fileName} onAnswer={pending.answer} /> : null;
}

interface UnsavedDialogProps {
  fileName: string;
  onAnswer: (choice: SaveChoice) => void;
}

/** Save, Don't save or Cancel. Escape and the backdrop are Cancel. */
function UnsavedDialog({ fileName, onAnswer }: UnsavedDialogProps): React.ReactElement {
  return (
    <Modal
      title="Unsaved Changes"
      onClose={() => {
        onAnswer("cancel");
      }}
      onSubmit={() => {
        onAnswer("save");
      }}
    >
      <p className="modal-note">
        Do you want to save the changes you made to “{fileName}”? Your changes will be lost if you
        don't save them.
      </p>
      <div className="row modal-actions">
        {/* biome-ignore lint/a11y/noAutofocus: Save is the default, as in the native alert */}
        <button type="submit" className="grow" autoFocus>
          Save
        </button>
        <button
          type="button"
          className="grow"
          onClick={() => {
            onAnswer("discard");
          }}
        >
          Don't save
        </button>
        <button
          type="button"
          className="grow"
          onClick={() => {
            onAnswer("cancel");
          }}
        >
          Cancel
        </button>
      </div>
    </Modal>
  );
}
