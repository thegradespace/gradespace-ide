import { create } from "zustand";
import type { CodeReviewFinding, CodeReviewResult } from "@t3tools/contracts/review";

export type DiffReviewFindingState = "open" | "sent" | "dismissed";

export type DiffReviewEntry =
  | { readonly status: "running" }
  | { readonly status: "failed"; readonly message: string }
  | {
      readonly status: "done";
      readonly result: CodeReviewResult;
      readonly selected: ReadonlyArray<string>;
      readonly states: Readonly<Record<string, DiffReviewFindingState>>;
    };

interface DiffReviewStoreState {
  entries: Record<string, DiffReviewEntry>;
  start: (key: string) => void;
  fail: (key: string, message: string) => void;
  finish: (key: string, result: CodeReviewResult) => void;
  toggle: (key: string, findingId: string, selected: boolean) => void;
  setState: (key: string, findingIds: ReadonlyArray<string>, state: DiffReviewFindingState) => void;
  clear: (key: string) => void;
}

/** Nits start unticked so "Fix selected" asks only for what is worth a turn. */
export function defaultSelection(findings: ReadonlyArray<CodeReviewFinding>): string[] {
  return findings.filter((finding) => finding.kind !== "nit").map((finding) => finding.id);
}

function updateDone(
  state: DiffReviewStoreState,
  key: string,
  update: (
    entry: Extract<DiffReviewEntry, { status: "done" }>,
  ) => Partial<Extract<DiffReviewEntry, { status: "done" }>>,
) {
  const entry = state.entries[key];
  if (entry?.status !== "done") return state;
  return { entries: { ...state.entries, [key]: { ...entry, ...update(entry) } } };
}

// Session-only: a review describes the diff as it was, so it is not worth keeping across reloads.
export const useDiffReviewStore = create<DiffReviewStoreState>()((set) => ({
  entries: {},
  start: (key) => set((state) => ({ entries: { ...state.entries, [key]: { status: "running" } } })),
  fail: (key, message) =>
    set((state) => ({ entries: { ...state.entries, [key]: { status: "failed", message } } })),
  finish: (key, result) =>
    set((state) => ({
      entries: {
        ...state.entries,
        [key]: {
          status: "done",
          result,
          selected: defaultSelection(result.findings),
          states: {},
        },
      },
    })),
  toggle: (key, findingId, selected) =>
    set((state) =>
      updateDone(state, key, (entry) => ({
        selected: selected
          ? [...entry.selected.filter((id) => id !== findingId), findingId]
          : entry.selected.filter((id) => id !== findingId),
      })),
    ),
  setState: (key, findingIds, next) =>
    set((state) =>
      updateDone(state, key, (entry) => ({
        selected:
          next === "open"
            ? entry.selected
            : entry.selected.filter((id) => !findingIds.includes(id)),
        states: {
          ...entry.states,
          ...Object.fromEntries(findingIds.map((id) => [id, next])),
        },
      })),
    ),
  clear: (key) =>
    set((state) => {
      const { [key]: _removed, ...entries } = state.entries;
      return { entries };
    }),
}));
