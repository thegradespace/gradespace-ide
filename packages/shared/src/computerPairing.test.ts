import { describe, expect, it } from "vite-plus/test";

import { pairingCode, pairingCommitment, pairingTermsPayload } from "./computerPairing.ts";

const nonce = (fill: string) => `${fill.repeat(42)}A`;
const joining = { environmentId: "env-pc", keyThumbprint: "key-pc" };
const approving = { environmentId: "env-mac", keyThumbprint: "key-mac" };
const joiningNonce = nonce("B");
const exchange = {
  sessionId: "session-1",
  joining,
  joiningNonce,
  commitment: pairingCommitment({ sessionId: "session-1", joining, joiningNonce }),
  approving,
  approvingNonce: nonce("C"),
};

describe("computerPairing", () => {
  it("gives a code that changes with either computer's key, nonce or the session", () => {
    const code = pairingCode(exchange);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/u);
    const swapped = { ...joining, keyThumbprint: "key-stranger" };
    const others = [
      { ...exchange, approving: { ...approving, keyThumbprint: "key-stranger" } },
      { ...exchange, approvingNonce: nonce("D") },
      {
        ...exchange,
        joining: swapped,
        commitment: pairingCommitment({ sessionId: "session-1", joining: swapped, joiningNonce }),
      },
      {
        ...exchange,
        sessionId: "session-2",
        commitment: pairingCommitment({ sessionId: "session-2", joining, joiningNonce }),
      },
    ].map(pairingCode);
    expect(others).not.toContain(null);
    expect(new Set([code, ...others]).size).toBe(5);
  });

  it("stops when the revealed side is not the one committed to", () => {
    expect(pairingCode({ ...exchange, joiningNonce: nonce("E") })).toBeNull();
    expect(
      pairingCode({ ...exchange, joining: { ...joining, keyThumbprint: "key-stranger" } }),
    ).toBeNull();
    expect(pairingCode({ ...exchange, sessionId: "session-2" })).toBeNull();
  });

  it("stops on a weak nonce or a computer paired with itself", () => {
    expect(pairingCode({ ...exchange, approvingNonce: "AAAA" })).toBeNull();
    expect(pairingCode({ ...exchange, approvingNonce: `${"C".repeat(42)}B` })).toBeNull();
    expect(pairingCode({ ...exchange, approving: joining })).toBeNull();
  });

  it("signs every direction and its access, in any order", () => {
    const there = {
      controller: "env-mac",
      controlled: "env-pc",
      access: "approval-required",
    } as const;
    const back = {
      controller: "env-pc",
      controlled: "env-mac",
      access: "approval-required",
    } as const;
    const terms = (grants: Parameters<typeof pairingTermsPayload>[0]["grants"]) =>
      pairingTermsPayload({ sessionId: "session-1", code: "ABCD-EFGH", grants });
    expect(terms([there, back])).toBe(terms([back, there]));
    expect(terms([there])).not.toBe(terms([there, back]));
    expect(terms([there])).not.toBe(terms([back]));
    expect(terms([there])).not.toBe(terms([{ ...there, access: "full-access" }]));
  });
});
