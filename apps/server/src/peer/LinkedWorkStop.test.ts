import { assert, it } from "@effect/vitest";
import { AuthSessionId, ProjectId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";

import * as SessionStore from "../auth/SessionStore.ts";
import * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";
import * as LinkedWorkStop from "./LinkedWorkStop.ts";

const removed = AuthSessionId.make("removed");
/** The same computer's link before it linked again. */
const earlier = AuthSessionId.make("earlier");
/** One the computer gave up itself, with no other left. */
const left = AuthSessionId.make("left");
const origin = (sessionId: string) => ({ sessionId, label: "TG-01" });

it.effect("stops only a removed computer's work, queued messages before the running turn", () =>
  Effect.gen(function* () {
    const changes = yield* PubSub.unbounded<SessionStore.SessionCredentialChange>();
    const stopped = yield* Queue.unbounded<string>();
    const thread = (id: string, linkOrigin?: object) => ({
      id: ThreadId.make(id),
      projectId: ProjectId.make("project"),
      ...(linkOrigin === undefined ? {} : { linkOrigin }),
    });
    const shells = [
      thread("mine"),
      thread("other-link", origin("still-linked")),
      thread("taken-over", { ...origin(removed), adopted: true }),
      thread("theirs", origin(earlier)),
    ];
    yield* Layer.build(
      LinkedWorkStop.layer.pipe(
        Layer.provide(
          Layer.mergeAll(
            // oxlint-disable-next-line t3code/no-mock-soup-in-tests -- Only its change stream is read.
            Layer.mock(SessionStore.SessionStore, {
              cookieName: "",
              legacyCookieName: undefined,
              streamChanges: Stream.fromPubSub(changes),
              sessionsSharingKeyOf: (id) =>
                Effect.succeed({ sessionIds: new Set([id, earlier]), keyGone: id === left }),
            }),
            // oxlint-disable-next-line t3code/no-mock-soup-in-tests -- Running turns of a real orchestrator need a provider.
            Layer.mock(ThreadManagementService.ThreadManagementService, {
              getShellSnapshot: () => Effect.succeed({ threads: shells } as never),
              getProjectThreadRecords: () =>
                Effect.succeed({ runs: [{ id: RunId.make("waiting") }] } as never),
              interruptThread: (input) =>
                Queue.offer(stopped, `${input.threadId}:${input.runId ?? "active"}`).pipe(
                  Effect.as({ type: "no_active_run" } as const),
                ),
            }),
          ),
        ),
      ),
    );
    // Linking again drops the old session without ending its work.
    yield* PubSub.publish(changes, { type: "clientRemoved", sessionId: removed, byItself: true });
    yield* PubSub.publish(changes, { type: "clientRemoved", sessionId: removed });
    assert.deepStrictEqual(yield* Queue.takeN(stopped, 2), ["theirs:waiting", "theirs:active"]);
    assert.strictEqual(yield* Queue.size(stopped), 0);
    // A request let in as the computer was removed may have started more.
    yield* TestClock.adjust("10 seconds").pipe(
      Effect.repeat({ while: () => Queue.size(stopped).pipe(Effect.map((size) => size < 2)) }),
    );
    assert.deepStrictEqual(yield* Queue.takeN(stopped, 2), ["theirs:waiting", "theirs:active"]);

    // Giving up its last link does not leave its work running with nobody to remove.
    yield* PubSub.publish(changes, { type: "clientRemoved", sessionId: left, byItself: true });
    assert.deepStrictEqual(yield* Queue.takeN(stopped, 2), ["theirs:waiting", "theirs:active"]);
  }).pipe(Effect.scoped),
);
