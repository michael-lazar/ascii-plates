import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { NumberField, snapStep } from "@/ui/NumberField";

function setup(props: Partial<React.ComponentProps<typeof NumberField>> = {}) {
  const onCommit = vi.fn();
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const utils = render(
    <NumberField label="Width" value={50} min={1} max={1000} onCommit={onCommit} {...props} />,
  );
  return { onCommit, user, field: screen.getByLabelText("Width"), ...utils };
}

/** A field whose value follows what it commits, as the store makes it. */
function Held({ onCommit }: { onCommit: (value: number) => void }) {
  const [value, setValue] = useState(5);
  return (
    <NumberField
      label="Width"
      value={value}
      min={1}
      max={9}
      stepper
      onCommit={(next) => {
        onCommit(next);
        setValue(next);
      }}
    />
  );
}

describe("NumberField", () => {
  it("shows the value it was given", () => {
    const { field } = setup();
    expect(field).toHaveValue(50);
  });

  it("does not commit while the value is still being typed", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "4");

    // A bare "4" mid-edit must not reach the store: committing every
    // keystroke is what used to resize the plate down to 4 columns.
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("commits the whole number on Enter", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "40{Enter}");

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(40);
  });

  it("commits on blur", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "40");
    await user.tab();

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(40);
  });

  it("clearing and retyping lands on the typed number, not the clamp", async () => {
    // The regression: clearing read as 0, clamped to the minimum of 1, and
    // the next keystrokes appended to it -- "40" became 140.
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "40{Enter}");

    expect(field).toHaveValue(40);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(40);
  });

  it("ignores an empty field and snaps back to the live value", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.tab();

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(50);
  });

  it("clamps to the minimum and the maximum on commit", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "0{Enter}");
    expect(onCommit).toHaveBeenCalledWith(1);

    await user.clear(field);
    await user.type(field, "9999{Enter}");
    expect(onCommit).toHaveBeenLastCalledWith(1000);
  });

  it("abandons the edit on Escape", async () => {
    const { field, user, onCommit } = setup();

    await user.clear(field);
    await user.type(field, "12{Escape}");

    expect(onCommit).not.toHaveBeenCalled();
    expect(field).toHaveValue(50);
  });

  it("does not commit when the number has not changed", async () => {
    const { field, user, onCommit } = setup();

    await user.click(field);
    await user.tab();

    expect(onCommit).not.toHaveBeenCalled();
  });

  it("follows the value when it changes elsewhere", () => {
    const { rerender } = setup();

    rerender(<NumberField label="Width" value={80} min={1} max={1000} onCommit={() => {}} />);

    expect(screen.getByLabelText("Width")).toHaveValue(80);
  });

  it("leaves a half-typed draft alone while the field has focus", async () => {
    const onCommit = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const { rerender } = render(
      <NumberField label="Width" value={50} min={1} max={1000} onCommit={onCommit} />,
    );
    const field = screen.getByLabelText("Width");

    await user.clear(field);
    await user.type(field, "7");
    // An unrelated re-render must not wipe what is being typed.
    rerender(<NumberField label="Width" value={50} min={1} max={1000} onCommit={onCommit} />);

    expect(field).toHaveValue(7);
  });

  it("accepts fractional steps", async () => {
    const { field, user, onCommit } = setup({ value: 1.2, min: 0.5, max: 3, step: 0.05 });

    await user.clear(field);
    await user.type(field, "1.45{Enter}");

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(1.45);
  });

  it("rounds a fraction to a whole number when it takes whole numbers", async () => {
    const { field, user, onCommit } = setup({ integer: true });

    await user.clear(field);
    await user.type(field, "80.5{Enter}");

    expect(onCommit).toHaveBeenCalledExactlyOnceWith(81);
    expect(field).toHaveValue(81);
  });

  it("steps with the arrow keys from a number typed and not yet committed", async () => {
    const { field, user, onCommit } = setup({ live: true, min: 1, max: 9, value: 5 });

    await user.clear(field);
    await user.type(field, "7{ArrowUp}");

    expect(onCommit).toHaveBeenLastCalledWith(8);
    expect(field).toHaveValue(8);
  });

  describe("with step buttons", () => {
    function stepper(props: Partial<React.ComponentProps<typeof NumberField>> = {}) {
      return setup({ stepper: true, min: 1, max: 9, value: 5, ...props });
    }

    it("steps and commits at once from minus and plus", async () => {
      const onCommit = vi.fn();
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      render(<Held onCommit={onCommit} />);

      await user.click(screen.getByRole("button", { name: "Increase width" }));
      expect(onCommit).toHaveBeenLastCalledWith(6);
      await user.click(screen.getByRole("button", { name: "Decrease width" }));
      await user.click(screen.getByRole("button", { name: "Decrease width" }));
      expect(onCommit).toHaveBeenLastCalledWith(4);
      expect(screen.getByLabelText("Width")).toHaveValue(4);
    });

    it("disables the button that would pass a limit", () => {
      stepper({ value: 1 });
      expect(screen.getByRole("button", { name: "Decrease width" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Increase width" })).toBeEnabled();
    });

    it("steps from a number typed and not yet committed", async () => {
      const { field, user, onCommit } = stepper();

      await user.clear(field);
      await user.type(field, "7");
      await user.click(screen.getByRole("button", { name: "Increase width" }));

      expect(onCommit).toHaveBeenLastCalledWith(8);
      expect(field).toHaveValue(8);
    });

    it("repeats while held, and stops on release", () => {
      vi.useFakeTimers();
      try {
        const onCommit = vi.fn();
        render(
          <NumberField label="Width" value={1} min={1} max={100} stepper onCommit={onCommit} />,
        );
        const plus = screen.getByRole("button", { name: "Increase width" });

        fireEvent.pointerDown(plus, { button: 0 });
        expect(onCommit).toHaveBeenCalledTimes(1);
        // The press, then the first repeat at 400ms and two more 60ms apart.
        vi.advanceTimersByTime(400 + 60 * 2);
        expect(onCommit).toHaveBeenCalledTimes(4);

        fireEvent.pointerUp(window);
        vi.advanceTimersByTime(1000);
        expect(onCommit).toHaveBeenCalledTimes(4);
      } finally {
        vi.useRealTimers();
      }
    });

    it("leaves the buttons out of the tab order", () => {
      stepper();
      for (const button of screen.getAllByRole("button")) {
        expect(button).toHaveAttribute("tabindex", "-1");
      }
    });

    it("greys the field and both buttons when disabled", () => {
      const { field } = stepper({ disabled: true });
      expect(field).toBeDisabled();
      for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
    });

    it("does not step from a press on a disabled button", () => {
      // Chromium sends pointer events to a disabled button, though not the click.
      const { onCommit } = stepper({ disabled: true });
      for (const button of screen.getAllByRole("button")) {
        fireEvent.pointerDown(button, { button: 0 });
      }
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("does not step from a press on a button disabled at a limit", () => {
      const { onCommit } = stepper({ value: 9 });
      fireEvent.pointerDown(screen.getByRole("button", { name: "Increase width" }), { button: 0 });
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("steps onto the next multiple of the step when it snaps", () => {
      const { onCommit } = stepper({ value: 37, max: 100, step: 5, snap: true });
      fireEvent.pointerDown(screen.getByRole("button", { name: "Increase width" }), { button: 0 });
      fireEvent.pointerUp(window);
      expect(onCommit).toHaveBeenLastCalledWith(40);
      fireEvent.pointerDown(screen.getByRole("button", { name: "Decrease width" }), { button: 0 });
      fireEvent.pointerUp(window);
      expect(onCommit).toHaveBeenLastCalledWith(35);
    });

    it("steps a whole step from a multiple when it snaps", async () => {
      const { field, user, onCommit } = stepper({ value: 40, max: 100, step: 5, snap: true });
      field.focus();
      await user.keyboard("{ArrowUp}");
      expect(onCommit).toHaveBeenLastCalledWith(45);
    });
  });
});

describe("snapStep", () => {
  it("goes to the next multiple either way, and a whole step from one", () => {
    expect(snapStep(37, 1, 5)).toBe(40);
    expect(snapStep(37, -1, 5)).toBe(35);
    expect(snapStep(40, 1, 5)).toBe(45);
    expect(snapStep(40, -1, 5)).toBe(35);
  });
});
