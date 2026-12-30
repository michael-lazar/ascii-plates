import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_PNG_SCALE } from "@/render/png";
import { AboutDialog } from "@/ui/AboutDialog";
import { setAppearanceSetting } from "@/ui/appearance";
import { sayAppearanceWith } from "@/ui/appearancePreview";
import { APP_NAME_PLAIN } from "@/ui/brand";
import { useKeptCopy } from "@/ui/browserCopy";
import { CanvasSizeDialog } from "@/ui/CanvasSizeDialog";
import { CanvasView } from "@/ui/CanvasView";
import { CharacterLookup } from "@/ui/CharacterLookup";
import { useCutDialog } from "@/ui/CutDialog";
import { followCacheClears } from "@/ui/caches";
import { sayChromeWith } from "@/ui/chromePreview";
import { FontsWindow } from "@/ui/FontsWindow";
import {
  copyToSystem,
  type DropKind,
  documentNameOf,
  dropKind,
  exportPng,
  exportText,
  newDocument,
  openDroppedFile,
  openFile,
  openInCurrentWindow,
  pasteClipboardText,
  pasteFromSystem,
  renameDocument,
  revertPlate,
  savePlate,
} from "@/ui/files";
import { resolveMonospace } from "@/ui/fonts";
import { HotkeyBar } from "@/ui/HotkeyBar";
import { HotkeysWindow } from "@/ui/HotkeysWindow";
import { useEditor, useSharedLibrary, useStore } from "@/ui/hooks";
import { DROP_ICON } from "@/ui/icons";
import { useKeyPressedButtons } from "@/ui/keyPress";
import { type MenuActions, MenuBar } from "@/ui/MenuBar";
import { NameDialog } from "@/ui/NameDialog";
import { Sidebar } from "@/ui/panels/Sidebar";
import { ReplaceDefaultsDialog } from "@/ui/ReplaceDefaultsDialog";
import { chooseReferenceImage, isImageFile, loadReferenceFile } from "@/ui/reference";
import { SettingsDialog } from "@/ui/SettingsDialog";
import { StatusBar } from "@/ui/StatusBar";
import { useStrayFocus } from "@/ui/strayFocus";
import { TextStylesWindow } from "@/ui/TextStylesWindow";
import { ThemesWindow } from "@/ui/ThemesWindow";
import { ToolBar } from "@/ui/ToolBar";
import { ToolOptions } from "@/ui/ToolOptions";
import { useUnsavedDialog } from "@/ui/UnsavedDialog";
import {
  isDesktop,
  useAutosave,
  useDesktopMenu,
  useDocumentState,
  useHostFileOpen,
  useKeptReference,
  useMenuState,
  useRecoveredDocument,
  useSharedClipboard,
} from "@/ui/useDesktopMenu";
import { useKeyboard } from "@/ui/useKeyboard";

/**
 * What the label in the middle says while a file is held over the window.
 * Replacing a reference image is not an undo step, so the label says
 * "replace" when there is one to replace.
 */
function dropLabel(kind: DropKind, hasReference: boolean): string {
  if (kind === "image") {
    return hasReference ? "Drop to replace the reference image" : "Drop to set the reference image";
  }
  if (kind === "document") return "Drop to open in the current window";
  return "Unsupported file type";
}

/** Keys that only change what the next key means. */
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

/** Whether a press landed on a control that acts on the click rather than the press. */
function onButton(event: Event): boolean {
  return (
    event.target instanceof Element && event.target.closest("button, [role='button']") !== null
  );
}

/**
 * The file itself, where a browser with file pickers hands it over with a
 * drop, so Save writes it again. Asked for during the drop, the only time
 * it can be: the item is emptied once the event is over.
 */
function droppedFileHandle(
  item: DataTransferItem | undefined,
): Promise<FileSystemFileHandle | null> {
  const ask = (
    item as
      | (DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> })
      | undefined
  )?.getAsFileSystemHandle;
  if (!item || !ask) return Promise.resolve(null);
  return ask
    .call(item)
    .then((handle) => (handle?.kind === "file" ? (handle as FileSystemFileHandle) : null))
    .catch(() => null);
}

