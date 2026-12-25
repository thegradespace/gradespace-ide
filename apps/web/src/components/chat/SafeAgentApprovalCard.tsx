import { useAtomValue } from "@effect/atom-react";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { T, Var, part, plural, useGT, useMessages } from "gt-react";
import { CheckIcon, KeyRoundIcon, MinusIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

import { useNowAfter } from "../../hooks/useDeadline";
import { useClientSettings } from "../../hooks/useSettings";
import { useEnvironmentScope } from "../../state/session";
import { useEnvironmentQuery } from "../../state/query";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatUpcomingTimestamp } from "../../timestampFormat";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  SAFE_AGENT_GRANT_ENDED_LABELS,
  SAFE_AGENT_RESULT_LABELS,
  type SafeAgentThreadAnswer,
  safeAgentCommandLine,
  safeAgentEnvBadgeVariant,
  safeAgentThreadAnswer,
  safeAgentThreadApprovals,
} from "./SafeAgentApprovalCard.logic";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  SafeAgentApproval,
  SafeAgentDecision,
  SafeAgentGrant,
} from "@t3tools/contracts/safeAgentSecrets";

/** A thread answer as the card shows it, with its grant's end time ready to read. */
export type SafeAgentThreadAnswerView =
  | Extract<SafeAgentThreadAnswer, { readonly kind: "ended" }>
  | (Extract<SafeAgentThreadAnswer, { readonly kind: "live" }> & { readonly until: string });

/** Gradespace Safe's requests to use secrets in this thread, answered over the IDE's approver connection. */
export function SafeAgentApprovals(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: string;
}) {
  const serverConfig = useAtomValue(environmentServerConfigsAtom).get(props.environmentId);
  const canAnswer = useEnvironmentScope(props.environmentId, AuthSettingsWriteScope);
  if (serverConfig?.environment.capabilities.safeAgentSecrets !== true || !canAnswer) return null;
  return <SafeAgentApprovalList environmentId={props.environmentId} threadId={props.threadId} />;
}

function SafeAgentApprovalList(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: string;
}) {
  const m = useMessages();
  const { data: state } = useEnvironmentQuery(
    serverEnvironment.safeAgentSecrets({ environmentId: props.environmentId, input: {} }),
    m,
  );
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const approvals = safeAgentThreadApprovals(state, props.threadId, dismissed);
  if (state === null || approvals.length === 0) return null;
  return (
    <div className="mb-2 flex min-w-0 flex-col gap-2">
      {approvals.map((approval) => (
        <ConnectedSafeAgentApprovalCard
          key={approval.approvalId}
          environmentId={props.environmentId}
          approval={approval}
          grants={state.grants}
          onDismiss={() => setDismissed((current) => new Set([...current, approval.approvalId]))}
        />
      ))}
    </div>
  );
}

