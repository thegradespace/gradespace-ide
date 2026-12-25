import * as Schema from "effect/Schema";
import {
  SafeAgentApproval,
  SafeAgentDecision,
  SafeAgentEnvTone,
  SafeAgentGrant,
  SafeAgentGrantEndReason,
  SafeAgentUnlockFailureCode,
  type SafeAgentApprovalState,
} from "@t3tools/contracts/safeAgentSecrets";

/**
 * The approver side of Gradespace Safe's agent broker protocol (Safe's docs/agent-protocol.md):
 * one JSON object per line, at most 1 MiB, over a local socket. Version 2 only adds to version 1
 * (section 9 there); the IDE speaks 2 when the broker's approver line lists it, and otherwise
 * exactly what it spoke with version 1.
 */
export type ProtocolVersion = 1 | 2;
const MAX_LINE_BYTES = 1024 * 1024;

/**
 * The one line `gsafe agent serve --approver-fd N` writes to that descriptor, then closes it. Its
 * `v` is the line's own format and stays 1; `versions` (version 2 brokers) lists the protocol
 * versions the broker speaks, and a broker that sends none speaks only 1.
 */
const ApproverHandshake = Schema.Struct({
  type: Schema.Literal("approver"),
  v: Schema.Literal(1),
  versions: Schema.optionalKey(Schema.Array(Schema.Number)),
  socket: Schema.NonEmptyString,
  token: Schema.String.check(Schema.isPattern(/^gsp_[A-Za-z0-9_-]{16,200}$/)),
  secretKeySaved: Schema.optionalKey(Schema.Boolean),
});
export type ApproverHandshake = typeof ApproverHandshake.Type;
export const decodeApproverHandshake = Schema.decodeUnknownOption(
  Schema.fromJsonString(ApproverHandshake),
);

/**
 * What `--unlock-fd` writes to the approver descriptor in place of the approver line when it
 * couldn't unlock (protocol 2.3). `message` is for people and never holds what was read.
 */
const UnlockFailedLine = Schema.Struct({
  type: Schema.Literal("unlock_failed"),
  code: SafeAgentUnlockFailureCode,
  message: Schema.optionalKey(Schema.String),
  secretKeySaved: Schema.optionalKey(Schema.Boolean),
});
export type UnlockFailedLine = typeof UnlockFailedLine.Type;
export const decodeUnlockFailedLine = Schema.decodeUnknownOption(
  Schema.fromJsonString(UnlockFailedLine),
);

/** gsafe 0.3.0 is the first to take the master password through a pipe (`--unlock-fd`). */
export function supportsUnlockFd(cliVersion: string): boolean {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cliVersion);
  if (match === null) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major > 0 || minor >= 3;
}

/** The most `--unlock-fd` reads; the broker refuses more. */
const UNLOCK_FD_MAX_BYTES = 4096;

/**
 * The bytes for `--unlock-fd`: the master password, then the Secret Key on a second line only if
 * it is given. Null when they can't be sent that way (a line break inside one, an empty password,
 * or more than the broker reads), so nothing is sent at all. The caller zeroes the buffer once
 * it has been written.
 */
export function unlockFdPayload(password: string, secretKey: string | null): Buffer | null {
  if (password === "" || /[\r\n]/.test(password) || /[\r\n]/.test(secretKey ?? "")) return null;
  const text =
    secretKey === null || secretKey === "" ? `${password}\n` : `${password}\n${secretKey}\n`;
  const bytes = Buffer.from(text, "utf8");
  if (bytes.length > UNLOCK_FD_MAX_BYTES) {
    bytes.fill(0);
    return null;
  }
  return bytes;
}

/** The newest version both sides speak. */
export const negotiatedVersion = (handshake: ApproverHandshake): ProtocolVersion =>
  handshake.versions?.includes(2) === true ? 2 : 1;

const BrokerGrant = Schema.Struct({
  grantId: Schema.NonEmptyString,
  threadId: Schema.String,
  agent: Schema.String,
  projectId: Schema.String,
  env: Schema.String,
  keys: Schema.Array(Schema.String),
  grantedAt: Schema.String,
  expiresAt: Schema.String,
});

/** Version 2 echoes a message's `id` on every reply and error about it (section 3.2). */
const ReplyId = Schema.optionalKey(Schema.String);

