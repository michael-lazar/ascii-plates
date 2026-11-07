import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NumberField } from "@/ui/NumberField";

function setup(props: Partial<React.ComponentProps<typeof NumberField>> = {}) {
  const onCommit = vi.fn();
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const utils = render(
    <NumberField label="Width" value={50} min={1} max={1000} onCommit={onCommit} {...props} />,
  );
  return { onCommit, user, field: screen.getByLabelText("Width"), ...utils };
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
});
