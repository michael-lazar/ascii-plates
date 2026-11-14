/**
 * About, from the Help menu.
 *
 * The name, the version and one line on what the program is, under the
 * icon. The browser build and the desktop build on Windows and Linux show
 * this; on macOS the application menu has the system's own About panel,
 * which is where a Mac user looks for it, and says the same things.
 */

import icon2x from "@/ui/assets/app-icon-large@2x.png";
import icon from "@/ui/assets/app-icon-large.png";
import { Modal } from "@/ui/Modal";
import { version } from "../../package.json";

export const APP_NAME = "『\u2009🎨\u2009Ascii Plates\u2009』";
export const APP_VERSION = version;
/** The same line the macOS About panel carries. */
export const APP_TAGLINE = "A unicode art editor.";

export function AboutDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  return (
    <Modal title={`About ${APP_NAME}`} bodyClassName="about" onClose={onClose}>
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
    </Modal>
  );
}
