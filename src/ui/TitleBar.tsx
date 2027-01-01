/**
 * The window's title bar on macOS, drawn by the page (see windowTitle.ts):
 * in the chrome's colour in dark, and as the native one looks in light. It carries what the native one did: the document's
 * name, with an asterisk while there are unsaved changes, greyed while
 * another window is in front. The window buttons over its left end are the
 * system's, as is what dragging or double-clicking it does.
 */

import { useEffect, useState } from "react";
import { useTitleBarHeight } from "@/ui/windowTitle";

function useWindowActive(): boolean {
  const [active, setActive] = useState(() => document.hasFocus());
  useEffect(() => {
    const update = () => setActive(document.hasFocus());
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
    };
  }, []);
  return active;
}

export function TitleBar({
  fileName,
  dirty,
}: {
  fileName: string;
  dirty: boolean;
}): React.ReactElement | null {
  const height = useTitleBarHeight();
  const active = useWindowActive();
  if (height === 0) return null;
  return (
    <div className={active ? "window-title" : "window-title window-title-inactive"}>
      <span className="window-title-name">{`${fileName}${dirty ? "*" : ""}`}</span>
    </div>
  );
}
