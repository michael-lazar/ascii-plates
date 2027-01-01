/**
 * The frame of a window that floats over the canvas, as Character Lookup
 * does. A title bar to move it by and a close button, over whatever the
 * window holds.
 *
 * It sits over the floating panels, under the modal at 50, or under the
 * panels once one of them has been pressed; a press anywhere on it brings
 * it back in front. The preview window stacks the same way, by
 * `windowZ`, and whichever of the two was pressed last is in front of
 * the other. Where it was left is the caller's to keep, and a window that
 * shrinks pulls it back on screen.
 */

import { useEffect, useRef } from "react";
import { PANEL_IDS } from "@/state/types";
import { CLOSE_ICON } from "@/ui/icons";
import { titleBarHeight, useTitleBarHeight } from "@/ui/windowTitle";

/** Under the dock target at 39 too, which is only there while a panel is carried over the sidebar. */
const FRONT_Z = 40 + PANEL_IDS.length;
const BEHIND_Z = 38;

/**
 * A floating window's z: in front of the panels, and one more for the
 * window pressed last, or behind them all. Under the menus at 48.
 */
export function windowZ(behind: boolean, front: boolean): number {
  if (behind) return BEHIND_Z;
  return front ? FRONT_Z + 1 : FRONT_Z;
}

/** The title bar's height, which is what must stay on screen. */
const TITLE_HEIGHT = 19;

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

export interface FloatingWindowProps {
  title: string;
  className: string;
  position: { x: number; y: number };
  behind: boolean;
  /** Whether it was brought forward after the other floating window. */
  front: boolean;
  onMove: (x: number, y: number) => void;
  onRaise: () => void;
  onClose: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void;
  children: React.ReactNode;
}

export function FloatingWindow({
  title,
  className,
  position,
  behind,
  front,
  onMove,
  onRaise,
  onClose,
  onKeyDown,
  children,
}: FloatingWindowProps): React.ReactElement {
  const boxRef = useRef<HTMLElement>(null);
  const top = Math.max(useTitleBarHeight(), position.y);
  const onScreen = (x: number, y: number) => {
    const w = boxRef.current?.offsetWidth ?? 0;
    return {
      x: clamp(x, 0, Math.max(0, window.innerWidth - w)),
      y: clamp(y, titleBarHeight(), Math.max(0, window.innerHeight - TITLE_HEIGHT)),
    };
  };

  const beginMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const grabX = event.clientX - position.x;
    const grabY = event.clientY - top;
    const move = (e: PointerEvent) => {
      const at = onScreen(e.clientX - grabX, e.clientY - grabY);
      onMove(at.x, at.y);
    };
    const end = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  };

  // A window that shrinks can strand it off the edge.
  useEffect(() => {
    const settle = () => {
      const at = onScreen(position.x, position.y);
      if (at.x !== position.x || at.y !== position.y) onMove(at.x, at.y);
    };
    window.addEventListener("resize", settle);
    return () => {
      window.removeEventListener("resize", settle);
    };
  });

  return (
    <section
      ref={boxRef}
      className={`panel panel-floating ${className}`}
      aria-label={title}
      style={{ left: position.x, top, zIndex: windowZ(behind, front) }}
      onPointerDownCapture={onRaise}
      onKeyDown={onKeyDown}
    >
      <div className="panel-title">
        <div className="panel-grip" onPointerDown={beginMove}>
          <span>{title}</span>
          <span className="title-grip" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="panel-dock"
          aria-label="Close"
          title={`Close ${title}`}
          onClick={onClose}
        >
          {CLOSE_ICON}
        </button>
      </div>
      {children}
    </section>
  );
}
