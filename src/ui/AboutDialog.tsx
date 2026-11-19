/**
 * About, from the Help menu.
 *
 * The name, the version and one line on what the program is, under the
 * icon, then where it lives and its license. The browser build and the
 * desktop build on Windows and Linux show this; on macOS the application
 * menu has the system's own About panel, which is where a Mac user looks
 * for it, and says the same things.
 */

import icon2x from "@/ui/assets/app-icon-large@2x.png";
import icon from "@/ui/assets/app-icon-large.png";
import {
  APP_NAME,
  APP_TAGLINE,
  APP_VERSION,
  COPYRIGHT,
  LICENSE_NAME,
  LICENSE_URL,
  REPO_LABEL,
  REPO_URL,
} from "@/ui/brand";
import { Modal } from "@/ui/Modal";

export function AboutDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  return (
    <Modal title={`About ${APP_NAME}`} bodyClassName="about" onClose={onClose}>
      <img className="about-icon" src={icon} srcSet={`${icon} 1x, ${icon2x} 2x`} alt="" />
      <div className="about-name">{APP_NAME}</div>
      <div className="about-version">Version {APP_VERSION}</div>
      <p className="muted about-tagline">{APP_TAGLINE}</p>
      <a className="about-link" href={REPO_URL} target="_blank" rel="noreferrer">
        {REPO_LABEL}
      </a>
      <div className="muted about-license">
        {COPYRIGHT} ·{" "}
        <a href={LICENSE_URL} target="_blank" rel="noreferrer">
          {LICENSE_NAME}
        </a>
      </div>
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
