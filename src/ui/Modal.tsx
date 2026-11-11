/**
 * A small dialog: a titled box over a dimmed window, holding a form.
 *
 * Out in the body rather than where it is written, because the panel that
 * opens one may be floating, and a floating panel is its own stacking
 * layer -- a dialog left inside it would sit under any panel raised above
 * that one. Escape and a press on the backdrop both close it without
 * doing anything, and submitting the form is the one way it acts.
 */

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CLOSE_ICON } from "@/ui/icons";

interface ModalProps {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
  className?: string;
}

export function Modal({
  title,
  onClose,
  onSubmit,
  children,
  className = "modal-narrow",
}: ModalProps): React.ReactElement {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    // Capture, so the canvas does not also act on the key.
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className={`modal ${className} panel`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <div className="panel-title">
          <span>{title}</span>
          <button type="button" className="layer-toggle" aria-label="Close" onClick={onClose}>
            {CLOSE_ICON}
          </button>
        </div>
        <div className="panel-body">{children}</div>
      </form>
    </div>,
    document.body,
  );
}
