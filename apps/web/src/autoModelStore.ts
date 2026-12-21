import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { resolveStorage } from "./lib/storage";

const THREADS_AT_MOST = 500;

interface AutoModelStoreState {
  /** Whether each thread's composer is on Auto, by scoped thread key. Newest last. */
  byThreadKey: Record<string, boolean>;
  /** What a thread with no choice of its own starts on: the last choice made anywhere. */
  lastChoice: boolean;
  setAuto: (threadKey: string, enabled: boolean) => void;
}

/** Auto is a choice of this browser's composer; the server only ever sees the model it picked. */
export const useAutoModelStore = create<AutoModelStoreState>()(
  persist(
    (set) => ({
      byThreadKey: {},
      lastChoice: false,
      setAuto: (threadKey, enabled) =>
        set((state) => {
          const { [threadKey]: _previous, ...rest } = state.byThreadKey;
          const kept = Object.entries(rest).slice(-(THREADS_AT_MOST - 1));
          return {
            byThreadKey: { ...Object.fromEntries(kept), [threadKey]: enabled },
            lastChoice: enabled,
          };
        }),
    }),
    {
      name: "gradespace:auto-model:v1",
      version: 1,
      storage: createJSONStorage(() =>
        resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
      ),
      partialize: (state) => ({ byThreadKey: state.byThreadKey, lastChoice: state.lastChoice }),
    },
  ),
);

export function selectAutoModel(threadKey: string | null) {
  return (state: AutoModelStoreState): boolean =>
    threadKey === null ? false : (state.byThreadKey[threadKey] ?? state.lastChoice);
}
