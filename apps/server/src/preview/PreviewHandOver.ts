import * as Effect from "effect/Effect";
import * as SecureRandom from "effect/crypto/SecureRandom";

import type * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";
import type * as ServerBrowser from "./ServerBrowser.ts";
import { AuthOrchestrationOperateScope, type AuthEnvironmentScope } from "@t3tools/contracts/auth";
import { CommandId, MessageId } from "@t3tools/contracts/baseSchemas";
import type { PreviewHandOverInput } from "@t3tools/contracts/preview";

const hostOf = (url: string | null) => {
  const host = url === null ? "" : (URL.parse(url)?.host ?? "");
  return host === "" ? "" : ` on ${host}`;
};

/**
 * Gives the tab to the thread's agent. An agent that was refused it has usually ended its turn
 * by now, so it also gets a message to carry on.
 */
export const handOverPreviewTab = Effect.fn("PreviewHandOver.handOverPreviewTab")(function* (
  browser: Pick<ServerBrowser.ServerBrowser["Service"], "handOver">,
  threads: Pick<
    ThreadManagementService.ThreadManagementService["Service"],
    "getThreadShell" | "sendToThread"
  >,
  scopes: ReadonlyArray<AuthEnvironmentScope>,
  input: PreviewHandOverInput,
) {
  const { agentWasRefused, url } = yield* browser.handOver(input);
  // Preview access alone must not be a way to prompt the agent.
  if (!agentWasRefused || !scopes.includes(AuthOrchestrationOperateScope)) return;
  const random = yield* SecureRandom.SecureRandom;
  yield* Effect.gen(function* () {
    const thread = yield* threads.getThreadShell(input.threadId);
    if (thread === null) return;
    yield* threads.sendToThread({
      projectId: thread.projectId,
      threadId: input.threadId,
      commandId: CommandId.make(yield* random.uuidV4()),
      messageId: MessageId.make(yield* random.uuidV4()),
      text: `I've handed you the browser tab${hostOf(url)} (tabId ${input.tabId}). Take a fresh snapshot and carry on with what you needed it for.`,
      attachments: [],
      mode: "auto",
      createdBy: "user",
      creationSource: "web",
    });
  }).pipe(
    // The tab is already the agent's; the user can still ask it to continue.
    Effect.catch((cause) =>
      Effect.logWarning("could not tell the agent about its browser tab", { cause }),
    ),
  );
});
