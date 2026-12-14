import { useLocale, useMessages } from "gt-react";
import { useState } from "react";
import type { MessageResolver } from "../../i18n/messages";
import {
  computeStableMessagesTimelineRows,
  handoffRunsSignature,
  type MessagesTimelineRowsInput,
  sameRowsInput,
  deriveMessagesTimelineRowsWithState,
  type StableMessagesTimelineRowsState,
  type MessagesTimelineRow,
} from "./MessagesTimeline.logic";
import { type HandoffTimelineRun } from "./V2LifecycleRow";
import type { TimelineEntry } from "../../session-logic";
import { collectStudioTurnSets, type StudioTurnSet } from "../studio/studioTurnSets.logic";

const EMPTY_TIMELINE_RUNS: ReadonlyArray<HandoffTimelineRun> = [];

function createHandoffRunsProjector() {
  let source: ReadonlyArray<HandoffTimelineRun> | null = null;
  let signature = "";
  let value: ReadonlyArray<HandoffTimelineRun> = EMPTY_TIMELINE_RUNS;
  return (runs: ReadonlyArray<HandoffTimelineRun>): ReadonlyArray<HandoffTimelineRun> => {
    if (source === runs) return value;
    const nextSignature = handoffRunsSignature(runs);
    if (nextSignature !== signature) {
      signature = nextSignature;
      value = runs.map((run) => ({
        id: run.id,
        ordinal: run.ordinal,
        providerInstanceId: run.providerInstanceId,
        modelSelection: run.modelSelection,
      }));
    }
    source = runs;
    return value;
  };
}

export function useStableHandoffRuns(
  runs: ReadonlyArray<HandoffTimelineRun>,
): ReadonlyArray<HandoffTimelineRun> {
  const [project] = useState(createHandoffRunsProjector);
  return project(runs);
}

interface TimelineRowsEntry {
  readonly identity: string;
  readonly locale: string;
  readonly projection: ReturnType<typeof deriveMessagesTimelineRowsWithState>;
}

function createRowsProjector() {
  let current: TimelineRowsEntry | undefined;
  // Retain derived rows only while their exact timelineEntries array stays alive.
  const cachedByEntries = new WeakMap<
    MessagesTimelineRowsInput["timelineEntries"],
    TimelineRowsEntry
  >();
  return (
    identity: string,
    locale: string,
    input: MessagesTimelineRowsInput,
    resolve: MessageResolver,
  ) => {
    if (current?.identity !== identity) {
      if (current && current.projection.input.timelineEntries.length > 0) {
        cachedByEntries.set(current.projection.input.timelineEntries, current);
      }
      current = cachedByEntries.get(input.timelineEntries);
    }
    const previous =
      current?.identity === identity && current.locale === locale ? current.projection : null;
    if (previous && sameRowsInput(previous.input, input)) return previous.rows;
    const projection = deriveMessagesTimelineRowsWithState(input, previous, resolve);
    current = { identity, locale, projection };
    return projection.rows;
  };
}

/**
 * Rows derived from the previous projection of the same list, so a streamed
 * text update patches its message rows instead of deriving every row again.
 */
export function useIncrementalTimelineRows(
  identity: string,
  input: MessagesTimelineRowsInput,
): MessagesTimelineRow[] {
  // Keyed on the locale: without a GTProvider, useMessages() returns a new function every render.
  const locale = useLocale();
  const resolve = useMessages();
  const [project] = useState(createRowsProjector);
  return project(identity, locale, { ...input, locale }, resolve);
}

function createStableRowsProjector() {
  let currentIdentity = "";
  let currentSource: MessagesTimelineRow[] | null = null;
  let currentStable: StableMessagesTimelineRowsState = { byId: new Map(), result: [] };
  const cachedBySource = new WeakMap<
    MessagesTimelineRow[],
    { readonly identity: string; readonly stable: StableMessagesTimelineRowsState }
  >();
  return (rows: MessagesTimelineRow[], identity: string): MessagesTimelineRow[] => {
    if (currentIdentity === identity && currentSource === rows) {
      return currentStable.result;
    }
    if (currentIdentity !== identity) {
      if (currentSource && currentSource.length > 0) {
        cachedBySource.set(currentSource, { identity: currentIdentity, stable: currentStable });
      }
      const restored = cachedBySource.get(rows);
      if (restored && restored.identity === identity) {
        currentIdentity = identity;
        currentSource = rows;
        currentStable = restored.stable;
        return currentStable.result;
      }
    }
    const stable = computeStableMessagesTimelineRows(
      rows,
      currentIdentity === identity ? currentStable : { byId: new Map(), result: [] },
    );
    currentIdentity = identity;
    currentSource = rows;
    currentStable = stable;
    return stable.result;
  };
}

export function useStableRows(
  rows: MessagesTimelineRow[],
  identity: string,
): MessagesTimelineRow[] {
  const [project] = useState(createStableRowsProjector);
  return project(rows, identity);
}

const NO_STUDIO_TURN_SETS: ReadonlyMap<string, ReadonlyArray<StudioTurnSet>> = new Map();

/** Studio sets per reply; keeps one map while they are unchanged so rows do not re-render. */
export function useStableStudioTurnSets(
  timelineEntries: ReadonlyArray<TimelineEntry>,
  cwd: string | undefined,
): ReadonlyMap<string, ReadonlyArray<StudioTurnSet>> {
  const [state, setState] = useState<{
    readonly source: ReadonlyArray<TimelineEntry> | null;
    readonly cwd: string | undefined;
    readonly signature: string;
    readonly value: ReadonlyMap<string, ReadonlyArray<StudioTurnSet>>;
  }>({ source: null, cwd: undefined, signature: "", value: NO_STUDIO_TURN_SETS });
  if (state.source === timelineEntries && state.cwd === cwd) return state.value;
  const rows = timelineEntries.flatMap((entry) => {
    const projected =
      entry.kind === "work"
        ? entry.entry.projectedItem
        : entry.kind === "message"
          ? entry.projectedItem
          : undefined;
    return projected === undefined ? [] : [projected];
  });
  const next = collectStudioTurnSets(rows, cwd ?? null);
  const signature = JSON.stringify([...next]);
  const value = signature === state.signature ? state.value : next;
  setState({ source: timelineEntries, cwd, signature, value });
  return value;
}
