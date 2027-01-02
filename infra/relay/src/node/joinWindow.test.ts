import { pairingCommitment } from "@t3tools/shared/computerPairing";
import { describe, expect, it } from "vite-plus/test";

import { JOIN_WINDOW_MS, makeJoinWindow, MAX_JOIN_REQUESTS } from "./joinWindow.ts";

const random = (fill: string) => `${fill.repeat(42)}A`;
const approving = { environmentId: "env-mac", keyThumbprint: "key-mac" };
const joiningNonce = random("N");
const request = (fill = "S") => {
  const sessionId = random(fill);
  const joining = { environmentId: `env-${fill}`, keyThumbprint: `key-${fill}` };
  return {
    sessionId,
    joining,
    label: "TG-01",
    os: "Windows 11",
    commitment: pairingCommitment({ sessionId, joining, joiningNonce }),
  };
};
const setup = () => {
  const clock = { now: 0 };
  return { clock, window: makeJoinWindow(() => clock.now) };
};

describe("makeJoinWindow", () => {
  it("takes requests only while the owner has it open", () => {
    const { clock, window } = setup();
    expect(window.ask(request())).toEqual({ ok: false, reason: "closed" });
    window.open(approving);
    expect(window.ask(request()).ok).toBe(true);
    clock.now = JOIN_WINDOW_MS;
    expect(window.list()).toEqual([]);
    expect(window.ask(request("T"))).toEqual({ ok: false, reason: "closed" });
    expect(window.follow(request().sessionId)).toEqual({ ok: false, reason: "closed" });
  });

  it("needs every step in order, with the last yes from the joining computer", () => {
    const { window } = setup();
    window.open(approving);
    const { sessionId } = request();
    window.ask(request());
    expect(window.reveal(sessionId, joiningNonce)).toMatchObject({ reason: "out-of-order" });
    expect(window.approve(sessionId, "signed")).toMatchObject({ reason: "out-of-order" });
    expect(window.answer(sessionId, random("M")).ok).toBe(true);
    // The approver cannot pick another nonce once the joining computer may have revealed its own.
    expect(window.answer(sessionId, random("O"))).toMatchObject({ reason: "out-of-order" });
    expect(window.reveal(sessionId, joiningNonce).ok).toBe(true);
    expect(window.accept(sessionId, "signed")).toMatchObject({ reason: "out-of-order" });
    expect(window.approve(sessionId, "signed").ok).toBe(true);
    expect(window.accept(sessionId, "signed back")).toMatchObject({
      ok: true,
      entry: { progress: { stage: "accepted", approval: "signed", acceptance: "signed back" } },
    });
  });

  it("drops a request whose secret is not the one it committed to", () => {
    const { window } = setup();
    window.open(approving);
    const { sessionId } = request();
    window.ask(request());
    window.answer(sessionId, random("M"));
    expect(window.reveal(sessionId, random("X"))).toEqual({ ok: false, reason: "invalid" });
    expect(window.reveal(sessionId, joiningNonce)).toEqual({ ok: false, reason: "unknown" });
  });

  it("holds a few requests, and none but the approved one afterwards", () => {
    const { window } = setup();
    window.open(approving);
    const fills = ["a", "b", "c", "d", "e"].slice(0, MAX_JOIN_REQUESTS);
    for (const fill of fills) expect(window.ask(request(fill)).ok).toBe(true);
    expect(window.ask(request("f"))).toEqual({ ok: false, reason: "full" });
    const { sessionId } = request("a");
    window.answer(sessionId, random("M"));
    window.reveal(sessionId, joiningNonce);
    window.approve(sessionId, "signed");
    expect(window.list().map((entry) => entry.request.sessionId)).toEqual([sessionId]);
    expect(window.ask(request("g"))).toEqual({ ok: false, reason: "closed" });
  });

  it("refuses a guessable or repeated session", () => {
    const { window } = setup();
    window.open(approving);
    expect(window.ask({ ...request(), sessionId: "1" })).toEqual({ ok: false, reason: "invalid" });
    window.ask(request());
    expect(window.ask(request())).toEqual({ ok: false, reason: "invalid" });
  });
});
