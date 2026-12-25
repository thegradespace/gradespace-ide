import { useNavigation } from "@react-navigation/native";
import {
  latestStudioSetWrittenByRun,
  STUDIO_ROOT,
  type StudioObservedRun,
  studioManifestHostPath,
  studioRunFinishedWhileWatched,
  studioSetChangedSince,
  studioSetsNamedInCommands,
} from "@t3tools/client-runtime/studio";
import { useEffect, useEffectEvent, useState } from "react";

import { scopedThreadKey } from "../../lib/scopedEntities";
import { filesystemEnvironment } from "../../state/filesystem";
import { useAtomQueryRunner } from "../../state/use-atom-query-runner";
import { useQuietVisibleTurnItems } from "../../state/use-thread-detail";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

/** Opens Studio on the set a run wrote when this screen watched that run finish. */
export function useOpenFinishedStudioSet(input: {
  readonly threadRef: ScopedThreadRef | null;
  readonly latestRun: { readonly runId: string; readonly status: string } | null;
  readonly cwd: string | null;
}) {
  const navigation = useNavigation();
  const turnItems = useQuietVisibleTurnItems(input.threadRef);
  const current: StudioObservedRun = {
    identity:
      input.threadRef === null
        ? null
        : scopedThreadKey(input.threadRef.environmentId, input.threadRef.threadId),
    runId: input.latestRun?.runId ?? null,
    status: input.latestRun?.status ?? null,
  };
  const [observed, setObserved] = useState(current);
  // A fresh object per finish, so the same run finishing again still opens Studio.
  const [finished, setFinished] = useState<{ readonly runId: string } | null>(null);
  if (
    observed.identity !== current.identity ||
    observed.runId !== current.runId ||
    observed.status !== current.status
  ) {
    setObserved(current);
    const runId = studioRunFinishedWhileWatched(observed, current);
    if (runId !== null) setFinished({ runId });
  }

  const getFilesystemMetadata = useAtomQueryRunner(filesystemEnvironment.getMetadata, {
    reportFailure: false,
    refresh: true,
  });
  // A set written by a script leaves no file change, so ask the host which named set changed.
  const setWrittenByCommands = async (ref: ScopedThreadRef, runId: string) => {
    const cwd = input.cwd;
    const named = studioSetsNamedInCommands(
      turnItems.filter((row) => row.item.runId === runId),
    ).slice(0, 8);
    if (cwd === null || named.length === 0) return null;
    const metadata = await getFilesystemMetadata({
      environmentId: ref.environmentId,
      input: { paths: named.map((set) => studioManifestHostPath(cwd, set.setPath)) },
    });
    if (metadata._tag !== "Success") return null;
    return (
      named.find((set, index) => studioSetChangedSince(metadata.value.entries[index], set.sinceMs))
        ?.setPath ?? null
    );
  };
  const openFinishedSet = useEffectEvent(async (runId: string) => {
    const ref = input.threadRef;
    if (ref === null || !navigation.isFocused()) return;
    const setPath =
      latestStudioSetWrittenByRun(turnItems, runId, input.cwd) ??
      (await setWrittenByCommands(ref, runId));
    if (setPath === null || !navigation.isFocused()) return;
    navigation.navigate("ThreadStudioSet", {
      environmentId: String(ref.environmentId),
      threadId: String(ref.threadId),
      set: setPath.slice(STUDIO_ROOT.length + 1),
    });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pushes the Studio route once when a watched run that wrote a set finishes
  useEffect(() => {
    if (finished !== null) void openFinishedSet(finished.runId);
  }, [finished]);
}
