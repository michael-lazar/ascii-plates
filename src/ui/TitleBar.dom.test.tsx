import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installDesktopBridge } from "@/test/utils";
import { TitleBar } from "@/ui/TitleBar";
import { setFullScreen, titleBarHeight } from "@/ui/windowTitle";

afterEach(() => {
  act(() => setFullScreen(false));
  vi.restoreAllMocks();
});

describe("TitleBar", () => {
  it("is not drawn where the system draws it", () => {
    installDesktopBridge();
    const { container } = render(<TitleBar fileName="art.plate" dirty={false} />);
    expect(container).toBeEmptyDOMElement();
    expect(titleBarHeight()).toBe(0);
  });

  it("names the document, with an asterisk for unsaved changes", () => {
    installDesktopBridge({ titleBarHeight: 32 });
    const { rerender } = render(<TitleBar fileName="art.plate" dirty={false} />);
    expect(screen.getByText("art.plate")).toBeInTheDocument();
    rerender(<TitleBar fileName="art.plate" dirty />);
    expect(screen.getByText("art.plate*")).toBeInTheDocument();
  });

  it("goes in full screen, and tells what floats that its room has changed", () => {
    installDesktopBridge({ titleBarHeight: 32 });
    const resized = vi.fn();
    window.addEventListener("resize", resized);
    const { container } = render(<TitleBar fileName="art.plate" dirty={false} />);
    act(() => setFullScreen(true));
    expect(container).toBeEmptyDOMElement();
    expect(titleBarHeight()).toBe(0);
    expect(resized).toHaveBeenCalledOnce();
    window.removeEventListener("resize", resized);
  });

  it("greys the name while another window is in front", () => {
    installDesktopBridge({ titleBarHeight: 32 });
    const focus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { container } = render(<TitleBar fileName="art.plate" dirty={false} />);
    expect(container.firstChild).not.toHaveClass("window-title-inactive");
    focus.mockReturnValue(false);
    fireEvent.blur(window);
    expect(container.firstChild).toHaveClass("window-title-inactive");
  });
});