const BrokerMessage = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("ready"),
    v: Schema.optionalKey(Schema.Number),
    role: Schema.Literal("approver"),
    grants: Schema.Array(BrokerGrant),
    secretKeySaved: Schema.optionalKey(Schema.Boolean),
    id: ReplyId,
  }),
  Schema.Struct({
    type: Schema.Literal("approval_request"),
    approvalId: Schema.NonEmptyString,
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
  }),
  Schema.Struct({
    type: Schema.Literal("approval_closed"),
    approvalId: Schema.NonEmptyString,
    decision: Schema.Literals([
      "once",
      "thread",
      "deny",
      "withdrawn",
      "timed_out",
      "thread_ended",
      "broker_stopped",
    ]),
    via: Schema.optionalKey(Schema.Literals(["ide", "terminal"])),
    // Version 2, when the answer was "thread": the grant it made.
    grantId: Schema.optionalKey(Schema.NonEmptyString),
    expiresAt: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("decided"),
    approvalId: Schema.String,
    ok: Schema.Boolean,
    message: Schema.optionalKey(Schema.String),
    grantId: Schema.optionalKey(Schema.NonEmptyString),
    expiresAt: Schema.optionalKey(Schema.String),
    id: ReplyId,
  }),
  Schema.Struct({
    type: Schema.Literal("thread_token"),
    threadId: Schema.String,
    agent: Schema.String,
    token: Schema.String.check(Schema.isPattern(/^gst_[A-Za-z0-9_-]{16,200}$/)),
    // Version 2, when the IDE asked to keep it across broker restarts.
    persisted: Schema.optionalKey(Schema.Boolean),
    expiresAt: Schema.optionalKey(Schema.String),
    id: ReplyId,
  }),
  Schema.Struct({
    type: Schema.Literal("grants"),
    grants: Schema.Array(BrokerGrant),
    id: ReplyId,
  }),
  Schema.Struct({
    type: Schema.Literal("grant_revoked"),
    grantId: Schema.String,
    ok: Schema.Boolean,
    id: ReplyId,
  }),
  Schema.Struct({
    type: Schema.Literal("grant_ended"),
    reason: SafeAgentGrantEndReason,
    grantId: Schema.NonEmptyString,
    threadId: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("status"),
    secretKeySaved: Schema.Boolean,
    id: ReplyId,
  }),
  Schema.Struct({ type: Schema.Literal("thread_ended"), threadId: Schema.String, id: ReplyId }),
  Schema.Struct({ type: Schema.Literal("error"), code: Schema.String, id: ReplyId }),
  Schema.Struct({ type: Schema.Literal("pong"), id: ReplyId }),
]);
export type BrokerMessage = typeof BrokerMessage.Type;
/** Unknown message types and malformed fields decode to nothing: a newer broker may send more. */
export const decodeBrokerMessage = Schema.decodeUnknownOption(Schema.fromJsonString(BrokerMessage));

export type ApproverMessage =
  | {
      readonly type: "hello";
      readonly v: ProtocolVersion;
      readonly role: "approver";
      readonly token: string;
    }
  | { readonly type: "decide"; readonly approvalId: string; readonly decision: SafeAgentDecision }
  | {
      readonly type: "issue_thread_token";
      readonly threadId: string;
      readonly agent: string;
      /** Version 2: keep the token across broker restarts, for up to 7 days. */
      readonly persist?: true;
    }
  | { readonly type: "list_grants" }
  | { readonly type: "revoke_grant"; readonly grantId: string }
  | { readonly type: "thread_ended"; readonly threadId: string }
  /** Version 2. */
  | { readonly type: "get_status" };

/** `id` goes only to a version 2 broker; version 1 messages are sent exactly as before. */
export const encodeApproverMessage = (message: ApproverMessage, id?: string): string =>
  `${JSON.stringify(id === undefined ? message : { ...message, id })}\n`;

/** Splits a byte stream into lines. Throws on a line longer than the protocol allows. */
export class LineSplitter {
  private buffer = Buffer.alloc(0);

  push(chunk: Uint8Array): Array<string> {
    this.buffer =
      this.buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buffer, chunk]);
    const lines: Array<string> = [];
    for (;;) {
      const end = this.buffer.indexOf(10);
      if (end < 0) break;
      const line = this.buffer.subarray(0, end).toString("utf8").replace(/\r$/, "");
      this.buffer = this.buffer.subarray(end + 1);
      if (line.trim() !== "") lines.push(line);
    }
    if (this.buffer.length > MAX_LINE_BYTES) throw new Error("line too long");
    return lines;
  }
}

/** Safe's CLI answers `gsafe --version` with `gsafe <semver>` (it was called gs before 0.2.0). */
export function parseSafeCliVersion(output: string): string | null {
  const match = /^gsafe (\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$/.exec(output.trim());
  return match?.[1] ?? null;
}

/** Thread ids and agent names the broker accepts for a thread token (`issue_thread_token`). */
export function isBrokerThreadId(value: string): boolean {
  return /^[A-Za-z0-9_.:-]{1,100}$/.test(value);
}

export function isBrokerAgentName(value: string): boolean {
  return value.trim() !== "" && value.length <= 60 && !/[\p{Cc}\p{Cf}]/u.test(value);
}

/** The broker's own words for a person, with control characters removed and a bounded length. */
export function cleanBrokerText(text: string): string {
  return text
    .replace(/\u001b\[[0-9;]*[A-Za-z]/g, "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function approvalFromRequest(
  message: Extract<BrokerMessage, { readonly type: "approval_request" }>,
): SafeAgentApproval {
  const { type: _type, ...fields } = message;
  return SafeAgentApproval.make({ ...fields, state: "pending", via: null });
}

export function closedApprovalState(
  decision: Extract<BrokerMessage, { readonly type: "approval_closed" }>["decision"],
): SafeAgentApprovalState {
  switch (decision) {
    case "once":
      return "allowed_once";
    case "thread":
      return "allowed_thread";
    case "deny":
      return "denied";
    case "timed_out":
      return "expired";
    case "withdrawn":
    case "thread_ended":
    case "broker_stopped":
      return decision;
  }
}

export const grantFromBroker = (grant: typeof BrokerGrant.Type): SafeAgentGrant =>
  SafeAgentGrant.make(grant);
