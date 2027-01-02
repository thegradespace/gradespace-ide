import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { pairingCommitment } from "@t3tools/shared/computerPairing";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";
import { describe, expect, it } from "vite-plus/test";

import { JOIN_WINDOW_MS, makeJoinWindow, networkOf, MAX_JOIN_REQUESTS } from "./joinWindow.ts";

const random = (fill: string) => `${fill.repeat(42)}A`;
const computer = (name: string) => ({
  environmentId: EnvironmentId.make(`env-${name}`),
  publicKey: `-----BEGIN PUBLIC KEY-----\n${btoa(`key-${name}`)}\n-----END PUBLIC KEY-----`,
  label: name,
  os: "Windows 11",
});
const approving = computer("mac");
const MAC = approving.environmentId;
const joiningNonce = random("N");
const request = (fill = "S") => {
  const sessionId = random(fill);
  const joining = computer(fill);
  const keyThumbprint = hostKeyThumbprint(joining.publicKey)!;
  return {
    sessionId,
    joining,
    commitment: pairingCommitment({
      sessionId,
      joining: { environmentId: joining.environmentId, keyThumbprint },
      joiningNonce,
    }),
  };
};
const grant = (controller: EnvironmentId, controlled: EnvironmentId) => ({
  controller,
  controlled,
  access: "approval-required" as const,
});
const signed = (fill = "S") => ({
  grants: [grant(MAC, computer(fill).environmentId)],
  approval: "signed",
});
const setup = () => {
  const clock = { now: 0 };
  return { clock, window: makeJoinWindow(() => clock.now) };
};

describe("makeJoinWindow", () => {
  it("takes requests only while the owner has it open", () => {
    const { clock, window } = setup();
    expect(window.ask(request(), "home")).toEqual({ ok: false, reason: "closed" });
    window.open(approving);
    expect(window.ask(request(), "home").ok).toBe(true);
    clock.now = JOIN_WINDOW_MS;
    expect(window.list(MAC).entries).toEqual([]);
    expect(window.ask(request("T"), "home")).toEqual({ ok: false, reason: "closed" });
    expect(window.follow(request().sessionId)).toEqual({ ok: false, reason: "closed" });
  });

  it("needs every step in order, with the last yes from the joining computer", () => {
    const { window } = setup();
    window.open(approving);
    const { sessionId } = request();
    window.ask(request(), "home");
    expect(window.reveal(sessionId, joiningNonce)).toMatchObject({ reason: "out-of-order" });
    expect(window.approve(MAC, sessionId, signed())).toMatchObject({ reason: "out-of-order" });
    expect(window.answer(MAC, sessionId, random("M")).ok).toBe(true);
    // The approver cannot pick another nonce once the joining computer may have revealed its own.
    expect(window.answer(MAC, sessionId, random("O"))).toMatchObject({ reason: "out-of-order" });
    expect(window.reveal(sessionId, joiningNonce).ok).toBe(true);
    expect(window.accept(sessionId, "signed")).toMatchObject({ reason: "out-of-order" });
    expect(window.approve(MAC, sessionId, signed()).ok).toBe(true);
    expect(window.accept(sessionId, "signed back")).toMatchObject({
      ok: true,
      entry: { progress: { stage: "accepted", approval: "signed", acceptance: "signed back" } },
    });
  });

  it("drops a request whose secret is not the one it committed to", () => {
    const { window } = setup();
    window.open(approving);
    const { sessionId } = request();
    window.ask(request(), "home");
    window.answer(MAC, sessionId, random("M"));
    expect(window.reveal(sessionId, random("X"))).toEqual({ ok: false, reason: "invalid" });
    expect(window.reveal(sessionId, joiningNonce)).toEqual({ ok: false, reason: "unknown" });
  });

  it("holds a few requests, and none but the approved one afterwards", () => {
    const { window } = setup();
    window.open(approving);
    const fills = ["a", "b", "c", "d", "e"].slice(0, MAX_JOIN_REQUESTS);
    for (const fill of fills) expect(window.ask(request(fill), fill).ok).toBe(true);
    expect(window.ask(request("f"), "home")).toEqual({ ok: false, reason: "full" });
    const { sessionId } = request("a");
    window.answer(MAC, sessionId, random("M"));
    window.reveal(sessionId, joiningNonce);
    window.approve(MAC, sessionId, signed("a"));
    expect(window.list(MAC).entries.map((entry) => entry.sessionId)).toEqual([sessionId]);
    expect(window.ask(request("g"), "home")).toEqual({ ok: false, reason: "closed" });
  });

  it("keeps one network from taking every place", () => {
    const { window } = setup();
    window.open(approving);
    expect(window.ask(request("a"), "cafe").ok).toBe(true);
    expect(window.ask(request("b"), "cafe").ok).toBe(true);
    expect(window.ask(request("c"), "cafe")).toEqual({ ok: false, reason: "full" });
    expect(window.ask(request("d"), "home").ok).toBe(true);
  });

  it("counts every address one IPv6 customer can use as one network", () => {
    expect(networkOf("2001:DB8:1:2:aaaa::1")).toBe(networkOf("2001:db8:1:2:bbbb:cccc:dddd:1"));
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(networkOf("2001:db8:1:3::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
  });

  it("answers only the computer that opened it", () => {
    const { window } = setup();
    window.open(approving);
    window.ask(request(), "home");
    const { sessionId } = request();
    expect(window.list("env-other")).toEqual({ closesInMs: null, entries: [] });
    expect(window.answer("env-other", sessionId, random("M"))).toMatchObject({ reason: "closed" });
    window.close("env-other");
    expect(window.list(MAC).entries).toHaveLength(1);
  });

  it("refuses terms that name a third computer", () => {
    const { window } = setup();
    window.open(approving);
    const { sessionId } = request();
    window.ask(request(), "home");
    window.answer(MAC, sessionId, random("M"));
    window.reveal(sessionId, joiningNonce);
    const grants = [grant(computer("other").environmentId, request().joining.environmentId)];
    expect(window.approve(MAC, sessionId, { grants, approval: "signed" })).toMatchObject({
      reason: "invalid",
    });
  });
});