function ConnectedSafeAgentApprovalCard(props: {
  readonly environmentId: EnvironmentId;
  readonly approval: SafeAgentApproval;
  readonly grants: ReadonlyArray<SafeAgentGrant>;
  readonly onDismiss: () => void;
}) {
  const gt = useGT();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  // Re-render once when the grant's end time passes, so the card stops offering Revoke.
  const lasting = safeAgentThreadAnswer(props.approval, props.grants, 0);
  const nowMs = useNowAfter(lasting?.kind === "live" ? Date.parse(lasting.expiresAt) : null);
  const answer = safeAgentThreadAnswer(props.approval, props.grants, nowMs);
  const threadAnswer: SafeAgentThreadAnswerView | null =
    answer?.kind === "live"
      ? { ...answer, until: formatUpcomingTimestamp(answer.expiresAt, timestampFormat) }
      : answer;
  const decide = useAtomCommand(serverEnvironment.decideSafeAgentSecrets, {
    label: "answer Gradespace Safe request",
    reportFailure: false,
  });
  const revoke = useAtomCommand(serverEnvironment.revokeSafeAgentGrant, {
    label: "revoke Gradespace Safe grant",
    reportFailure: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Two clicks can land before a render.
  const inFlight = useRef(false);

  const run = async (action: () => ReturnType<typeof decide>, fallback: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const result = await action().finally(() => {
      inFlight.current = false;
      setBusy(false);
    });
    if (result._tag === "Success" || isAtomCommandInterrupted(result)) return;
    const failure = squashAtomCommandFailure(result);
    setError(failure instanceof Error ? failure.message : fallback);
  };

  return (
    <SafeAgentApprovalCard
      approval={props.approval}
      threadAnswer={threadAnswer}
      busy={busy}
      error={error}
      onDecide={(decision) =>
        void run(
          () =>
            decide({
              environmentId: props.environmentId,
              input: { approvalId: props.approval.approvalId, decision },
            }),
          gt`Couldn't send your answer to Gradespace Safe.`,
        )
      }
      onRevoke={(grantId) =>
        void run(
          () => revoke({ environmentId: props.environmentId, input: { grantId } }),
          gt`Couldn't revoke the approval.`,
        )
      }
      onDismiss={props.onDismiss}
    />
  );
}

export function SafeAgentApprovalCard(props: {
  readonly approval: SafeAgentApproval;
  /** For an "Allow for this thread" answer: whether its grant lasts, and until when. */
  readonly threadAnswer: SafeAgentThreadAnswerView | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onDecide: (decision: SafeAgentDecision) => void;
  readonly onRevoke: (grantId: string) => void;
  readonly onDismiss: () => void;
}) {
  const { approval } = props;
  const gt = useGT();
  const m = useMessages();
  const count = approval.keys.length;
  const titleId = `safe-agent-${approval.approvalId}`;
  const env = (
    <Badge variant={safeAgentEnvBadgeVariant(approval.envTone)} className="align-middle">
      {approval.env}
    </Badge>
  );

  if (approval.state !== "pending") {
    const allowed = approval.state === "allowed_once" || approval.state === "allowed_thread";
    const Icon = allowed ? CheckIcon : MinusIcon;
    const answer = props.threadAnswer;
    const live = answer?.kind === "live" ? answer : null;
    const label =
      answer === null
        ? m(SAFE_AGENT_RESULT_LABELS[approval.state])
        : answer.kind === "live"
          ? gt`Allowed for this thread until ${{ time: answer.until }}`
          : m(SAFE_AGENT_GRANT_ENDED_LABELS[answer.reason ?? "unknown"]);
    return (
      <section
        aria-labelledby={titleId}
        data-safe-agent-state={approval.state}
        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border/60 bg-card px-3 py-2 text-xs"
      >
        <Icon
          aria-hidden
          className={
            allowed ? "size-3.5 shrink-0 text-success" : "size-3.5 shrink-0 text-icon-muted"
          }
        />
        <p id={titleId} className="min-w-0 flex-1 wrap-anywhere text-foreground">
          <span className="font-medium">{label}</span>
          <span className="text-muted-foreground">
            {" · "}
            {gt`${{ agent: approval.agent }}, ${plural(
              { count },
              {
                one: part`${{ count }} secret`,
                other: part`${{ count }} secrets`,
              },
            )} from ${{ project: approval.project }}`}
          </span>{" "}
          {env}
        </p>
        {props.error !== null ? (
          <p role="alert" className="w-full text-destructive">
            {props.error}
          </p>
        ) : null}
        <div className="flex items-center gap-1">
          {live !== null ? (
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={props.busy}
              onClick={() => props.onRevoke(live.grantId)}
            >
              <T>Revoke</T>
            </Button>
          ) : null}
          <Button
            type="button"
            size="icon-xs"
            variant="ghost-muted"
            onClick={props.onDismiss}
            aria-label={gt`Hide this result`}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
      </section>
    );
  }

  const prodLike = !approval.choices.includes("thread");
  return (
    <section
      aria-labelledby={titleId}
      data-safe-agent-state="pending"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 id={titleId} className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <KeyRoundIcon className="size-3.5 shrink-0 text-icon-muted" aria-hidden />
          {gt`Allow ${{ agent: approval.agent }} to use ${plural(
            { count },
            {
              one: part`${{ count }} secret`,
              other: part`${{ count }} secrets`,
            },
          )}?`}
        </h3>
        <p className="text-xs text-muted-foreground">
          <T>
            For this command, from{" "}
            <strong className="text-foreground">
              <Var>{approval.project}</Var>
            </strong>{" "}
            <Var>{env}</Var>. <Var>{approval.agent}</Var> only sees masked output.
          </T>
        </p>
      </div>
      <div className="min-w-0">
        <pre className="max-h-40 overflow-y-auto rounded-md bg-muted px-2.5 py-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere text-foreground">
          <span aria-hidden className="text-muted-foreground">
            ${" "}
          </span>
          {safeAgentCommandLine(approval.argv)}
        </pre>
        <p className="mt-1 font-mono text-2xs wrap-anywhere text-muted-foreground">
          {approval.cwd}
        </p>
      </div>
      <ul
        aria-label={gt`Secrets`}
        className="min-w-0 divide-y divide-border overflow-hidden rounded-md border border-border font-mono text-xs"
      >
        {approval.keys.map((key) => (
          <li key={key} className="flex min-w-0 items-center justify-between gap-3 px-2.5 py-1.5">
            <span className="min-w-0 wrap-anywhere text-foreground">{key}</span>
            <span className="shrink-0 text-muted-foreground" aria-hidden>
              ••••••
            </span>
            <span className="sr-only">
              <T>value hidden</T>
            </span>
          </li>
        ))}
      </ul>
      {props.error !== null ? (
        <p role="alert" className="text-xs text-destructive">
          {props.error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={props.busy}
          onClick={() => props.onDecide("once")}
        >
          <T>Allow once</T>
        </Button>
        {prodLike ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={props.busy}
            onClick={() => props.onDecide("thread")}
          >
            <T>Allow for this thread</T>
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="destructive-outline"
          disabled={props.busy}
          onClick={() => props.onDecide("deny")}
        >
          <T>Deny</T>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {prodLike ? (
          <T>
            Production environments are asked about every time, so they can only be allowed once.
          </T>
        ) : (
          <T>
            “For this thread” ends when the thread is closed or after 8 hours. Production always
            asks each time.
          </T>
        )}
      </p>
    </section>
  );
}
