import * as Schema from "effect/Schema";

import { AuthMcpClientAccess } from "./auth.ts";
import { EnvironmentId } from "./baseSchemas.ts";
import { RelayEnvironmentLinkResponse } from "./relay.ts";

/**
 * "Add a computer": what two computers send each other through an owner relay before they are
 * linked. Nothing here is secret, and neither side trusts the relay's word for any of it.
 */

/** The computer that wants to join. Its session id is its only credential here. */
export const JOIN_PATH = "/v1/gradespace/join";
/** The computer already on Connect, signed in with its environment credential. */
export const JOIN_WINDOW_PATH = "/v1/gradespace/join-window";

const Token = Schema.String.check(Schema.isPattern(/^[\w-]{43}$/));
const Signed = Schema.String.check(Schema.isMaxLength(8_192));

export const JoinComputer = Schema.Struct({
  environmentId: EnvironmentId.check(Schema.isMaxLength(128)),
  /** SPKI PEM. The code both computers show is worked out from it. */
  publicKey: Schema.String.check(Schema.isMaxLength(1_024)),
  /** What the computer calls itself. Unverified: only the code says which computer it is. */
  label: Schema.String.check(Schema.isMaxLength(80)),
  os: Schema.String.check(Schema.isMaxLength(40)),
});
export type JoinComputer = typeof JoinComputer.Type;

/** One direction of a link: agents on `controller` may work on `controlled`. */
export const JoinGrant = Schema.Struct({
  controller: EnvironmentId,
  controlled: EnvironmentId,
  access: AuthMcpClientAccess,
});
export type JoinGrant = typeof JoinGrant.Type;
const JoinGrants = Schema.Array(JoinGrant).check(Schema.isMinLength(1), Schema.isMaxLength(2));

const revealed = { approvingNonce: Token, joiningNonce: Token };
const approved = { ...revealed, grants: JoinGrants, approval: Signed };
const accepted = { ...approved, acceptance: Signed };

/** What each side has sent so far. A later stage always holds the earlier ones' messages. */
export const JoinProgress = Schema.Union([
  Schema.Struct({ stage: Schema.Literal("asked") }),
  Schema.Struct({ stage: Schema.Literal("answered"), approvingNonce: Token }),
  Schema.Struct({ stage: Schema.Literal("revealed"), ...revealed }),
  Schema.Struct({ stage: Schema.Literal("approved"), ...approved }),
  Schema.Struct({ stage: Schema.Literal("accepted"), ...accepted }),
  Schema.Struct({
    stage: Schema.Literal("linked"),
    ...accepted,
    /** Where each computer answers, for the other to link it at. */
    joiningUrl: Schema.String,
    approvingUrl: Schema.String,
  }),
]);
export type JoinProgress = typeof JoinProgress.Type;

export const JoinEntry = Schema.Struct({
  sessionId: Token,
  joining: JoinComputer,
  commitment: Token,
  progress: JoinProgress,
});
export type JoinEntry = typeof JoinEntry.Type;

export const JoinRefusal = Schema.Literals([
  /** No computer is waiting for one to join, or it stopped. */
  "closed",
  "full",
  "invalid",
  "unknown",
  "out-of-order",
  /** The relay already gives as many computers an address as it may. */
  "tunnel-limit",
  "link-failed",
]);
export type JoinRefusal = typeof JoinRefusal.Type;
const refused = Schema.Struct({ ok: Schema.Literal(false), reason: JoinRefusal });

export const JoinAction = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("ask"),
    sessionId: Token,
    joining: JoinComputer,
    commitment: Token,
  }),
  Schema.Struct({ action: Schema.Literal("reveal"), sessionId: Token, joiningNonce: Token }),
  Schema.Struct({ action: Schema.Literal("accept"), sessionId: Token, acceptance: Signed }),
  Schema.Struct({ action: Schema.Literal("link-challenge"), sessionId: Token }),
  /** Puts the joining computer on Connect. `proof` is null when it already is. */
  Schema.Struct({
    action: Schema.Literal("link"),
    sessionId: Token,
    proof: Schema.NullOr(Signed),
  }),
  Schema.Struct({ action: Schema.Literal("follow"), sessionId: Token }),
  Schema.Struct({ action: Schema.Literal("withdraw"), sessionId: Token }),
]);
export type JoinAction = typeof JoinAction.Type;

export const JoinAnswer = Schema.Union([
  Schema.Struct({
    ok: Schema.Literal(true),
    entry: JoinEntry,
    approving: JoinComputer,
    /** Answers `link-challenge`. */
    challenge: Schema.optionalKey(Schema.String),
    /** Answers `link` with what the computer needs to start its tunnel. */
    link: Schema.optionalKey(RelayEnvironmentLinkResponse),
  }),
  refused,
]);
export type JoinAnswer = typeof JoinAnswer.Type;

export const JoinWindowAction = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("open"),
    label: JoinComputer.fields.label,
    os: JoinComputer.fields.os,
  }),
  Schema.Struct({ action: Schema.Literal("close") }),
  Schema.Struct({ action: Schema.Literal("list") }),
  Schema.Struct({ action: Schema.Literal("answer"), sessionId: Token, approvingNonce: Token }),
  Schema.Struct({ action: Schema.Literal("reject"), sessionId: Token }),
  Schema.Struct({
    action: Schema.Literal("approve"),
    sessionId: Token,
    grants: JoinGrants,
    approval: Signed,
  }),
]);
export type JoinWindowAction = typeof JoinWindowAction.Type;

/** Every action answers with the whole window, so the two sides cannot drift apart. */
export const JoinWindowAnswer = Schema.Union([
  Schema.Struct({
    ok: Schema.Literal(true),
    /** Milliseconds left, so the two computers' clocks need not agree. Null when closed. */
    closesInMs: Schema.NullOr(Schema.Number),
    entries: Schema.Array(JoinEntry),
  }),
  refused,
]);
export type JoinWindowAnswer = typeof JoinWindowAnswer.Type;
