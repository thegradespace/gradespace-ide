import { StackActions, useNavigation } from "@react-navigation/native";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { buildIssueThreadPrompt } from "@t3tools/client-runtime/issue-thread-task";
import { settlePromise, squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";

import * as Dialog from "../../components/ui/Dialog";
import { useEnvironmentScope } from "../../state/session";
import {
  createNewTaskDraft,
  setComposerDraftText,
  updateComposerDraftSettings,
  waitForComposerDraftsLoaded,
} from "../../state/use-composer-drafts";
import { usePullRequestConnected } from "../pull-requests/usePullRequestConnected";
import { issueTarget, type IssueParams } from "./issueParams";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { IssueDetail } from "@t3tools/contracts/issue";
import * as AsyncResult from "effect/reactivity/AsyncResult";

/**
 * Opens a new thread with the issue as its first message, left unsent. The draft carries the
 * issue so the thread is linked to it once that message is delivered.
 */
export function useStartIssueThread(params: IssueParams, detail: IssueDetail | null | undefined) {
  const gt = useGT();
  const m = useMessages();
  const navigation = useNavigation();
  const target = issueTarget(params);
  const connected = usePullRequestConnected(params.environmentId);
  const canOperate = useEnvironmentScope(target.environmentId, AuthOrchestrationOperateScope);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!detail || pending.current) return;
    pending.current = true;
    setBusy(true);
    const result = await settlePromise(async () => {
      await waitForComposerDraftsLoaded();
      const draftKey = createNewTaskDraft({
        environmentId: target.environmentId,
        projectId: target.input.projectId,
      });
      updateComposerDraftSettings(draftKey, {
        pendingIssue: {
          tracker: detail.tracker,
          host: detail.host,
          scope: detail.scope,
          key: detail.key,
          url: detail.url,
          displayKey: detail.displayKey,
          title: detail.title,
        },
      });
      setComposerDraftText(draftKey, buildIssueThreadPrompt(detail));
      navigation.dispatch(
        StackActions.push("Thread", {
          draft: { draftId: draftKey, title: gt`Work on ${{ issue: detail.displayKey }}` },
        }),
      );
    });
    pending.current = false;
    setBusy(false);
    if (AsyncResult.isFailure(result)) {
      const cause = squashAtomCommandFailure(result);
      Dialog.alert(
        gt`Couldn't open a thread`,
        cause instanceof Error ? (errorDisplayMessage(cause, m) ?? cause.message) : gt`Try again.`,
      );
    }
  };

  // Offline drafts queue like any new thread; a connected device needs leave to run agents.
  return { canStart: detail != null && (!connected || canOperate), busy, start };
}
