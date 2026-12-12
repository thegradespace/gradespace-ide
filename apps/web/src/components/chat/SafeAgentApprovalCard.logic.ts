import type {
  SafeAgentApproval,
  SafeAgentApprovalState,
  SafeAgentEnvTone,
  SafeAgentGrant,
  SafeAgentSecretsState,
} from "@t3tools/contracts";
import { msg } from "gt-react";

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

/** The live grant an "Allow for this thread" answer made, so its card can offer Revoke. */
export function safeAgentGrantForApproval(
  approval: SafeAgentApproval,
  grants: ReadonlyArray<SafeAgentGrant>,
): SafeAgentGrant | null {
  if (approval.state !== "allowed_thread") return null;
  return (
    grants.find(
      (grant) =>
        grant.threadId === approval.threadId &&
        grant.agent === approval.agent &&
        grant.projectId === approval.projectId &&
        grant.env.toLowerCase() === approval.env.toLowerCase() &&
        approval.keys.every((key) => grant.keys.includes(key)),
    ) ?? null
  );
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
