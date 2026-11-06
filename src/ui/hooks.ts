import { useSyncExternalStore } from "react";
import { store } from "@/state/store";
import type { EditorState } from "@/state/types";

/** Subscribe to the editor state. */
export function useEditor(): EditorState {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** The shared store instance, for handlers that only need to act. */
export function useStore(): typeof store {
  return store;
}

export type { EditorState };
