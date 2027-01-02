import { sha256 } from "@noble/hashes/sha2";
import type { AuthMcpClientAccess } from "@t3tools/contracts/auth";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Result from "effect/Result";

import { verificationCode } from "./hostRequest.ts";

/**
 * The joining computer commits to its nonce before it sees the approver's, so neither side, nor a
 * relay that swaps a key, can search for values that make two codes match. The code covers only who
 * the two computers are; what one may do on the other is signed over `pairingTermsPayload`.
 */

const NONCE_BYTES = 32;

export interface PairingComputer {
  readonly environmentId: string;
  /** base64url SHA-256 of its public key, from `hostKeyThumbprint`. */
  readonly keyThumbprint: string;
}

/** One direction of a link: agents on `controller` may work on `controlled`. */
export interface PairingGrant {
  readonly controller: string;
  readonly controlled: string;
  readonly access: AuthMcpClientAccess;
}

const encoder = new TextEncoder();

// JSON keeps the parts apart, so no two different inputs encode to the same text.
const encode = (purpose: string, parts: ReadonlyArray<unknown>) =>
  JSON.stringify([`gs-computer-pairing-v1:${purpose}`, ...parts]);
const digest = (purpose: string, parts: ReadonlyArray<unknown>) =>
  sha256(encoder.encode(encode(purpose, parts)));

const isNonce = (value: string) => {
  const decoded = Base64Url.decode(value);
  return (
    Result.isSuccess(decoded) &&
    decoded.success.length === NONCE_BYTES &&
    // One nonce has one spelling: the decoder may accept others.
    Base64Url.encode(decoded.success) === value
  );
};

/** What the joining computer sends before it knows who will approve it. */
export function pairingCommitment(input: {
  readonly sessionId: string;
  readonly joining: PairingComputer;
  readonly joiningNonce: string;
}): string {
  const { sessionId, joining, joiningNonce } = input;
  return Base64Url.encode(
    digest("commitment", [sessionId, joining.environmentId, joining.keyThumbprint, joiningNonce]),
  );
}

/**
 * The code both computers show, or null when the exchange must stop: the revealed nonce is not
 * the one committed to, a nonce is malformed, or a computer is being paired with itself.
 */
export function pairingCode(input: {
  readonly sessionId: string;
  readonly joining: PairingComputer;
  readonly joiningNonce: string;
  readonly commitment: string;
  readonly approving: PairingComputer;
  readonly approvingNonce: string;
}): string | null {
  const { sessionId, joining, approving } = input;
  if (!isNonce(input.joiningNonce) || !isNonce(input.approvingNonce)) return null;
  if (
    joining.environmentId === approving.environmentId ||
    joining.keyThumbprint === approving.keyThumbprint
  ) {
    return null;
  }
  if (pairingCommitment(input) !== input.commitment) return null;
  return verificationCode(
    digest("code", [
      sessionId,
      joining.environmentId,
      joining.keyThumbprint,
      input.joiningNonce,
      approving.environmentId,
      approving.keyThumbprint,
      input.approvingNonce,
    ]),
  );
}

/**
 * The text each computer signs to agree to a link, and checks against the other's key. It names
 * every direction, so a changed access level or an added direction breaks the signature.
 */
export function pairingTermsPayload(input: {
  readonly sessionId: string;
  readonly code: string;
  readonly grants: ReadonlyArray<PairingGrant>;
}): string {
  const grants = input.grants
    .map(({ controller, controlled, access }) => [controller, controlled, access] as const)
    .sort((left, right) => {
      const [a, b] = [left.join("\n"), right.join("\n")];
      return a < b ? -1 : a > b ? 1 : 0;
    });
  return encode("terms", [input.sessionId, input.code, grants]);
}
