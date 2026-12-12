import {
  SafeAgentApproval,
  SafeAgentDecision,
  SafeAgentEnvTone,
  SafeAgentGrant,
  type SafeAgentApprovalState,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

/**
 * The approver side of Gradespace Safe's agent broker protocol, version 1 (Safe's
 * docs/agent-protocol.md): one JSON object per line, at most 1 MiB, over a local socket.
 */
export const PROTOCOL_VERSION = 1;
export const MAX_LINE_BYTES = 1024 * 1024;

/** The one line `gs agent serve --approver-fd N` writes to that descriptor, then closes it. */
const ApproverHandshake = Schema.Struct({
  type: Schema.Literal("approver"),
  v: Schema.Literal(PROTOCOL_VERSION),
  socket: Schema.NonEmptyString,
  token: Schema.String.check(Schema.isPattern(/^gsp_[A-Za-z0-9_-]{16,200}$/)),
});
export type ApproverHandshake = typeof ApproverHandshake.Type;
export const decodeApproverHandshake = Schema.decodeUnknownOption(
  Schema.fromJsonString(ApproverHandshake),
);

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

const BrokerMessage = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("ready"),
    role: Schema.Literal("approver"),
    grants: Schema.Array(BrokerGrant),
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
  }),
  Schema.Struct({
    type: Schema.Literal("decided"),
    approvalId: Schema.String,
    ok: Schema.Boolean,
    message: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("thread_token"),
    threadId: Schema.String,
    agent: Schema.String,
    token: Schema.String.check(Schema.isPattern(/^gst_[A-Za-z0-9_-]{16,200}$/)),
  }),
  Schema.Struct({ type: Schema.Literal("grants"), grants: Schema.Array(BrokerGrant) }),
  Schema.Struct({
    type: Schema.Literal("grant_revoked"),
    grantId: Schema.String,
    ok: Schema.Boolean,
  }),
  Schema.Struct({ type: Schema.Literal("thread_ended"), threadId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("error"), code: Schema.String }),
  Schema.Struct({ type: Schema.Literal("pong") }),
]);
export type BrokerMessage = typeof BrokerMessage.Type;
/** Unknown message types and malformed fields decode to nothing: a newer broker may send more. */
export const decodeBrokerMessage = Schema.decodeUnknownOption(Schema.fromJsonString(BrokerMessage));

export type ApproverMessage =
  | { readonly type: "hello"; readonly v: 1; readonly role: "approver"; readonly token: string }
  | { readonly type: "decide"; readonly approvalId: string; readonly decision: SafeAgentDecision }
  | { readonly type: "issue_thread_token"; readonly threadId: string; readonly agent: string }
  | { readonly type: "list_grants" }
  | { readonly type: "revoke_grant"; readonly grantId: string }
  | { readonly type: "thread_ended"; readonly threadId: string };

export const encodeApproverMessage = (message: ApproverMessage): string =>
  `${JSON.stringify(message)}\n`;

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

/** Safe's CLI answers `gs --version` with `gs <semver>`; GS's own developer `gs` launcher does not. */
export function parseSafeCliVersion(output: string): string | null {
  const match = /^gs (\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$/.exec(output.trim());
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
