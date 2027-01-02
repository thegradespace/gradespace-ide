import { AuthSessionId, CommandId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

import * as SessionStore from "../auth/SessionStore.ts";
import * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";

/** A request let in just before the removal can still start work just after it. */
const SECOND_LOOK = "10 seconds";

/** Stops what a linked computer's agents still run or have queued here. */
const stopWorkOf = Effect.fn("LinkedWorkStop.stopWorkOf")(function* (
  sessionId: AuthSessionId,
  theirSessions: ReadonlySet<AuthSessionId>,
  look: number,
) {
  const threads = yield* ThreadManagementService.ThreadManagementService;
  const working = yield* threads.getShellSnapshot({ activityCandidatesOnly: true });
  const theirs = working.threads.filter(
    ({ linkOrigin }) =>
      linkOrigin !== undefined &&
      linkOrigin.adopted !== true &&
      theirSessions.has(AuthSessionId.make(linkOrigin.sessionId)),
  );
  yield* Effect.forEach(
    theirs,
    Effect.fnUntraced(
      function* ({ id: threadId, projectId }) {
        const { runs } = yield* threads.getProjectThreadRecords({ projectId, threadId }, ["runs"], {
          runStatuses: ["queued"],
        });
        // Queued messages first, or the next one starts as the running turn ends.
        for (const runId of [...runs.map((run) => run.id), undefined]) {
          yield* threads.interruptThread({
            projectId,
            threadId,
            commandId: CommandId.make(
              `link-removed:${sessionId}:${look}:${threadId}:${runId ?? "active"}`,
            ),
            ...(runId === undefined ? {} : { runId }),
            reason: "The computer that started this was removed",
          });
        }
      },
      (stop, { id: threadId }) =>
        stop.pipe(
          Effect.catch((error) =>
            Effect.logWarning("Could not stop a removed computer's work", {
              errorTag: error._tag,
              threadId,
            }),
          ),
        ),
    ),
    { concurrency: 4, discard: true },
  );
});

/**
 * Someone here removing a linked computer also ends its work, and so does the computer giving up
 * the last session its key has. Linking again gives up an old one while its work goes on.
 */
const onRemoved = Effect.fn("LinkedWorkStop.onRemoved")(
  function* (sessionId: AuthSessionId, byItself: boolean) {
    const sessions = yield* SessionStore.SessionStore;
    // Linking again ends the old session but not its work, which still names it.
    const { sessionIds, keyGone } = yield* sessions.sessionsSharingKeyOf(sessionId);
    if (byItself && !keyGone) return;
    yield* stopWorkOf(sessionId, sessionIds, 1);
    yield* Effect.sleep(SECOND_LOOK);
    yield* stopWorkOf(sessionId, sessionIds, 2);
  },
  Effect.catchCause((cause) =>
    Effect.logWarning("Could not look for a removed computer's work", { cause }),
  ),
);

export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const sessions = yield* SessionStore.SessionStore;
    yield* sessions.streamChanges.pipe(
      Stream.runForEach((change) =>
        change.type === "clientRemoved"
          ? Effect.forkChild(onRemoved(change.sessionId, change.byItself === true))
          : Effect.void,
      ),
      Effect.forkScoped({ startImmediately: true }),
    );
  }),
);
