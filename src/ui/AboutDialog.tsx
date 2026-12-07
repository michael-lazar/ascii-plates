/**
 * About: from the Help menu, and on a Mac from the application menu.
 *
 * The name, the version and, in the browser, when it was deployed under the icon, the
 * program's one line, then where it lives, its license and its copyright,
 * each on a line of its own. The name goes without its fish, since the icon above it is the
 * fish already (see docs/style/brand.md).
 *
 * The Mac gets this too rather than the system's own About panel, which
 * set the few strings it is given in three sizes and two typefaces.
 */

import icon2x from "@/ui/assets/app-icon-large@2x.png";
import icon from "@/ui/assets/app-icon-large.png";
import {
  APP_BUILD,
  APP_NAME_PLAIN,
  APP_TAGLINE,
  APP_VERSION,
  COPYRIGHT,
  LICENSE_NAME,
  LICENSE_URL,
  REPO_LABEL,
  REPO_URL,
} from "@/ui/brand";
import { Modal } from "@/ui/Modal";
import { isDesktop } from "@/ui/useDesktopMenu";

/** In the viewer's time zone, to the minute: 30 Nov 2026, 14:05. */
/** "December 1st, 2026, 20:09 EST", in the reader's own time zone. */
export function formatBuildTime(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? "";
  const day = Number(part("day"));
  const tens = day % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${part("month")} ${day}${suffix}, ${part("year")}, ${part("hour")}:${part("minute")} ${part("timeZoneName")}`;
}

export function AboutDialog({ onClose }: { onClose: () => void }): React.ReactElement {
  return (
    <Modal title={`About ${APP_NAME_PLAIN}`} bodyClassName="about" onClose={onClose}>
      <img className="about-icon" src={icon} srcSet={`${icon} 1x, ${icon2x} 2x`} alt="" />
      <div className="about-group">
        <div className="about-name">{APP_NAME_PLAIN}</div>
        <div className="muted">Version {APP_VERSION}</div>
        {/* A desktop build is installed rather than deployed: its version says enough. */}
        {APP_BUILD !== null && !isDesktop() && (
          <div className="muted" title={APP_BUILD.time}>
            Deployed on {formatBuildTime(APP_BUILD.time)} (commit {APP_BUILD.commit})
          </div>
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
