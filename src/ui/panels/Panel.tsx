import { useId, useState } from "react";
import { CLOSED_ICON, OPEN_ICON } from "@/ui/icons";

interface PanelProps {
  title: string;
  children: React.ReactNode;
  /** Panels start open unless told otherwise. */
  defaultOpen?: boolean;
}

/** A titled, collapsible box. */
export function Panel({ title, children, defaultOpen = true }: PanelProps): React.ReactElement {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  return (
    <section className="panel">
      <button
        type="button"
        className="panel-title"
        style={{ width: "100%", boxShadow: "none" }}
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span>{title}</span>
        {open ? OPEN_ICON : CLOSED_ICON}
      </button>
      {open ? (
        <div className="panel-body" id={bodyId}>
          {children}
        </div>
      ) : null}
    </section>
  );
}
