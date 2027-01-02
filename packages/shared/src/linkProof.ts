import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import * as Base64 from "effect/encoding/Base64";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { isPrivateNetworkHost } from "./hostClassification.ts";
import { hostKeyThumbprint } from "./hostRequest.ts";

/**
 * Shows that a request on a link comes from the computer the link was approved for. A link's
 * address may run through a relay and a tunnel that can read its token, and this keeps the token
 * useless to them: each proof is for one request and can be made only with the computer's own key.
 */
export const LINK_PROOF_HEADER = "gs-link-proof";
const LINK_PROOF_CONTEXT = "gs-link-proof-v1";

/** Headers the receiving computer acts on, so a proof covers them. */
const SIGNED_HEADERS = [
  "mcp-session-id",
  "t3-link-label",
  "t3-mode-limit",
  "t3-question-cursor",
  "t3-sender-thread",
];

/** How far the two computers' clocks may be apart, and how long a used proof is remembered. */
export const LINK_PROOF_WINDOW_MS = 5 * 60_000;

export interface LinkProofRequest {
  /** The environment the request is for, so its proof means nothing to another one. */
  readonly audience: string;
  readonly method: string;
  /** Path and query, without the origin: a tunnel may change the host name. */
  readonly target: string;
  /** The link's token, or the link code when signing in. */
  readonly credential: string;
  /** All the request's headers, by lower-case name; the proof covers the ones that matter. */
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body: string;
}

const Proof = Schema.fromJsonString(
  Schema.Struct({
    key: Schema.String.check(Schema.isMaxLength(1_024)),
    at: Schema.Number,
    nonce: Schema.String.check(Schema.isMinLength(16), Schema.isMaxLength(64)),
    /** The address the sender used, so whoever passes it on by another way cannot hide that. */
    origin: Schema.String.check(Schema.isMaxLength(512)),
    signature: Schema.String.check(Schema.isMaxLength(128)),
  }),
);
const decodeProof = Schema.decodeUnknownOption(Proof);

const encoder = new TextEncoder();
const hash = (value: string) => Base64Url.encode(sha256(encoder.encode(value)));

const signedBytes = (
  request: LinkProofRequest,
  signed: {
    readonly key: string;
    readonly at: number;
    readonly nonce: string;
    readonly origin: string;
  },
) =>
  encoder.encode(
    JSON.stringify([
      LINK_PROOF_CONTEXT,
      hostKeyThumbprint(signed.key),
      signed.at,
      signed.nonce,
      signed.origin,
      request.audience,
      request.method.toUpperCase(),
      request.target,
      hash(request.credential),
      SIGNED_HEADERS.map((name) => request.headers[name] ?? null),
      hash(request.body),
    ]),
  );

// DER headers of an Ed25519 key: PKCS#8 for the private seed, SPKI for the public key. Both end in
// the 32 raw bytes.
const PKCS8_PREFIX = "302e020100300506032b657004220420";
const SPKI_PREFIX = "302a300506032b6570032100";
const rawKey = (pem: string, prefix: string): Uint8Array | null => {
  const der = Base64.decode(
    pem
      .replace(/\\n/gu, "\n")
      .replace(/-----(BEGIN|END) (PRIVATE|PUBLIC) KEY-----/gu, "")
      .replace(/\s+/gu, ""),
  );
  if (Result.isFailure(der) || der.success.length !== prefix.length / 2 + 32) return null;
  const head = [...der.success.subarray(0, -32)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return head === prefix ? der.success.subarray(-32) : null;
};

/** The header value, or `null` when the key is not an Ed25519 key pair. */
export function signLinkProof(
  request: LinkProofRequest,
  by: {
    readonly privateKey: string;
    readonly publicKey: string;
    readonly nowMs: number;
    readonly nonce: string;
    readonly origin: string;
  },
): string | null {
  const seed = rawKey(by.privateKey, PKCS8_PREFIX);
  if (seed === null) return null;
  const signed = { key: by.publicKey.trim(), at: by.nowMs, nonce: by.nonce, origin: by.origin };
  const signature = Base64Url.encode(ed25519.sign(signedBytes(request, signed), seed));
  return Base64Url.encode(JSON.stringify({ ...signed, signature }));
}

/**
 * Who signed `proof` for exactly this request, or why it does not count. The caller compares the
 * thumbprint with the one it expects, and refuses a nonce it has seen from that key.
 */
export function verifyLinkProof(
  proof: string | undefined,
  request: LinkProofRequest,
  nowMs: number,
):
  | {
      readonly ok: true;
      readonly thumbprint: string;
      readonly nonce: string;
      readonly origin: string;
    }
  | { readonly ok: false; readonly reason: "missing" | "invalid" | "clock" } {
  if (proof === undefined) return { ok: false, reason: "missing" };
  const json = Base64Url.decodeString(proof);
  const decoded = Result.isSuccess(json) ? decodeProof(json.success) : Option.none();
  if (Option.isNone(decoded)) return { ok: false, reason: "invalid" };
  const signed = decoded.value;
  const key = rawKey(signed.key, SPKI_PREFIX);
  const thumbprint = hostKeyThumbprint(signed.key);
  const signature = Base64Url.decode(signed.signature);
  if (key === null || thumbprint === null || Result.isFailure(signature)) {
    return { ok: false, reason: "invalid" };
  }
  try {
    // Strict RFC 8032 checks, so one signature cannot be valid for several keys or messages.
    if (!ed25519.verify(signature.success, signedBytes(request, signed), key, { zip215: false })) {
      return { ok: false, reason: "invalid" };
    }
  } catch {
    return { ok: false, reason: "invalid" };
  }
  return Math.abs(nowMs - signed.at) > LINK_PROOF_WINDOW_MS
    ? { ok: false, reason: "clock" }
    : { ok: true, thumbprint, nonce: signed.nonce, origin: signed.origin };
}

/**
 * Whether a link's address reaches the other computer with nothing in between that could read it.
 * Both ends ask: the sender to pick an address, the receiver before it allows Full access.
 */
export const isDirectLinkOrigin = (origin: string): boolean => {
  if (!URL.canParse(origin)) return false;
  const { protocol, hostname } = new URL(origin);
  return protocol === "http:" && isPrivateNetworkHost(hostname);
};
