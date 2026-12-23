import { sha256 } from "@noble/hashes/sha2";
import * as Redacted from "effect/Redacted";
import * as Base64Url from "effect/encoding/Base64Url";

import type * as RelayConfiguration from "../Config.ts";

// Not the digest the sign-in check compares, so a generation says nothing about that one either.
const LABEL = "gradespace-connect/owner-token-generation/v1\n";
const GENERATION_LENGTH = 16;

/**
 * A short public name for the current owner token, or null with Clerk. The token is 256 random
 * bits, so 96 bits of its digest cannot be turned back into it. Stored and put in access tokens
 * so a relay started with another token can tell what the earlier one's holders left behind.
 */
export const ownerTokenGeneration = (auth: RelayConfiguration.RelayAuthSettings): string | null =>
  auth.mode === "owner"
    ? Base64Url.encode(
        sha256(new TextEncoder().encode(`${LABEL}${Redacted.value(auth.ownerToken)}`)),
      ).slice(0, GENERATION_LENGTH)
    : null;
