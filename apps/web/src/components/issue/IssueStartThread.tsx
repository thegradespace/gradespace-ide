import { buildIssueThreadPrompt } from "@t3tools/client-runtime/issue-thread-task";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  ChevronDownIcon,
  FolderGit2Icon,
  GitBranchIcon,
  MessageSquarePlusIcon,
} from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { useComposerDraftStore, type DraftThreadEnvMode } from "~/composerDraftStore";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useThreadShell } from "~/state/entities";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";

import { readableFailure } from "../pullRequest/pullRequestDetail.logic";
import { writeHandoffToComposer } from "../pullRequest/usePullRequestActions";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { toastManager } from "../ui/toast";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { threadIssueKeysEqual, type IssueDetail, type IssueRef } from "@t3tools/contracts/issue";

/** Starts work on an issue: a new thread with the issue in its composer, linked on first send. */
export function IssueStartThread({
  environmentId,
  reference,
  issue,
  threadRef,
}: {
  environmentId: EnvironmentId;
  reference: IssueRef & { readonly host: string };
  issue: Pick<IssueDetail, "url" | "displayKey" | "title" | "body">;
  threadRef: ScopedThreadRef | null;
}) {
  const gt = useGT();
  const m = useMessages();
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const newThread = useNewThreadHandler();
  const openThread = useThreadShell(threadRef?.environmentId === environmentId ? threadRef : null);
  const link = useAtomCommand(threadEnvironment.linkIssue, { reportFailure: false });
  const [pending, setPending] = useState(false);
  if (!canOperate) return null;

  const key = {
    tracker: reference.tracker,
    host: reference.host,
    scope: reference.scope,
    key: reference.key,
  };
  const linkFields = { ...key, url: issue.url, displayKey: issue.displayKey, title: issue.title };
  const task = { prompt: buildIssueThreadPrompt(issue) };
  const inComposer = () =>
    toastManager.add({
      type: "success",
      title: m(msg("Issue added to the composer")),
      description: m(msg("Read it over, then send.")),
    });

  const startIn = async (envMode: DraftThreadEnvMode) => {
    if (pending) return;
    setPending(true);
    const opened = await newThread(scopeProjectRef(environmentId, reference.projectId), {
      envMode,
    }).then(
      (session) => session,
      () => null,
    );
    setPending(false);
    if (opened === null) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not open a thread")),
        description: m(msg("Try again from the project, or open a thread first.")),
      });
      return;
    }
    useComposerDraftStore
      .getState()
      .setDraftThreadContext(opened.draftId, { pendingIssue: linkFields });
    writeHandoffToComposer(opened.draftId, task);
    inComposer();
  };

  const addToOpenThread = async () => {
    if (pending || openThread === null || threadRef === null) return;
    writeHandoffToComposer(threadRef, task);
    inComposer();
    if ((openThread.issues ?? []).some((existing) => threadIssueKeysEqual(existing, key))) return;
    setPending(true);
    const result = await link({
      environmentId,
      input: {
        threadId: openThread.id,
        ...linkFields,
        projectId: reference.projectId,
        source: "manual",
      },
    });
    setPending(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: m(msg("Could not link the issue")),
        description: readableFailure(
          squashAtomCommandFailure(result),
          m(msg("The server refused it.")),
        ),
      });
    }
  };

  return (
    <Menu>
      <MenuTrigger
        disabled={pending}
        render={<Button size="xs" variant="outline" aria-label={gt`Start a thread`} />}
      >
        <MessageSquarePlusIcon aria-hidden className="size-3.5" />
        <span className="max-sm:hidden">
          <T>Start a thread</T>
        </span>
        <ChevronDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        <MenuItem onClick={() => void startIn("worktree")}>
          <GitBranchIcon className="mt-1 size-3.5 shrink-0 self-start" />
          <span className="flex min-w-0 flex-col">
            <span>
              <T>In a separate worktree</T>
            </span>
            <span className="text-xs text-muted-foreground">
              <T>Its own folder and branch. Nothing you have open moves.</T>
            </span>
          </span>
        </MenuItem>
        <MenuItem onClick={() => void startIn("local")}>
          <FolderGit2Icon className="mt-1 size-3.5 shrink-0 self-start" />
          <span className="flex min-w-0 flex-col">
            <span>
              <T>In this repository</T>
            </span>
            <span className="text-xs text-muted-foreground">
              <T>On the branch that is checked out now.</T>
            </span>
          </span>
        </MenuItem>
        {openThread !== null ? (
          <MenuItem onClick={() => void addToOpenThread()}>
            <MessageSquarePlusIcon className="mt-1 size-3.5 shrink-0 self-start" />
            <span className="flex min-w-0 flex-col">
              <span>
                <T>Add to this thread</T>
              </span>
              <span className="text-xs text-muted-foreground">
                <T>Puts the issue in this thread's composer and links it.</T>
              </span>
            </span>
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
