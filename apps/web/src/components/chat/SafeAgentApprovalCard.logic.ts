import { msg } from "gt-react";
import type {
  SafeAgentApproval,
  SafeAgentApprovalState,
  SafeAgentEnvTone,
  SafeAgentGrant,
  SafeAgentGrantEndReason,
  SafeAgentSecretsState,
} from "@t3tools/contracts/safeAgentSecrets";

/** Answered cards stay in the thread for their result; older ones drop off. */
const ANSWERED_CARDS_SHOWN = 3;

/** Waiting requests first (oldest first), then the most recent answered ones for this thread. */
export function safeAgentThreadApprovals(
  state: SafeAgentSecretsState | null,
  threadId: string,
  dismissed: ReadonlySet<string>,
): ReadonlyArray<SafeAgentApproval> {
  if (state === null) return [];
  const forThread = state.approvals.filter((approval) => approval.threadId === threadId);
  const pending = forThread.filter((approval) => approval.state === "pending");
  const answered = forThread
    .filter((approval) => approval.state !== "pending" && !dismissed.has(approval.approvalId))
    .slice(-ANSWERED_CARDS_SHOWN);
  return [...answered, ...pending];
}

/** What became of an "Allow for this thread" answer: its grant still lasts, or it has ended. */
export type SafeAgentThreadAnswer =
  | { readonly kind: "live"; readonly grantId: string; readonly expiresAt: string }
  | { readonly kind: "ended"; readonly reason: SafeAgentGrantEndReason | null };

/**
 * A version 2 broker names the grant an answer made and says when it ends; a version 1 broker
 * doesn't, so the grant is found by what it covers. Null for answers that weren't for the thread.
 */
export function safeAgentThreadAnswer(
  approval: SafeAgentApproval,
  grants: ReadonlyArray<SafeAgentGrant>,
  nowMs: number,
): SafeAgentThreadAnswer | null {
  if (approval.state !== "allowed_thread") return null;
  if (approval.grantEnded !== undefined) return { kind: "ended", reason: approval.grantEnded };
  const grant =
    approval.grantId !== undefined
      ? grants.find((item) => item.grantId === approval.grantId)
      : grants.find(
          (item) =>
            item.threadId === approval.threadId &&
            item.agent === approval.agent &&
            item.projectId === approval.projectId &&
            item.env.toLowerCase() === approval.env.toLowerCase() &&
            approval.keys.every((key) => item.keys.includes(key)),
        );
  // A named grant may not be in the list yet: the answer arrives just before it.
  const grantId = grant?.grantId ?? approval.grantId;
  const expiresAt = grant?.expiresAt ?? approval.grantExpiresAt;
  if (grantId === undefined || expiresAt === undefined) return { kind: "ended", reason: null };
  const expiresMs = Date.parse(expiresAt);
  if (Number.isFinite(expiresMs) && expiresMs <= nowMs) return { kind: "ended", reason: "expired" };
  return { kind: "live", grantId, expiresAt };
}

/** The command as a person would type it; arguments with spaces or quotes are single-quoted. */
export function safeAgentCommandLine(argv: ReadonlyArray<string>): string {
  return argv
    .map((arg) =>
      arg !== "" && /^[A-Za-z0-9_@%+=:,./-]+$/.test(arg)
        ? arg
        : `'${arg.replaceAll("'", `'\\''`)}'`,
    )
    .join(" ");
}

export function safeAgentEnvBadgeVariant(tone: SafeAgentEnvTone) {
  switch (tone) {
    case "prd":
      return "error" as const;
    case "stg":
      return "warning" as const;
    case "dev":
      return "success" as const;
    case "oth":
      return "outline" as const;
  }
}

export const SAFE_AGENT_RESULT_LABELS: Record<
  Exclude<SafeAgentApprovalState, "pending">,
  string
> = {
  allowed_once: msg("Allowed once"),
  allowed_thread: msg("Allowed for this thread"),
  denied: msg("Denied"),
  expired: msg("Expired: nobody answered in 10 minutes"),
  withdrawn: msg("Withdrawn by the agent"),
  thread_ended: msg("Ended with the thread"),
  broker_stopped: msg("Ended: the agent broker stopped"),
};

/** How an "Allow for this thread" card reads once its grant has ended. */
export const SAFE_AGENT_GRANT_ENDED_LABELS: Record<SafeAgentGrantEndReason | "unknown", string> = {
  expired: msg("Allowed for this thread, now expired"),
  revoked: msg("Allowed for this thread, now revoked"),
  thread_ended: msg("Allowed for this thread, ended with the thread"),
  broker_stopped: msg("Allowed for this thread, ended when the agent broker stopped"),
  unknown: msg("Allowed for this thread, now ended"),
};
