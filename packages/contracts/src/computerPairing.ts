import * as Schema from "effect/Schema";

import type { AuthMcpClientAccess } from "./auth.ts";
import { EnvironmentId } from "./baseSchemas.ts";
import { JoinGrant } from "./computerJoin.ts";

/** "Add a computer" as one computer's own apps see it. */

/**
 * What agents may be given over GS Connect. Higher levels need a route Cloudflare cannot read:
 * the same network or Tailscale.
 */
export const ConnectLinkAccess = Schema.Literals(["read-only", "approval-required"]);
export type ConnectLinkAccess = typeof ConnectLinkAccess.Type;
export const isConnectLinkAccess = (access: AuthMcpClientAccess): access is ConnectLinkAccess =>
  access === "read-only" || access === "approval-required";

const ComputerPairingRequest = Schema.Struct({
  sessionId: Schema.String,
  environmentId: EnvironmentId,
  /** Unverified until the codes match. */
  label: Schema.String,
  os: Schema.String,
  /** Null for the moment it takes both computers to work it out. */
  code: Schema.NullOr(Schema.String),
});
export type ComputerPairingRequest = typeof ComputerPairingRequest.Type;

export const ComputerPairingFailure = Schema.Literals([
  /** Nobody pressed Add a computer on the other one in time. */
  "timed-out",
  "declined",
  "full",
  /** The relay already gives as many computers an address as it may. */
  "tunnel-limit",
  "unreachable",
  /** What the other computer sent does not match its code. */
  "not-genuine",
  /** Both are on Connect, but the link between them was not made. */
  "link-failed",
]);
export type ComputerPairingFailure = typeof ComputerPairingFailure.Type;

const Other = { label: Schema.String, grants: Schema.Array(JoinGrant) };

export const ComputerPairingState = Schema.Union([
  Schema.Struct({
    stage: Schema.Literal("idle"),
    /** Whether this build has a relay that can add computers. */
    available: Schema.Boolean,
    /** Only a computer already on Connect can add another. */
    onConnect: Schema.Boolean,
  }),
  // This computer adds another.
  Schema.Struct({
    stage: Schema.Literal("listening"),
    minutesLeft: Schema.Int,
    requests: Schema.Array(ComputerPairingRequest),
  }),
  Schema.Struct({
    stage: Schema.Literal("waiting-for-yes"),
    ...Other,
    code: Schema.String,
  }),
  // This computer is being added.
  Schema.Struct({ stage: Schema.Literal("asking") }),
  Schema.Struct({
    stage: Schema.Literal("comparing"),
    label: Schema.String,
    code: Schema.String,
  }),
  Schema.Struct({ stage: Schema.Literal("confirming"), ...Other, code: Schema.String }),
  // Either one.
  Schema.Struct({ stage: Schema.Literal("linking"), ...Other }),
  Schema.Struct({ stage: Schema.Literal("added"), ...Other }),
  Schema.Struct({ stage: Schema.Literal("failed"), reason: ComputerPairingFailure }),
]);
export type ComputerPairingState = typeof ComputerPairingState.Type;

export const ComputerPairingView = Schema.Struct({
  state: ComputerPairingState,
  /** Whether the app asking runs on this computer. Only there may anyone let another computer in. */
  here: Schema.Boolean,
});
export type ComputerPairingView = typeof ComputerPairingView.Type;

export const ComputerPairingAction = Schema.Union([
  /** On a computer already on Connect: wait for another to ask. */
  Schema.Struct({ action: Schema.Literal("listen") }),
  /** On the computer to add: ask one already on Connect. */
  Schema.Struct({ action: Schema.Literal("ask") }),
  /** The codes match. `code` is the one the user saw, so a changed request is never approved. */
  Schema.Struct({
    action: Schema.Literal("approve"),
    sessionId: Schema.String,
    code: Schema.String,
    /** What agents here may do there. */
    access: ConnectLinkAccess,
    /** What agents there may do here; absent for nothing. Only from an app on this computer. */
    reverseAccess: Schema.optionalKey(ConnectLinkAccess),
  }),
  Schema.Struct({ action: Schema.Literal("reject"), sessionId: Schema.String }),
  /** The last yes, only from an app on the computer being added. */
  Schema.Struct({ action: Schema.Literal("allow"), code: Schema.String }),
  /** Stops whatever is under way, and clears a finished one. */
  Schema.Struct({ action: Schema.Literal("cancel") }),
]);
export type ComputerPairingAction = typeof ComputerPairingAction.Type;

/** The step no longer applies: another window answered it, or it ran out. */
export class ComputerPairingError extends Schema.TaggedError<ComputerPairingError>()(
  "ComputerPairingError",
  { message: Schema.String, cause: Schema.optionalKey(Schema.Defect()) },
) {}

/** A signed request or answer between two computers that approved each other. */
export const ComputerPairingMessage = Schema.Struct({
  signed: Schema.String.check(Schema.isMaxLength(8_192)),
});
export type ComputerPairingMessage = typeof ComputerPairingMessage.Type;
