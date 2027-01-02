import { expect, it } from "@effect/vitest";
import {
  type JoinAction,
  type JoinAnswer,
  JOIN_PATH,
  type JoinWindowAction,
  type JoinWindowAnswer,
} from "@t3tools/contracts/computerJoin";
import type { ComputerPairingState } from "@t3tools/contracts/computerPairing";
import type { PeerLinkCreateInput } from "@t3tools/contracts/peerLink";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import type * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as TestClock from "effect/testing/TestClock";
import { vi } from "vite-plus/test";

import { makeJoinWindow } from "../../../../infra/relay/src/node/joinWindow.ts";

vi.hoisted(() => {
  process.env.T3CODE_RELAY_URL = "https://relay.test";
});

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as CloudLink from "../cloud/CloudLink.ts";
import { RELAY_ENVIRONMENT_CREDENTIAL_SECRET, RELAY_URL_SECRET } from "../cloud/config.ts";
import * as EnvironmentKeys from "../cloud/environmentKeys.ts";
import * as ServerEnvironment from "../environment/ServerEnvironment.ts";
import * as ComputerPairing from "./ComputerPairing.ts";
import * as ComputerPairingGrants from "./ComputerPairingGrants.ts";
import * as PeerLinks from "./PeerLinks.ts";
import { descriptorOf, layerEnvironmentAuth } from "./PeerLinks.testkit.ts";

type Relay = (path: string, body: JoinAction | JoinWindowAction) => JoinAnswer | JoinWindowAnswer;

const bodyOf = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? JSON.parse(new TextDecoder().decode(request.body.body))
    : undefined;

/** One computer: real keys, sessions and pairing, with its relay, tunnel and link table stood in. */
const computer = Effect.fn(function* (
  id: string,
  http: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<unknown>,
) {
  const linked: Array<PeerLinkCreateInput> = [];
  const descriptor = descriptorOf(`env-${id}`, id);
  const context = yield* Layer.build(
    ComputerPairing.layer.pipe(
      Layer.provideMerge(ComputerPairingGrants.layer),
      Layer.provideMerge(EnvironmentKeys.layer),
      Layer.provide(
        // oxlint-disable-next-line t3code/no-mock-soup-in-tests -- The real one starts cloudflared.
        Layer.mock(CloudLink.CloudLink, {
          // Both already on Connect, so this stays about what the two computers agree.
          linkState: () =>
            Effect.succeed({
              linked: true,
              cloudUserId: "owner",
              relayUrl: "https://relay.test",
              relayIssuer: null,
              publishAgentActivity: false,
            }),
        }),
      ),
      Layer.provide(
        // oxlint-disable-next-line t3code/no-mock-soup-in-tests -- The real one needs each computer on a public address.
        Layer.mock(PeerLinks.PeerLinks, {
          link: (input) =>
            DateTime.now.pipe(
              Effect.map((now) => {
                linked.push(input);
                return {
                  environmentId: input.expectedEnvironmentId!,
                  label: "peer",
                  urls: [input.url],
                  access: input.access,
                  linkedAt: now,
                  expiresAt: now,
                  lastReachedAt: null,
                  lastError: null,
                };
              }),
            ),
        }),
      ),
      Layer.provideMerge(
        Layer.succeed(ServerEnvironment.ServerEnvironment, {
          getEnvironmentId: Effect.succeed(descriptor.environmentId),
          getDescriptor: Effect.succeed(descriptor),
        }),
      ),
      Layer.provide(
        Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) =>
            http(request).pipe(
              Effect.map((body) => HttpClientResponse.fromWeb(request, Response.json(body))),
            ),
          ),
        ),
      ),
      Layer.provideMerge(layerEnvironmentAuth(`gs-pairing-${id}-`, descriptor.environmentId)),
      Layer.fresh,
    ),
  );
  const secrets = Context.get(context, ServerSecretStore.ServerSecretStore);
  const encode = (value: string) => new TextEncoder().encode(value);
  yield* secrets.set(RELAY_URL_SECRET, encode("https://relay.test"));
  yield* secrets.set(RELAY_ENVIRONMENT_CREDENTIAL_SECRET, encode(id));
  const pairing = Context.get(context, ComputerPairing.ComputerPairing);
  return {
    linked,
    act: pairing.act,
    grants: Context.get(context, ComputerPairingGrants.ComputerPairingGrants),
    auth: Context.get(context, EnvironmentAuth.EnvironmentAuth),
    publicKey: Context.get(context, EnvironmentKeys.EnvironmentSigningKey).publicKey,
    /** Moves time on until the computer shows what `pick` looks for. */
    shows: <A>(pick: (state: ComputerPairingState) => A | undefined) =>
      pairing.changes.pipe(
        Stream.map(pick),
        Stream.filter((found): found is A & {} => found !== undefined),
        Stream.runHead,
        Effect.flatMap(Effect.fromOption),
        Effect.raceFirst(
          TestClock.adjust("1 second").pipe(
            Effect.andThen(Effect.yieldNow),
            Effect.repeat({ times: 400 }),
            Effect.andThen(Effect.die("the computer never showed it")),
          ),
        ),
      ),
  };
});