export function App(): React.ReactElement {
  const state = useEditor();
  const store = useStore();
  const [dropping, setDropping] = useState<DropKind | null>(null);
  const [canvasSizeOpen, setCanvasSizeOpen] = useState(false);
  const [replacingDefaults, setReplacingDefaults] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [renamingLayer, setRenamingLayer] = useState(false);
  const [renamingDocument, setRenamingDocument] = useState(false);
  const unsavedDialog = useUnsavedDialog();
  const cutDialog = useCutDialog();
  const font = state.plate.font;
  const activeLayer = state.plate.layers.find((layer) => layer.id === state.plate.activeLayerId);

  const actions: MenuActions = useMemo(
    () => ({
      newDocument: () => {
        void newDocument(store);
      },
      open: () => {
        void openFile(store);
      },
      openHere: () => {
        void openInCurrentWindow(store);
      },
      openReference: () => {
        chooseReferenceImage(store);
      },
      save: () => {
        void savePlate(store, false);
      },
      saveAs: () => {
        void savePlate(store, true);
      },
      exportText: (format) => {
        void exportText(store, format);
      },
      exportPng: (scale) => {
        void exportPng(store, font, scale);
      },
      copy: () => {
        void copyToSystem(store, false);
      },
      cut: () => {
        void copyToSystem(store, true);
      },
      paste: () => {
        void pasteFromSystem(store);
      },
      revert: () => {
        void revertPlate(store);
      },
      showCanvasSize: () => {
        setCanvasSizeOpen(true);
      },
      showReplaceDefaults: () => {
        setReplacingDefaults(true);
      },
      renameLayer: () => {
        setRenamingLayer(true);
      },
      renameDocument: () => {
        setRenamingDocument(true);
      },
      showSettings: () => {
        setSettingsOpen(true);
      },
      showAbout: () => {
        setAboutOpen(true);
      },
    }),
    [store, font],
  );

  // Name the default font. Until the machine says which face `monospace`
  // is, the default and a new plate hold the keyword; once it has, they
  // hold that face's name like any other font. Asked on every launch, so
  // nothing is saved that could go stale.
  useEffect(() => {
    let cancelled = false;
    void resolveMonospace().then((family) => {
      if (!cancelled && family) store.resolveDefaultFont(family);
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  // The footer's message answers the last thing done, so the next click or
  // key press lets it go. Caught on the way in, before whatever the press
  // does, so a press that says something new is not wiped by it. A press
  // on the canvas acts on the way down, and a button only on the click,
  // so a button's message goes at its click: let go on the way down, the
  // footer would stand empty for as long as the button is held, and the
  // new message would come in after a gap. A modifier alone is not a
  // press: it is the start of a shortcut.
  useEffect(() => {
    const dismiss = () => store.dismissMessage();
    const onPointerDown = (event: PointerEvent) => {
      if (!onButton(event)) dismiss();
    };
    const onClick = (event: MouseEvent) => {
      if (onButton(event)) dismiss();
    };
    const onKey = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.has(event.key)) dismiss();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("click", onClick, true);
    window.addEventListener("contextmenu", onClick, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("contextmenu", onClick, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [store]);

  useKeyPressedButtons();

  // Appearance, from Settings here or another window's.
  useEffect(() => setAppearanceSetting(state.prefs.appearance), [state.prefs.appearance]);

  // TEMPORARY, see appearancePreview.ts.
  useEffect(() => sayAppearanceWith((message) => store.setMessage(message)), [store]);
  // TEMPORARY, see chromePreview.ts.
  useEffect(() => sayChromeWith((message) => store.setMessage(message)), [store]);

  // Cached data another window clears is cleared here too.
  useEffect(() => followCacheClears(), []);

  useDesktopMenu(store, actions);
  useMenuState(store);
  useHostFileOpen(store);
  useSharedClipboard(store);
  useKeptReference(store);
  useStrayFocus();
  useRecoveredDocument(store);
  useAutosave(store);
  useKeptCopy(store);
  useSharedLibrary();
  useDocumentState(state.fileName, state.filePath, state.dirty);

  useKeyboard(store, {
    ...actions,
    exportPng: useCallback(() => {
      void exportPng(store, font, DEFAULT_PNG_SCALE);
    }, [store, font]),
    copyToSystem: actions.copy,
    cutToSystem: actions.cut,
    pasteFromSystem: actions.paste,
    pasteText: useCallback((text: string) => pasteClipboardText(store, text), [store]),
  });

  // In the browser the tab is the only place a document name can show. On
  // the desktop the host sets the window title. Either way an asterisk
  // after the name says there are unsaved changes.
  useEffect(() => {
    if (isDesktop()) return;
    document.title = `${state.fileName}${state.dirty ? "*" : ""} — ${APP_NAME_PLAIN}`;
  }, [state.fileName, state.dirty]);

  // Warn before losing unsaved work.
  //
  // Browser only. The desktop host runs its own unsaved-changes alert from
  // the window's close handler, and a renderer `beforeunload` that calls
  // preventDefault silently vetoes that close -- so with both in play the
  // alert appears, "Don't Save" is chosen, and the window stays open.
  //
  // Even though the tab keeps a copy: a closed tab is a closed window, and
  // a new tab will not bring its changes back. A reload asks too, since
  // the browser does not say which it is.
  useEffect(() => {
    if (isDesktop() || !state.dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => {
      window.removeEventListener("beforeunload", handler);
    };
  }, [state.dirty]);

  return (
    // The whole window is a drop target for opening files. There is no
    // control here to attach that to, and dropping has a menu equivalent.
    // A picture is not a document, so dropping one sets the reference
    // image instead -- the Reference tool's Load is its equivalent.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above
    <div
      className="app"
      onDragOver={(event) => {
        // Only a file drag opens a document.
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        const kind = dropKind(event.dataTransfer.items?.[0]?.type ?? "");
        // Refused: the system's no-entry cursor, and no drop event.
        if (kind === "refuse") event.dataTransfer.dropEffect = "none";
        setDropping(kind);
      }}
      onDragLeave={(event) => {
        // Left for somewhere outside the window, or the drag was given up.
        // A leave fires on whichever element the pointer was over, which
        // is almost never the window itself, so the target cannot be
        // asked; where the pointer went can. Going from one control to
        // another inside the window is not leaving it.
        const to = event.relatedTarget;
        if (!(to instanceof Node && event.currentTarget.contains(to))) setDropping(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(null);
        const file = event.dataTransfer.files[0];
        if (!file) return;
        if (isImageFile(file)) void loadReferenceFile(store, file, file.name);
        else void openDroppedFile(store, file, droppedFileHandle(event.dataTransfer.items?.[0]));
      }}
      data-dropping={dropping ?? undefined}
    >
      {dropping ? (
        <div className="drop-overlay">
          <div className="drop-label">
            {DROP_ICON[dropping]}
            <div className="drop-label-title">
              {dropLabel(dropping, state.plate.reference !== null)}
            </div>
          </div>
        </div>
      ) : null}
      {/* On the desktop the OS menu bar is the menu; two would be confusing. */}
      {isDesktop() ? null : <MenuBar actions={actions} />}

      {/*
       * The options bar runs across the tools and the canvas, and the
       * panel column runs the window's full height beside it. Photoshop,
       * Affinity and Krita run the bar over the panels instead; this gives
       * the panels the height, as Figma does. The tool the bar names sits
       * at its far left, just above the tools.
       */}
      <div className="workspace">
        <ToolOptions />
        <ToolBar />
        <CanvasView />
        <Sidebar />
      </div>
      <CharacterLookup />

      <HotkeyBar />
      <StatusBar onCanvasSize={actions.showCanvasSize} />

      {canvasSizeOpen ? (
        <CanvasSizeDialog
          onClose={() => {
            setCanvasSizeOpen(false);
          }}
        />
      ) : null}
      {replacingDefaults ? (
        <ReplaceDefaultsDialog
          onClose={() => {
            setReplacingDefaults(false);
          }}
        />
      ) : null}
      {renamingLayer ? (
        <NameDialog
          title="Rename Layer"
          action="Rename"
          initialName={activeLayer?.name ?? ""}
          onSubmit={(name) => {
            store.renameLayer(state.plate.activeLayerId, name.trim());
            return true;
          }}
          onClose={() => {
            setRenamingLayer(false);
          }}
        />
      ) : null}
      {renamingDocument ? (
        <NameDialog
          title="Rename Document"
          action="Rename"
          initialName={documentNameOf(state.fileName)}
          onSubmit={(name) => {
            renameDocument(store, name);
            return true;
          }}
          onClose={() => {
            setRenamingDocument(false);
          }}
        />
      ) : null}
      {state.themesOpen ? (
        <ThemesWindow
          onClose={() => {
            store.closeThemes();
          }}
        />
      ) : null}
      {state.textStylesOpen ? (
        <TextStylesWindow
          onClose={() => {
            store.closeTextStyles();
          }}
        />
      ) : null}
      {state.fontsOpen ? (
        <FontsWindow
          onClose={() => {
            store.closeFonts();
          }}
        />
      ) : null}
      {state.hotkeysOpen ? (
        <HotkeysWindow
          onClose={() => {
            store.closeHotkeys();
          }}
        />
      ) : null}
      {settingsOpen ? (
        <SettingsDialog
          onClose={() => {
            setSettingsOpen(false);
          }}
        />
      ) : null}
      {aboutOpen ? (
        <AboutDialog
          onClose={() => {
            setAboutOpen(false);
          }}
        />
      ) : null}
      {unsavedDialog}
      {cutDialog}
    </div>
  );
}
