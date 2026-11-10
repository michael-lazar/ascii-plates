/**
 * About Ascii Plates, from the Help menu.
 *
 * The name, the version and one line on what the program is, under the
 * icon. The browser build and the desktop build on Windows and Linux show
 * this; on macOS the application menu has the system's own About panel,
 * which is where a Mac user looks for it, and says the same things.
 */

import { useEffect } from "react";
import icon2x from "@/ui/assets/app-icon-large@2x.png";
import icon from "@/ui/assets/app-icon-large.png";
import { CLOSE_ICON } from "@/ui/icons";
import { version } from "../../package.json";

export const APP_NAME = "Ascii Plates";
export const APP_VERSION = version;
/** The same line the macOS About panel carries. */
export const APP_TAGLINE = "An editor for unicode text art plates.";

export function AboutDialog({ onClose }: { onClose: () => void }): React.ReactElement {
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

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal modal-narrow panel"
        role="dialog"
        aria-modal="true"
        aria-label={`About ${APP_NAME}`}
      >
        <div className="panel-title">
          <span>About {APP_NAME}</span>
          <button type="button" className="layer-toggle" aria-label="Close" onClick={onClose}>
            {CLOSE_ICON}
          </button>
        </div>
        <div className="panel-body about">
          <img className="about-icon" src={icon} srcSet={`${icon} 1x, ${icon2x} 2x`} alt="" />
          <div className="about-name">{APP_NAME}</div>
          <div className="about-version">Version {APP_VERSION}</div>
          <p className="muted about-tagline">{APP_TAGLINE}</p>
          <div className="row modal-actions">
            <button
              type="button"
              className="grow"
              // biome-ignore lint/a11y/noAutofocus: the one thing to do in it is close it
              autoFocus
              onClick={onClose}
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
