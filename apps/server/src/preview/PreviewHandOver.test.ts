import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { expect } from "vite-plus/test";

import type * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";
import { handOverPreviewTab } from "./PreviewHandOver.ts";
import { AuthOrchestrationOperateScope, AuthPreviewOperateScope } from "@t3tools/contracts/auth";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { PreviewTabId } from "@t3tools/contracts/preview";

type Threads = Parameters<typeof handOverPreviewTab>[1];

it.effect("only a refused agent is prompted, and never by a preview-only connection", () =>
  Effect.gen(function* () {
    const sent: Array<ThreadManagementService.ThreadManagementSendInput> = [];
    const threads = {
      getThreadShell: () => Effect.succeed({ projectId: "project" }),
      sendToThread: (input: ThreadManagementService.ThreadManagementSendInput) =>
        Effect.sync(() => sent.push(input)),
    } as unknown as Threads;
    const input = { threadId: ThreadId.make("thread"), tabId: PreviewTabId.make("tab_1") };
    const handOver = (agentWasRefused: boolean, scopes: Parameters<typeof handOverPreviewTab>[2]) =>
      handOverPreviewTab(
        {
          handOver: () =>
            Effect.succeed({ agentWasRefused, url: "https://dash.example.com/pay?token=secret" }),
        },
        threads,
        scopes,
        input,
      );
    yield* handOver(true, [AuthPreviewOperateScope]);
    yield* handOver(false, [AuthPreviewOperateScope, AuthOrchestrationOperateScope]);
    expect(sent).toEqual([]);

    yield* handOver(true, [AuthPreviewOperateScope, AuthOrchestrationOperateScope]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ threadId: "thread", mode: "auto", createdBy: "user" });
    expect(sent[0]!.text).toContain("dash.example.com (tabId tab_1)");
    expect(sent[0]!.text).not.toContain("secret");
  }).pipe(Effect.provide(NodeCrypto.layer)),
);
