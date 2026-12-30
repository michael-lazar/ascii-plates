/**
 * A small dialog: a titled box over a dimmed window, holding a form.
 *
 * Out in the body rather than where it is written, because the panel that
 * opens one may be floating, and a floating panel is its own stacking
 * layer -- a dialog left inside it would sit under any panel raised above
 * that one. Escape and a press on the backdrop both close it without
 * doing anything, and submitting the form is the one way it acts.
 *
 * It holds the keyboard while it is open: the focus goes into it, the
 * window behind is made inert so Tab cannot walk out into it, and the
 * focus goes back to where it came from when it closes.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { focusCanvas, isComposing } from "@/ui/dom";
import { CLOSE_ICON } from "@/ui/icons";

/** What the focus starts on in a dialog that has not chosen for itself. */
/*
 * A control the Tab key would reach. One at tabindex -1 is a member of a
 * roving group that is not its tab stop, such as a list's other rows,
 * and focusing it would choose it.
 */
const FIRST_CONTROL =
  "input:not([disabled]):not([tabindex='-1']), select:not([disabled]):not([tabindex='-1']), textarea:not([disabled]):not([tabindex='-1']), button:not([disabled]):not([tabindex='-1']), [tabindex='0']";

/**
 * Make everything in the body but this dialog inert, and return how to
 * undo it. Only what this call made inert is restored, so a dialog opened
 * over another leaves the first one inert until it is itself closed.
 */
function inertBehind(dialog: Element): () => void {
  const made: Element[] = [];
  for (const child of document.body.children) {
    if (child === dialog || child.hasAttribute("inert")) continue;
    child.setAttribute("inert", "");
    made.push(child);
  }
  return () => {
    for (const child of made) child.removeAttribute("inert");
  };
}

/**
 * Keep a dialog on whole device pixels. The backdrop centres it, which
 * puts it half a pixel off whenever the window and the dialog differ by
 * an odd number of pixels, and on a 1x screen that blurs every one-pixel
 * bevel and line in it (the close button's was where it showed). The
 * nudge is a translate, so the layout is untouched; it is worked out
 * again whenever the dialog or the window changes size.
 */
function useWholePixels(ref: React.RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let applied = { x: 0, y: 0 };
    const snap = (): void => {
      const box = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const left = box.left - applied.x;
      const top = box.top - applied.y;
      const x = Math.round(left * ratio) / ratio - left;
      const y = Math.round(top * ratio) / ratio - top;
      if (Math.abs(x - applied.x) < 0.001 && Math.abs(y - applied.y) < 0.001) return;
      applied = { x, y };
      element.style.translate = x || y ? `${x}px ${y}px` : "";
    };
    snap();
    const observer = new ResizeObserver(snap);
    observer.observe(element);
    window.addEventListener("resize", snap);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", snap);
    };
  }, [ref]);
}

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
  const backdropRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Taken while rendering, before a field marked autoFocus can move it.
  const [opener] = useState(() => document.activeElement);
  useWholePixels(formRef);

  useEffect(() => {
    const backdrop = backdropRef.current;
    const form = formRef.current;
    if (!backdrop || !form) return;
    const restore = inertBehind(backdrop);
    // A field marked autoFocus has already taken it; otherwise the first
    // control in the body does, and failing that the dialog itself.
    if (!form.contains(document.activeElement)) {
      const first = form.querySelector<HTMLElement>(`.panel-body :is(${FIRST_CONTROL})`);
      (first ?? form).focus();
    }
    return () => {
      restore();
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) {
        opener.focus({ preventScroll: true });
      } else focusCanvas();
    };
  }, [opener]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Escape while an input method is composing gives the composition
      // up, and is not the dialog's.
      if (event.key !== "Escape" || isComposing(event)) return;
      // Only the dialog on top answers, and not while a menu in it is
      // open: that menu closes first, on the same key.
      const backdrop = backdropRef.current;
      const open = document.querySelectorAll(".modal-backdrop");
      if (open[open.length - 1] !== backdrop || backdrop?.querySelector(".menu")) return;
      event.stopPropagation();
      onClose();
    };
    // Capture, so the canvas does not also act on the key.
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={backdropRef}
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={formRef}
        className={`modal ${className} panel`}
        tabIndex={-1}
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
