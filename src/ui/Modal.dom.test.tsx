import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Modal } from "@/ui/Modal";

/** A button that opens a dialog, which is what the focus goes back to. */
function Opener({ children }: { children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open ? children(() => setOpen(false)) : null}
    </>
  );
}

function openDialog(children: (close: () => void) => React.ReactNode) {
  const result = render(<Opener>{children}</Opener>);
  const opener = screen.getByRole("button", { name: "Open" });
  opener.focus();
  fireEvent.click(opener);
  return { ...result, opener };
}

/** A dialog that opens a second one over itself. */
function Nested() {
  const [inner, setInner] = useState(false);
  return (
    <Modal title="Outer" onClose={() => {}}>
      <button type="button" onClick={() => setInner(true)}>
        More
      </button>
      {inner ? (
        <Modal title="Inner" onClose={() => setInner(false)}>
          <input aria-label="Inner field" />
        </Modal>
      ) : null}
    </Modal>
  );
}

describe("Modal", () => {
  it("puts the focus on the first control in its body", () => {
    openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <input aria-label="First" />
        <input aria-label="Second" />
      </Modal>
    ));

    expect(document.activeElement).toBe(screen.getByLabelText("First"));
  });

  it("leaves the focus on a field that asked for it", () => {
    openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <input aria-label="First" />
        {/* biome-ignore lint/a11y/noAutofocus: what is being tested */}
        <input aria-label="Second" autoFocus />
      </Modal>
    ));

    expect(document.activeElement).toBe(screen.getByLabelText("Second"));
  });

  it("focuses itself when it holds nothing that can be focused", () => {
    openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <p>Nothing here</p>
      </Modal>
    ));

    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });

  it("makes the window behind it inert while it is open", () => {
    const { container } = openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <input aria-label="First" />
      </Modal>
    ));

    expect(container).toHaveAttribute("inert");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container).not.toHaveAttribute("inert");
  });

  it("leaves Escape to an input method that is composing", () => {
    openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <input aria-label="First" />
      </Modal>
    ));

    fireEvent.keyDown(screen.getByLabelText("First"), {
      key: "Escape",
      isComposing: true,
      keyCode: 229,
    });

    expect(screen.getByRole("dialog", { name: "Test" })).toBeInTheDocument();
  });

  it("gives the focus back to what opened it when it closes", () => {
    const { opener } = openDialog((close) => (
      <Modal title="Test" onClose={close}>
        <input aria-label="First" />
      </Modal>
    ));

    fireEvent.keyDown(window, { key: "Escape" });

    expect(document.activeElement).toBe(opener);
  });

  it("leaves a dialog under it inert until the one on top closes", () => {
    render(<Nested />);
    const more = screen.getByRole("button", { name: "More" });
    const outer = screen.getByRole("dialog", { name: "Outer" }).parentElement;

    fireEvent.click(more);
    expect(outer).toHaveAttribute("inert");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(outer).not.toHaveAttribute("inert");
    expect(document.activeElement).toBe(more);
  });
});
