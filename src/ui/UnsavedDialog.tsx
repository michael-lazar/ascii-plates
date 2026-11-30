/**
 * The browser's unsaved-changes questions: whether to save before the
 * document is replaced, and whether to revert to the saved file.
 *
 * The desktop asks in the native alert, through the host. The browser has
 * no such alert to borrow, so the app mounts this dialog and registers it
 * as the asker; `confirmDiscard` and `revertPlate` in files.ts put the
 * question to whichever is there. Same words as the native alerts, so the
 * two builds ask the same question.
 */

import { useEffect, useState } from "react";
import { Modal } from "@/ui/Modal";

/** What to do with unsaved changes before something replaces them. */
export type SaveChoice = "save" | "discard" | "cancel";

/**
 * The question: save before replacing, with the word the save button
 * takes -- Download where saving downloads -- or revert.
 */
type Question = { kind: "save"; saveLabel: string } | { kind: "revert" };

type Asker = (fileName: string, question: Question) => Promise<SaveChoice>;

let asker: Asker | null = null;

/**
 * Ask in the app's own dialog. With nothing mounted to ask in, the answer
 * is Cancel: nothing is thrown away without someone having said so.
 */
export function askInBrowser(fileName: string, saveLabel = "Save"): Promise<SaveChoice> {
  return asker ? asker(fileName, { kind: "save", saveLabel }) : Promise.resolve("cancel");
}

/** Ask whether to throw the changes away for the saved file. True to revert. */
export async function askToRevertInBrowser(fileName: string): Promise<boolean> {
  if (!asker) return false;
  return (await asker(fileName, { kind: "revert" })) === "discard";
}

interface Pending {
  fileName: string;
  question: Question;
  answer: (choice: SaveChoice) => void;
}

/** Register the dialog as the asker, and render it while a question is open. */
export function useUnsavedDialog(): React.ReactElement | null {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let open = false;
    asker = (fileName, question) => {
      // One question at a time. A second, arriving while the first is
      // still on screen, is turned away rather than stacked behind it.
      if (open) return Promise.resolve("cancel");
      open = true;
      return new Promise((resolve) => {
        setPending({
          fileName,
          question,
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

  if (!pending) return null;
  return pending.question.kind === "revert" ? (
    <RevertDialog fileName={pending.fileName} onAnswer={pending.answer} />
  ) : (
    <UnsavedDialog
      fileName={pending.fileName}
      saveLabel={pending.question.saveLabel}
      onAnswer={pending.answer}
    />
  );
}

interface UnsavedDialogProps {
  fileName: string;
  saveLabel: string;
  onAnswer: (choice: SaveChoice) => void;
}

/** Save, Don't save or Cancel. Escape and the backdrop are Cancel. */
function UnsavedDialog({ fileName, saveLabel, onAnswer }: UnsavedDialogProps): React.ReactElement {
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
          {saveLabel}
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

interface RevertDialogProps {
  fileName: string;
  onAnswer: (choice: SaveChoice) => void;
}

/**
 * Revert or Cancel, in the native alert's words. Revert is the default,
 * as there; Escape and the backdrop are Cancel.
 */
function RevertDialog({ fileName, onAnswer }: RevertDialogProps): React.ReactElement {
  return (
    <Modal
      title="Revert to Saved"
      onClose={() => {
        onAnswer("cancel");
      }}
      onSubmit={() => {
        onAnswer("discard");
      }}
    >
      <p className="modal-note">
        Do you want to revert to the most recently saved version of “{fileName}”? Your current
        changes will be lost.
      </p>
      <div className="row modal-actions">
        {/* biome-ignore lint/a11y/noAutofocus: Revert is the default, as in the native alert */}
        <button type="submit" className="grow" autoFocus>
          Revert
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
