/**
 * What the window shows when drawing it throws.
 *
 * React takes down everything under a component that throws while
 * rendering, and with nothing to catch it the window is left blank, which
 * says nothing and offers nothing. Caught here, the window says what went
 * wrong and offers the two ways on: save the document, which is still
 * whole in the store since only the drawing of it failed, and reload.
 *
 * Drawn as a dialog over the chrome's grey, without the Modal component:
 * there is nothing behind it to make inert or to give the focus back to.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import { store } from "@/state/store";
import { APP_NAME_PLAIN } from "@/ui/brand";
import { savePlate } from "@/ui/files";
import { TitleBar } from "@/ui/TitleBar";

interface CrashBoundaryProps {
  children: ReactNode;
}

interface CrashBoundaryState {
  error: Error | null;
}

export class CrashBoundary extends Component<CrashBoundaryProps, CrashBoundaryState> {
  override state: CrashBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): CrashBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // Kept in the console with where it was thrown, for a bug report.
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    // The title bar too, or on macOS there is nothing to move the window by.
    const { fileName, dirty } = store.getState();
    return (
      <>
        <TitleBar fileName={fileName} dirty={dirty} />
        <CrashScreen error={error} />
      </>
    );
  }
}

function CrashScreen({ error }: { error: Error }): React.ReactElement {
  return (
    <div className="modal-backdrop crash">
      <div className="modal modal-narrow panel" role="alertdialog" aria-label={APP_NAME_PLAIN}>
        <div className="panel-title">
          <span className="panel-caption">{APP_NAME_PLAIN}</span>
        </div>
        <div className="panel-body">
          <p className="modal-note">
            Something went wrong and the window could not be drawn. Save the document, then reload.
          </p>
          <p className="modal-note hint crash-detail">{error.message}</p>
          <div className="row modal-actions modal-actions-end">
            <button
              type="button"
              onClick={() => {
                // A document too damaged to write out fails here too, and
                // the window has nowhere left to say so but the console.
                savePlate(store, true).catch((saveError: unknown) => {
                  console.error(saveError);
                });
              }}
            >
              Save As…
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.reload();
              }}
            >
              Reload
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
