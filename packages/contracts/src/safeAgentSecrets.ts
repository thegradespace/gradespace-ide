import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString } from "./baseSchemas.ts";

/**
 * Gradespace Safe agent secrets: the IDE answers `gsafe agent serve`'s approval requests (Safe's
 * docs/agent-protocol.md). Names only; no message here ever carries a secret's value.
 */
export const SafeAgentEnvTone = Schema.Literals(["dev", "stg", "prd", "oth"]);
export type SafeAgentEnvTone = typeof SafeAgentEnvTone.Type;

export const SafeAgentDecision = Schema.Literals(["once", "thread", "deny"]);
export type SafeAgentDecision = typeof SafeAgentDecision.Type;

/** `pending` until a person answers, then how the request ended. */
export const SafeAgentApprovalState = Schema.Literals([
  "pending",
  "allowed_once",
  "allowed_thread",
  "denied",
  "expired",
  "withdrawn",
  "thread_ended",
  "broker_stopped",
]);
export type SafeAgentApprovalState = typeof SafeAgentApprovalState.Type;

/** Why an "Allow for this thread" grant ended (broker protocol version 2, `grant_ended`). */
export const SafeAgentGrantEndReason = Schema.Literals([
  "expired",
  "revoked",
  "thread_ended",
  "broker_stopped",
]);
export type SafeAgentGrantEndReason = typeof SafeAgentGrantEndReason.Type;

export const SafeAgentApproval = Schema.Struct({
  approvalId: TrimmedNonEmptyString,
  requestedAt: Schema.String,
  agent: Schema.String,
  threadId: Schema.String,
  threadTitle: Schema.NullOr(Schema.String),
  project: Schema.String,
  projectId: Schema.String,
  env: Schema.String,
  envTone: SafeAgentEnvTone,
  keys: Schema.Array(Schema.String),
  argv: Schema.Array(Schema.String),
  cwd: Schema.String,
  choices: Schema.Array(SafeAgentDecision),
  state: SafeAgentApprovalState,
  /** Where the answer came from: this IDE or the broker's own terminal. */
  via: Schema.NullOr(Schema.Literals(["ide", "terminal"])),
  /**
   * The grant an "Allow for this thread" answer made, and when it ends. Only a version 2 broker
   * names it; with version 1 the card finds the grant by what it covers.
   */
  grantId: Schema.optionalKey(Schema.String),
  grantExpiresAt: Schema.optionalKey(Schema.String),
  /** Set once the broker says that grant has ended (version 2 only). */
  grantEnded: Schema.optionalKey(SafeAgentGrantEndReason),
});
export type SafeAgentApproval = typeof SafeAgentApproval.Type;

/** An "Allow for this thread" grant held in the broker's memory. */
export const SafeAgentGrant = Schema.Struct({
  grantId: TrimmedNonEmptyString,
  threadId: Schema.String,
  agent: Schema.String,
  projectId: Schema.String,
  env: Schema.String,
  keys: Schema.Array(Schema.String),
  grantedAt: Schema.String,
  expiresAt: Schema.String,
});
export type SafeAgentGrant = typeof SafeAgentGrant.Type;

export const SafeAgentBrokerStatus = Schema.Literals([
  "off",
  "checking",
  "not_installed",
  "unsupported",
  "locked",
  "starting",
  "running",
  "failed",
]);
export type SafeAgentBrokerStatus = typeof SafeAgentBrokerStatus.Type;

/** Why `gsafe agent serve --unlock-fd` couldn't unlock (its `unlock_failed` line, protocol 2.3). */
export const SafeAgentUnlockFailureCode = Schema.Literals([
  "secret_key_missing",
  "wrong_credentials",
  "not_signed_in",
  "bad_input",
  "failed",
]);
export type SafeAgentUnlockFailureCode = typeof SafeAgentUnlockFailureCode.Type;

export const SafeAgentSecretsState = Schema.Struct({
  status: SafeAgentBrokerStatus,
  /** The Safe CLI's version, once found. */
  cliVersion: Schema.NullOr(Schema.String),
  /** Why the broker stopped or could not start, in the broker's words. Never a value. */
  message: Schema.NullOr(Schema.String),
  /**
   * Whether this gsafe takes the master password through a pipe (`--unlock-fd`, gsafe 0.3.0 and
   * later). Older ones read it from their prompt on stdin. Null until the command is found.
   */
  unlockFd: Schema.NullOr(Schema.Boolean),
  /** Why the last unlock failed, when the broker said (`unlock_failed`); null otherwise. */
  unlockFailure: Schema.NullOr(SafeAgentUnlockFailureCode),
  /** The broker protocol version this IDE speaks with the running broker (1 or 2). */
  protocolVersion: Schema.NullOr(Schema.Literals([1, 2])),
  /**
   * Whether this computer has the Safe account's Secret Key saved (`gsafe login
   * --remember-secret-key`), as the last version 2 broker said. Null when no broker has said.
   */
  secretKeySaved: Schema.NullOr(Schema.Boolean),
  approvals: Schema.Array(SafeAgentApproval),
  grants: Schema.Array(SafeAgentGrant),
});
export type SafeAgentSecretsState = typeof SafeAgentSecretsState.Type;

/**
 * The master password (and Secret Key when it isn't saved) go only to the broker: through the
 * `--unlock-fd` pipe, or for gsafe before 0.3.0 to its stdin.
 */
export const SafeAgentSecretsUnlockInput = Schema.Struct({
  masterPassword: Schema.RedactedFromValue(Schema.String),
  secretKey: Schema.optionalKey(Schema.RedactedFromValue(Schema.String)),
});
export type SafeAgentSecretsUnlockInput = typeof SafeAgentSecretsUnlockInput.Type;

export const SafeAgentSecretsDecideInput = Schema.Struct({
  approvalId: TrimmedNonEmptyString,
  decision: SafeAgentDecision,
});
export type SafeAgentSecretsDecideInput = typeof SafeAgentSecretsDecideInput.Type;

export const SafeAgentSecretsRevokeGrantInput = Schema.Struct({
  grantId: TrimmedNonEmptyString,
});
export type SafeAgentSecretsRevokeGrantInput = typeof SafeAgentSecretsRevokeGrantInput.Type;

export const SAFE_AGENT_SECRETS_FAILURE_MESSAGES = {
  off: "Gradespace Safe agent secrets is turned off in Settings.",
  not_installed: "Gradespace Safe's gsafe command isn't installed on this computer.",
  unsupported: "The Gradespace Safe agent broker doesn't run on Windows yet.",
  not_running: "The Gradespace Safe agent broker isn't running.",
  unlock_failed: "Gradespace Safe couldn't start the agent broker.",
  refused: "The agent broker didn't accept that answer.",
  no_answer: "The agent broker didn't answer in time.",
} as const;

export class SafeAgentSecretsError extends Schema.TaggedError<SafeAgentSecretsError>()(
  "SafeAgentSecretsError",
  {
    reason: Schema.Literals(
      Object.keys(SAFE_AGENT_SECRETS_FAILURE_MESSAGES) as Array<
        keyof typeof SAFE_AGENT_SECRETS_FAILURE_MESSAGES
      >,
    ),
    cause: Schema.optionalKey(Schema.Defect()),
  },
) {
  override get message(): string {
    return SAFE_AGENT_SECRETS_FAILURE_MESSAGES[this.reason];
  }
}
