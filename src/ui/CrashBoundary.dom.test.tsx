import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrashBoundary } from "@/ui/CrashBoundary";

function Throws(): React.ReactElement {
  throw new Error("Cannot read properties of undefined (reading 'codePointAt')");
}

describe("CrashBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("draws what it holds while nothing throws", () => {
    render(
      <CrashBoundary>
        <p>Canvas</p>
      </CrashBoundary>,
    );
    expect(screen.getByText("Canvas")).toBeInTheDocument();
  });

  it("says what went wrong, rather than leaving the window blank", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <CrashBoundary>
        <Throws />
      </CrashBoundary>,
    );
    expect(screen.getByRole("alertdialog")).toHaveTextContent("could not be drawn");
    expect(screen.getByText(/reading 'codePointAt'/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save As…" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });
});
