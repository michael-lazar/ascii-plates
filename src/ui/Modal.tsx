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
  /** What a screen reader calls it, when that is not the title as written. */
  label?: string;
  onClose: () => void;
  /** Absent for a dialog that only shows something, and closes. */
  onSubmit?: () => void;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function Modal({
  title,
  label = title,
  onClose,
  onSubmit,
  children,
  className = "modal-narrow",
  bodyClassName,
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
        aria-label={label}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <div className="panel-title">
          <span className="panel-caption">{title}</span>
          <button type="button" className="panel-dock" aria-label="Close" onClick={onClose}>
            {CLOSE_ICON}
          </button>
        </div>
        <div className={bodyClassName ? `panel-body ${bodyClassName}` : "panel-body"}>
          {children}
        </div>
      </form>
    </div>,
    document.body,
  );
}
