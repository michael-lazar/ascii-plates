/**
 * The browser's question before text too big for a canvas is opened cut
 * down to fit.
 *
 * The desktop asks in a native alert, through the host; the browser mounts
 * this and registers it as the asker, as the unsaved-changes question does.
 * The words come from formats.ts, so the two builds ask the same thing.
 */

import { useEffect, useState } from "react";
import { CUT_DETAIL, type CutSize, cutQuestion } from "@/core/formats";
import { Modal } from "@/ui/Modal";

type Asker = (fileName: string, size: CutSize) => Promise<boolean>;

let asker: Asker | null = null;

/** Ask in the app's own dialog. With nothing mounted to ask in, nothing is opened. */
export function askToCutInBrowser(fileName: string, size: CutSize): Promise<boolean> {
  return asker ? asker(fileName, size) : Promise.resolve(false);
}

interface Pending {
  fileName: string;
  size: CutSize;
  answer: (cut: boolean) => void;
}

/** Register the dialog as the asker, and render it while a question is open. */
export function useCutDialog(): React.ReactElement | null {
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let open = false;
    asker = (fileName, size) => {
      // One question at a time, as the unsaved-changes dialog does.
      if (open) return Promise.resolve(false);
      open = true;
      return new Promise((resolve) => {
        setPending({
          fileName,
          size,
          answer: (cut) => {
            open = false;
            setPending(null);
            resolve(cut);
          },
        });
      });
    };
    return () => {
      asker = null;
    };
  }, []);

  return pending ? (
    <Modal
      title="Text Too Large"
      onClose={() => {
        pending.answer(false);
      }}
      onSubmit={() => {
        pending.answer(true);
      }}
    >
      <p className="modal-note">{cutQuestion(pending.fileName, pending.size)}</p>
      <p className="modal-note">{CUT_DETAIL}</p>
      <div className="row modal-actions">
        {/* biome-ignore lint/a11y/noAutofocus: Cut and open is the default, as in the native alert */}
        <button type="submit" className="grow" autoFocus>
          Cut and open
        </button>
        <button
          type="button"
          className="grow"
          onClick={() => {
            pending.answer(false);
          }}
        >
          Cancel
        </button>
      </div>
    </Modal>
  ) : null;
}
