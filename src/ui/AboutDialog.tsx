/**
 * About: from the Help menu, and on a Mac from the application menu.
 *
 * The fish over the name; under it the version on the desktop, or when and
 * from what commit it was deployed in the browser; then the program's one
 * line, where it lives, its license and its copyright, each on a line of
 * its own; last, where the tool icons are from and their license. Which name goes where is in docs/style/brand.md.
 *
 * The Mac gets this too rather than the system's own About panel, which
 * set the few strings it is given in three sizes and two typefaces.
 */

import {
  APP_BUILD,
  APP_MARK,
  APP_NAME_PLAIN,
  APP_TAGLINE,
  APP_VERSION,
  COPYRIGHT,
  ICONS_CREDIT,
  ICONS_LICENSE,
  ICONS_URL,
  LICENSE_NAME,
  LICENSE_URL,
  REPO_LABEL,
  REPO_URL,
} from "@/ui/brand";
import { Modal } from "@/ui/Modal";
import { isDesktop } from "@/ui/useDesktopMenu";

/** "2026-12-01 20:09 EST", in the reader's own time zone. */
export function formatBuildTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")} ${part("timeZoneName")}`;
}

export function AboutDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  return (
    <Modal title={`About ${APP_NAME_PLAIN}`} bodyClassName="about" onClose={onClose}>
      {/* The name is read out under it, so the fish is left out for a screen reader. */}
      <div className="about-fish" aria-hidden="true">
        {APP_MARK}
      </div>
      <div className="about-group">
        <div className="about-name">{APP_NAME_PLAIN}</div>
        {/* A desktop build is installed and has a version; the web build is deployed and has a commit. */}
        {isDesktop() ? (
          <div className="muted">Version {APP_VERSION}</div>
        ) : (
          APP_BUILD !== null && (
            <>
              <div className="muted" title={APP_BUILD.time}>
                Deployed {formatBuildTime(APP_BUILD.time)}
              </div>
              <div className="muted">Commit {APP_BUILD.commit}</div>
            </>
          )
        )}
      </div>
      <div className="about-group">{APP_TAGLINE}</div>
      <div className="about-group">
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          {REPO_LABEL}
        </a>
      </div>
      <div className="about-group">
        <a href={LICENSE_URL} target="_blank" rel="noreferrer">
          {LICENSE_NAME}
        </a>
        <div className="muted">{COPYRIGHT}</div>
      </div>
      {/* Fluent's MIT license asks for its notice to go with the icons. */}
      <div className="about-group">
        <a href={ICONS_URL} target="_blank" rel="noreferrer">
          {ICONS_CREDIT}
        </a>
        <div className="muted">{ICONS_LICENSE}</div>
      </div>
      <div className="row modal-actions modal-actions-end">
        <button
          type="button"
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
