import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { store } from "@/state/store";
import { App } from "@/ui/App";
import { CrashBoundary } from "@/ui/CrashBoundary";
import "@/ui/styles.css";

// On the desktop each window's empty document has a name of its own --
// Untitled, Untitled 2 -- so that two can be told apart. Named before the
// first render, so the window never reports the plain one.
const untitled = window.asciiPlates?.untitledName;
if (untitled) store.set({ fileName: untitled });

// The agent bridge is the desktop's: the main process is what asks. Loaded
// apart from the rest, so the web build never fetches it. A request that
// arrives before it has loaded is told the window is still opening, and
// the `plates` command tries again.
if (window.asciiPlates) {
  void import("@/ui/agentHost").then(({ installAgent }) => {
    installAgent(store);
  });
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <CrashBoundary>
      <App />
    </CrashBoundary>
  </StrictMode>,
);