/** A Mac that adds a PC. `tamper` stands for a relay that changes what it carries. */
const pair = Effect.fn(function* (
  tamper: (relay: Relay, path: string, body: JoinAction | JoinWindowAction) => ReturnType<Relay> = (
    relay,
    path,
    body,
  ) => relay(path, body),
) {
  const window = makeJoinWindow(() => 0);
  const keys = new Map<string, string>();
  const relay: Relay = (path, body) => {
    if (path === JOIN_PATH) {
      const action = body as JoinAction;
      switch (action.action) {
        case "ask":
          return window.ask(action, "home");
        case "reveal":
          return window.reveal(action.sessionId, action.joiningNonce);
        case "accept":
          return window.accept(action.sessionId, action.acceptance);
        case "link":
          return window.linked(action.sessionId, {
            joiningUrl: "https://pc.test",
            approvingUrl: "https://mac.test",
          });
        case "withdraw":
          window.withdraw(action.sessionId);
          return { ok: false, reason: "unknown" };
        default:
          return window.follow(action.sessionId);
      }
    }
    const action = body as JoinWindowAction;
    const mac = descriptorOf("env-mac", "mac").environmentId;
    if (action.action === "open") {
      const { label, os } = action;
      window.open({ environmentId: mac, publicKey: keys.get("mac")!, label, os });
    }
    if (action.action === "close") window.close(mac);
    if (action.action === "answer") window.answer(mac, action.sessionId, action.approvingNonce);
    if (action.action === "reject") window.reject(mac, action.sessionId);
    if (action.action === "approve") {
      const moved = window.approve(mac, action.sessionId, action);
      if (!moved.ok) return moved;
    }
    return { ok: true, ...window.list(mac) };
  };
  const grantsAt = new Map<string, ComputerPairingGrants.ComputerPairingGrants["Service"]>();
  const http = (request: HttpClientRequest.HttpClientRequest) => {
    const { hostname, pathname } = new URL(request.url);
    return hostname === "relay.test"
      ? Effect.sync(() => tamper(relay, pathname, bodyOf(request)))
      : grantsAt
          .get(hostname)!
          .answerCodeRequest(bodyOf(request).signed)
          .pipe(
            Effect.map((signed) => ({ signed })),
            Effect.orDie,
          );
  };
  const mac = yield* computer("mac", http);
  const pc = yield* computer("pc", http);
  keys.set("mac", mac.publicKey);
  grantsAt.set("mac.test", mac.grants).set("pc.test", pc.grants);
  yield* mac.act({ action: "listen" }, { here: true });
  yield* pc.act({ action: "ask" }, { here: true });
  return { mac, pc };
});

const requestShown = (state: ComputerPairingState) =>
  state.stage === "listening" && state.requests[0]?.code
    ? { ...state.requests[0], code: state.requests[0].code }
    : undefined;
const codeCompared = (state: ComputerPairingState) =>
  state.stage === "comparing" ? state.code : undefined;
const failure = (state: ComputerPairingState) =>
  state.stage === "failed" ? state.reason : undefined;
const at = (stage: ComputerPairingState["stage"]) => (state: ComputerPairingState) =>
  state.stage === stage ? state : undefined;

it.effect("adds a computer once both people's screens agree, in the direction they chose", () =>
  Effect.gen(function* () {
    const { mac, pc } = yield* pair();
    const request = yield* mac.shows(requestShown);
    expect(yield* pc.shows(codeCompared)).toBe(request.code);

    yield* mac.act(
      {
        action: "approve",
        sessionId: request.sessionId,
        code: request.code,
        access: "approval-required",
      },
      { here: true },
    );
    const question = yield* pc.shows(at("confirming"));
    expect(question).toMatchObject({
      label: "mac",
      code: request.code,
      grants: [{ controller: "env-mac", controlled: "env-pc", access: "approval-required" }],
    });
    // Nothing happens until the PC's own yes.
    yield* TestClock.adjust("20 seconds");
    expect(mac.linked).toEqual([]);

    const fromAPhone = yield* pc
      .act({ action: "allow", code: request.code }, { here: false })
      .pipe(Effect.flip);
    expect(fromAPhone.message).toContain("Only someone at this computer");
    yield* pc.act({ action: "allow", code: request.code }, { here: true });
    yield* mac.shows(at("added"));
    yield* pc.shows(at("added"));
    expect(pc.linked).toEqual([]);
    expect(mac.linked).toMatchObject([
      { url: "https://pc.test", access: "approval-required", expectedEnvironmentId: "env-pc" },
    ]);
    // The PC itself gave the code the Mac signs in with, for that access and no more.
    const code = mac.linked[0]!.pairingCode;
    expect(
      (yield* pc.auth.consumeMcpApprovalCode(code, "full-access", true).pipe(Effect.flip))._tag,
    ).toBe("ServerAuthMcpApprovalCodeError");
    // The code is the Mac's alone, and once it is spent the PC gives out no more.
    const spend = (key?: string) =>
      pc.auth.consumeMcpApprovalCode(code, "approval-required", true, key);
    const asks = (nonce: string) =>
      mac.grants
        .signCodeRequest(descriptorOf("env-pc", "pc").environmentId, request.sessionId, nonce)
        .pipe(Effect.flatMap(pc.grants.answerCodeRequest));
    expect((yield* spend().pipe(Effect.flip))._tag).toBe("ServerAuthMcpApprovalCodeError");
    yield* spend(hostKeyThumbprint(mac.publicKey)!);
    expect((yield* asks("again").pipe(Effect.flip))._tag).toBe("ComputerPairingRefused");
    // Giving up at this point also ends the session the Mac already has.
    yield* pc.auth.issueMcpClientSession({
      label: "mac",
      access: "approval-required",
      peerLink: true,
      proofKeyThumbprint: hostKeyThumbprint(mac.publicKey)!,
      client: { deviceType: "bot" },
    });
    expect(yield* pc.auth.listSessions()).toHaveLength(1);
    yield* pc.grants.withdraw(request.sessionId);
    expect(yield* pc.auth.listSessions()).toEqual([]);
  }).pipe(Effect.scoped),
);

it.effect("shows different codes when the relay swaps in a computer of its own", () =>
  Effect.gen(function* () {
    const { publicKey } = yield* computer("stranger", () => Effect.succeed({}));
    const { mac, pc } = yield* pair((relay, path, body) => {
      const answer = relay(path, body);
      return "approving" in answer
        ? { ...answer, approving: { ...answer.approving, publicKey } }
        : answer;
    });
    const request = yield* mac.shows(requestShown);
    expect(yield* pc.shows(codeCompared)).not.toBe(request.code);
  }).pipe(Effect.scoped),
);

it.effect("stops when the relay widens what was approved", () =>
  Effect.gen(function* () {
    const { mac, pc } = yield* pair((relay, path, body) => {
      const answer = relay(path, body);
      if (!("entry" in answer) || answer.entry.progress.stage !== "approved") return answer;
      const [grant] = answer.entry.progress.grants;
      const back = { ...grant!, controller: grant!.controlled, controlled: grant!.controller };
      const progress = { ...answer.entry.progress, grants: [grant!, back] };
      return { ...answer, entry: { ...answer.entry, progress } };
    });
    const { sessionId, code } = yield* mac.shows(requestShown);
    yield* mac.act({ action: "approve", sessionId, code, access: "read-only" }, { here: true });
    expect(yield* pc.shows(failure)).toBe("not-genuine");
  }).pipe(Effect.scoped),
);

it.effect("does not take the relay's word that the PC said yes", () =>
  Effect.gen(function* () {
    const { mac, pc } = yield* pair((relay, path, body) => {
      const answer = relay(path, body);
      const forge = (progress: Extract<JoinAnswer, { ok: true }>["entry"]["progress"]) =>
        progress.stage === "approved"
          ? ({
              ...progress,
              stage: "linked",
              acceptance: progress.approval,
              joiningUrl: "https://pc.test",
              approvingUrl: "https://mac.test",
            } as const)
          : progress;
      return "entries" in answer
        ? {
            ...answer,
            entries: answer.entries.map((entry) => ({ ...entry, progress: forge(entry.progress) })),
          }
        : answer;
    });
    const { sessionId, code } = yield* mac.shows(requestShown);
    yield* mac.act(
      { action: "approve", sessionId, code, access: "approval-required" },
      { here: true },
    );
    expect(yield* mac.shows(failure)).toBe("not-genuine");
    expect([...mac.linked, ...pc.linked]).toEqual([]);
  }).pipe(Effect.scoped),
);

it.effect("refuses a yes for a code other than the one on screen", () =>
  Effect.gen(function* () {
    const { mac } = yield* pair();
    const { sessionId } = yield* mac.shows(requestShown);
    const refused = yield* mac
      .act({ action: "approve", sessionId, code: "0000-0000", access: "read-only" }, { here: true })
      .pipe(Effect.flip);
    expect(refused._tag).toBe("ComputerPairingError");
  }).pipe(Effect.scoped),
);
