import {
  JOIN_PATH,
  JOIN_WINDOW_PATH,
  type JoinAction,
  JoinAnswer,
  type JoinComputer,
  type JoinEntry,
  type JoinGrant,
  type JoinWindowAction,
  JoinWindowAnswer,
} from "@t3tools/contracts/computerJoin";
import {
  type ComputerPairingAction,
  ComputerPairingError,
  type ComputerPairingFailure,
  type ComputerPairingState,
  type ConnectLinkAccess,
  isConnectLinkAccess,
} from "@t3tools/contracts/computerPairing";
import { EnvironmentHttpApi } from "@t3tools/contracts/environmentHttp";
import { managedCapabilityDenial } from "@t3tools/contracts/managedPolicy";
import {
  pairingCode,
  pairingCommitment,
  type PairingComputer,
  pairingTermsPayload,
} from "@t3tools/shared/computerPairing";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Exit from "effect/Exit";
import * as FiberHandle from "effect/FiberHandle";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as HttpApi from "effect/http-api/HttpApi";
import * as HttpApiClient from "effect/http-api/HttpApiClient";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as CloudLink from "../cloud/CloudLink.ts";
import { RELAY_ENVIRONMENT_CREDENTIAL_SECRET, RELAY_URL_SECRET } from "../cloud/config.ts";
import { EnvironmentSigningKey } from "../cloud/environmentKeys.ts";
import { cloudAuthMode, relayUrlConfig } from "../cloud/publicConfig.ts";
import * as ServerEnvironment from "../environment/ServerEnvironment.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as ComputerPairingGrants from "./ComputerPairingGrants.ts";
import * as PeerLinks from "./PeerLinks.ts";

const POLL = "1500 millis";
const ASK_FOR = "10 minutes";
/** More than the relay shows at once. */
const MAX_ASKING = 10;
const RELAY_TIMEOUT = "15 seconds";
// A name asked for before it exists is remembered as missing, so give a new one a moment.
const NEW_ADDRESS_DELAY = "5 seconds";
const LINK_RETRY = { times: 30, schedule: Schedule.spaced("5 seconds") };

const PairingApi = HttpApi.make(EnvironmentHttpApi.identifier)
  .add(EnvironmentHttpApi.groups.peerLink)
  .annotateMerge(EnvironmentHttpApi.annotations);

const OS_NAMES: Readonly<Record<string, string>> = {
  darwin: "macOS",
  windows: "Windows",
  linux: "Linux",
};

class PairingStopped extends Schema.TaggedError<PairingStopped>()("PairingStopped", {
  reason: Schema.Literals([
    "timed-out",
    "declined",
    "full",
    "tunnel-limit",
    "unreachable",
    "not-genuine",
    "link-failed",
  ]),
}) {}
const stop = (reason: ComputerPairingFailure) => Effect.fail(new PairingStopped({ reason }));
const unreachable = new PairingStopped({ reason: "unreachable" });

const identity = ({ environmentId, publicKey }: JoinComputer): PairingComputer | null => {
  const keyThumbprint = hostKeyThumbprint(publicKey);
  return keyThumbprint === null ? null : { environmentId, keyThumbprint };
};

/** A request as first seen. The relay could change it later, so later copies are not read. */
interface SeenRequest {
  readonly joining: JoinComputer;
  readonly commitment: string;
  readonly approvingNonce: string;
  readonly code: string | null;
}

interface Approval {
  readonly sessionId: string;
  readonly grants: ReadonlyArray<JoinGrant>;
}

/**
 * Adds another computer, or this one to others, through the owner relay. The relay only carries
 * messages: each side works out the code itself and signs the terms with the key it confirms.
 */
export class ComputerPairing extends Context.Service<
  ComputerPairing,
  {
    readonly changes: Stream.Stream<ComputerPairingState>;
    readonly act: (
      action: ComputerPairingAction,
      /** Whether the app asking runs on this computer. */
      from: { readonly here: boolean },
    ) => Effect.Effect<void, ComputerPairingError>;
  }
>()("t3/peer/ComputerPairing") {}

const make = Effect.gen(function* () {
  const grants = yield* ComputerPairingGrants.ComputerPairingGrants;
  const links = yield* PeerLinks.PeerLinks;
  const cloudLink = yield* CloudLink.CloudLink;
  const secrets = yield* ServerSecretStore.ServerSecretStore;
  const environment = yield* ServerEnvironment.ServerEnvironment;
  const signingKey = yield* EnvironmentSigningKey;
  const random = yield* SecureRandom.SecureRandom;
  const httpClient = yield* HttpClient.HttpClient;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const available =
    cloudAuthMode === "owner" &&
    managedCapabilityDenial(serverSettings.managedPolicy, "linkedEnvironments") === undefined;

  const state = yield* SubscriptionRef.make<ComputerPairingState>({ stage: "asking" });
  const session = yield* FiberHandle.make<void>();
  const lock = yield* Semaphore.make(1);
  // What the running session waits for; replaced with each session.
  let seen = new Map<string, SeenRequest>();
  let approval: Approval | null = null;
  let lastYes: { readonly code: string; readonly said: Deferred.Deferred<void> } | null = null;

  const randomToken = random.randomBytes(32).pipe(Effect.map(Base64Url.encode), Effect.orDie);
  const set = (next: ComputerPairingState) => SubscriptionRef.set(state, next);

  const readSecret = (name: string) =>
    secrets.get(name).pipe(
      Effect.map(Option.map((bytes) => new TextDecoder().decode(bytes))),
      Effect.orElseSucceed(() => Option.none<string>()),
    );
  const onConnect = cloudLink.linkState().pipe(
    Effect.map((link) => link.linked && link.linkRevoked !== true),
    Effect.orElseSucceed(() => false),
  );
  const setIdle = onConnect.pipe(
    Effect.flatMap((linked) => set({ stage: "idle", available, onConnect: linked })),
  );

  const self = Effect.gen(function* () {
    const descriptor = yield* environment.getDescriptor;
    return {
      environmentId: descriptor.environmentId,
      publicKey: signingKey.publicKey.trim(),
      label: descriptor.label.slice(0, 80),
      os: OS_NAMES[descriptor.platform.os] ?? "",
    } satisfies JoinComputer;
  });

  const post = <A>(
    url: string,
    body: JoinAction | JoinWindowAction,
    schema: Schema.Decoder<A>,
    token?: string,
  ) =>
    HttpClientRequest.post(url).pipe(
      (request) => (token === undefined ? request : HttpClientRequest.bearerToken(request, token)),
      HttpClientRequest.bodyJson(body),
      Effect.flatMap(httpClient.execute),
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
      Effect.timeout(RELAY_TIMEOUT),
      // No cause: the request carries this computer's credential.
      Effect.mapError(() => unreachable),
    );
  /** One dropped request must not end a pairing the user is halfway through. */
  const steadily = <A, R>(effect: Effect.Effect<A, PairingStopped, R>) =>
    effect.pipe(Effect.retry({ times: 4, schedule: Schedule.spaced("2 seconds") }));

  const askWindow = Effect.fnUntraced(function* (body: JoinWindowAction) {
    const [url, credential] = yield* Effect.all([
      readSecret(RELAY_URL_SECRET),
      readSecret(RELAY_ENVIRONMENT_CREDENTIAL_SECRET),
    ]);
    if (Option.isNone(url) || Option.isNone(credential)) return yield* unreachable;
    return yield* post(`${url.value}${JOIN_WINDOW_PATH}`, body, JoinWindowAnswer, credential.value);
  });
  const askRelay = (body: JoinAction) =>
    relayUrlConfig.pipe(
      Effect.mapError(() => unreachable),
      Effect.flatMap((url) => post(`${url}${JOIN_PATH}`, body, JoinAnswer)),
    );

  /** Signs in to the other computer with a code it gives only to this one's key. */
  const linkTo = Effect.fn("ComputerPairing.linkTo")(function* (
    other: JoinComputer,
    url: string,
    sessionId: string,
    access: ConnectLinkAccess,
  ) {
    const api = yield* HttpApiClient.make(PairingApi, { baseUrl: new URL(url).origin }).pipe(
      Effect.provideService(HttpClient.HttpClient, httpClient),
    );
    const attempt = Effect.gen(function* () {
      const nonce = yield* randomToken;
      const answer = yield* api.peerLink
        .computerPairing({
          payload: {
            signed: yield* grants.signCodeRequest(other.environmentId, sessionId, nonce),
          },
        })
        .pipe(Effect.timeout(RELAY_TIMEOUT));
      const code = yield* grants.codeSignedBy(other, nonce, answer.signed);
      yield* links.link({
        url: new URL(url).origin,
        pairingCode: code,
        access,
        expectedEnvironmentId: other.environmentId,
        ...(other.label.trim() === "" ? {} : { expectedLabel: other.label.trim() }),
      });
    });
    yield* Effect.sleep(NEW_ADDRESS_DELAY);
    yield* attempt.pipe(
      Effect.tapError((error) =>
        Effect.logDebug("The added computer does not answer yet", { errorTag: error._tag }),
      ),
      Effect.retry(LINK_RETRY),
      Effect.catch((error) =>
        Effect.logWarning("Could not link the added computer", { errorTag: error._tag }).pipe(
          Effect.andThen(stop("link-failed")),
        ),
      ),
    );
  });

  /** Carries out what both sides signed: this computer's own link, if it was given one. */
  const finish = Effect.fnUntraced(function* (other: JoinComputer, url: string, agreed: Approval) {
    const me = yield* environment.getEnvironmentId;
    const mine = agreed.grants.find((grant) => grant.controller === me);
    yield* set({ stage: "linking", label: other.label, grants: agreed.grants });
    if (mine !== undefined && isConnectLinkAccess(mine.access)) {
      yield* linkTo(other, url, agreed.sessionId, mine.access);
    }
    yield* set({ stage: "added", label: other.label, grants: agreed.grants });
  });

  /** Lets the other computer's agents in here, as far as the terms this computer signed say. */
  const allowOther = Effect.fnUntraced(function* (other: JoinComputer, agreed: Approval) {
    const theirs = agreed.grants.find((grant) => grant.controller === other.environmentId);
    if (theirs === undefined || !isConnectLinkAccess(theirs.access)) return;
    yield* grants.allow(agreed.sessionId, other, theirs.access);
  });

  const meet = Effect.fnUntraced(function* (me: JoinComputer, entry: JoinEntry) {
    const { sessionId, progress } = entry;
    const known = seen.get(sessionId);
    if (known === undefined) {
      if (progress.stage !== "asked") return;
      const approvingNonce = yield* randomToken;
      seen.set(sessionId, {
        joining: entry.joining,
        commitment: entry.commitment,
        approvingNonce,
        code: null,
      });
      yield* askWindow({ action: "answer", sessionId, approvingNonce });
      return;
    }
    if (progress.stage === "asked") {
      const { approvingNonce } = known;
      yield* askWindow({ action: "answer", sessionId, approvingNonce });
      return;
    }
    if (known.code !== null || progress.stage !== "revealed") return;
    const [joining, approving] = [identity(known.joining), identity(me)];
    const code =
      joining === null || approving === null
        ? null
        : pairingCode({
            sessionId,
            joining,
            joiningNonce: progress.joiningNonce,
            commitment: known.commitment,
            approving,
            approvingNonce: known.approvingNonce,
          });
    if (code === null) {
      seen.delete(sessionId);
      yield* askWindow({ action: "reject", sessionId });
      return;
    }
    seen.set(sessionId, { ...known, code });
  });

  const listen = Effect.gen(function* () {
    const me = yield* self;
    const opened = yield* steadily(askWindow({ action: "open", label: me.label, os: me.os }));
    if (!opened.ok) return yield* unreachable;
    while (true) {
      const answer = yield* steadily(askWindow({ action: "list" }));
      if (!answer.ok || answer.closesInMs === null) return yield* stop("timed-out");
      const open = new Map(
        answer.entries.slice(0, MAX_ASKING).map((entry) => [entry.sessionId, entry]),
      );
      // The relay picks the list, so it must not decide how much is kept here either.
      for (const sessionId of seen.keys()) if (!open.has(sessionId)) seen.delete(sessionId);
      for (const entry of open.values()) yield* meet(me, entry);
      if (approval === null) {
        yield* set({
          stage: "listening",
          minutesLeft: Math.max(1, Math.ceil(answer.closesInMs / 60_000)),
          requests: [...seen].flatMap(([sessionId, { joining, code }]) =>
            open.has(sessionId)
              ? [
                  {
                    sessionId,
                    environmentId: joining.environmentId,
                    label: joining.label,
                    os: joining.os,
                    code,
                  },
                ]
              : [],
          ),
        });
      } else {
        const agreed: Approval = approval;
        const request = seen.get(agreed.sessionId);
        const progress = open.get(agreed.sessionId)?.progress;
        if (request === undefined || request.code === null || progress === undefined) {
          return yield* stop("declined");
        }
        if (progress.stage === "linked") {
          const terms = pairingTermsPayload({ ...agreed, code: request.code });
          if (!(yield* grants.termsSignedBy(request.joining, progress.acceptance, terms))) {
            return yield* stop("not-genuine");
          }
          const { joining } = request;
          const { joiningUrl } = progress;
          return yield* allowOther(joining, agreed).pipe(
            Effect.andThen(askWindow({ action: "close" }).pipe(Effect.ignore)),
            Effect.andThen(finish(joining, joiningUrl, agreed)),
            Effect.onError(() => grants.withdraw(agreed.sessionId)),
          );
        }
      }
      yield* Effect.sleep(POLL);
    }
  });

  const enrol = Effect.fnUntraced(function* (me: JoinComputer, sessionId: string) {
    if (yield* onConnect) {
      return yield* steadily(askRelay({ action: "link", sessionId, proof: null }));
    }
    const relayUrl = yield* relayUrlConfig.pipe(Effect.mapError(() => unreachable));
    const challenged = yield* steadily(askRelay({ action: "link-challenge", sessionId }));
    if (!challenged.ok || challenged.challenge === undefined) return yield* stop("link-failed");
    const loopback = "http://127.0.0.1";
    const proof = yield* cloudLink
      .linkProof({
        challenge: challenged.challenge,
        relayIssuer: relayUrl,
        // The server signs for the address it listens on itself, whatever is asked for here.
        endpoint: {
          httpBaseUrl: loopback,
          wsBaseUrl: "ws://127.0.0.1",
          providerKind: "cloudflare_tunnel",
        },
        origin: { localHttpHost: "127.0.0.1", localHttpPort: 80 },
      })
      .pipe(Effect.catch(() => stop("link-failed")));
    const linked = yield* askRelay({ action: "link", sessionId, proof });
    if (!linked.ok || linked.link === undefined) return linked;
    const { link } = linked;
    if (link.environmentId !== me.environmentId) return yield* stop("not-genuine");
    yield* cloudLink
      .applyRelayConfig({
        relayUrl,
        relayIssuer: link.relayIssuer,
        cloudUserId: link.cloudUserId,
        environmentCredential: link.environmentCredential,
        cloudMintPublicKey: link.cloudMintPublicKey,
        endpointRuntime: link.endpointRuntime,
      })
      .pipe(
        Effect.tapError((error) =>
          Effect.logWarning("Could not start GS Connect after joining", { errorTag: error._tag }),
        ),
        Effect.catch(() => stop("link-failed")),
      );
    return linked;
  });

  const ask = Effect.gen(function* () {
    const me = yield* self;
    const mine = identity(me);
    if (mine === null) return yield* stop("not-genuine");
    const [sessionId, joiningNonce] = yield* Effect.all([randomToken, randomToken]);
    const commitment = pairingCommitment({ sessionId, joining: mine, joiningNonce });
    // Not after success: the other computer still has to read this one's yes.
    yield* Effect.addFinalizer((exit) =>
      Exit.isSuccess(exit)
        ? Effect.void
        : grants
            .withdraw(sessionId)
            .pipe(Effect.andThen(askRelay({ action: "withdraw", sessionId })), Effect.ignore),
    );

    // Either computer may be first, so wait for the other one to start listening.
    const first = yield* steadily(
      askRelay({ action: "ask", sessionId, joining: me, commitment }),
    ).pipe(
      Effect.repeat({
        schedule: Schedule.spaced("2 seconds"),
        while: (answer) => !answer.ok && answer.reason === "closed",
      }),
      Effect.timeoutOption(ASK_FOR),
    );
    if (Option.isNone(first)) return yield* stop("timed-out");
    if (!first.value.ok) {
      return yield* stop(first.value.reason === "full" ? "full" : "unreachable");
    }

    const followTo = (stages: ReadonlyArray<JoinEntry["progress"]["stage"]>) =>
      steadily(askRelay({ action: "follow", sessionId })).pipe(
        Effect.filterOrElse(
          (answer) => answer.ok,
          (answer) => stop(answer.reason === "closed" ? "timed-out" : "declined"),
        ),
        Effect.repeat({
          schedule: Schedule.spaced(POLL),
          until: (answer) => stages.includes(answer.entry.progress.stage),
        }),
      );

    const answered = yield* followTo(["answered"]);
    const { progress } = answered.entry;
    const other = answered.approving;
    const theirs = identity(other);
    if (progress.stage !== "answered" || theirs === null) return yield* stop("not-genuine");
    const code = pairingCode({
      sessionId,
      joining: mine,
      joiningNonce,
      commitment,
      approving: theirs,
      approvingNonce: progress.approvingNonce,
    });
    if (code === null) return yield* stop("not-genuine");
    const revealed = yield* steadily(askRelay({ action: "reveal", sessionId, joiningNonce }));
    if (!revealed.ok && revealed.reason !== "out-of-order") return yield* stop("declined");
    yield* set({ stage: "comparing", label: other.label, code });

    const approved = (yield* followTo(["approved"])).entry.progress;
    if (approved.stage !== "approved") return yield* stop("not-genuine");
    const agreed: Approval = { sessionId, grants: approved.grants };
    const terms = pairingTermsPayload({ ...agreed, code });
    const between = [me.environmentId, other.environmentId];
    if (
      !(yield* grants.termsSignedBy(other, approved.approval, terms)) ||
      !agreed.grants.every(
        ({ controller, controlled, access }) =>
          controller !== controlled &&
          between.includes(controller) &&
          between.includes(controlled) &&
          isConnectLinkAccess(access),
      )
    ) {
      return yield* stop("not-genuine");
    }
    const said = yield* Deferred.make<void>();
    lastYes = { code, said };
    yield* set({ stage: "confirming", label: other.label, grants: agreed.grants, code });
    yield* Effect.raceFirst(
      Deferred.await(said),
      // Only ever ends the question: nothing the relay says may stand in for the user's yes.
      followTo(["accepted", "linked"]).pipe(Effect.andThen(stop("not-genuine"))),
    );

    yield* set({ stage: "linking", label: other.label, grants: agreed.grants });
    const acceptance = yield* grants.signTerms(other.environmentId, terms);
    const accepted = yield* steadily(askRelay({ action: "accept", sessionId, acceptance }));
    if (!accepted.ok && accepted.reason !== "out-of-order") return yield* stop("declined");
    yield* allowOther(other, agreed);
    const linked = yield* enrol(me, sessionId).pipe(
      Effect.flatMap((answer) =>
        answer.ok
          ? Effect.succeed(answer.entry.progress)
          : stop(answer.reason === "tunnel-limit" ? "tunnel-limit" : "link-failed"),
      ),
    );
    if (linked.stage !== "linked") return yield* stop("link-failed");
    yield* finish(other, linked.approvingUrl, agreed);
  }).pipe(Effect.scoped);

  const run = (pairing: Effect.Effect<void, PairingStopped>) =>
    FiberHandle.run(
      session,
      pairing.pipe(Effect.catch(({ reason }) => set({ stage: "failed", reason }))),
    );
  const reset = Effect.gen(function* () {
    yield* FiberHandle.clear(session);
    seen = new Map();
    approval = null;
    lastYes = null;
  });
  const outdated = new ComputerPairingError({
    message: "That step has passed. Look at the latest screen and try again.",
  });

  const approve = Effect.fnUntraced(function* (
    action: Extract<ComputerPairingAction, { readonly action: "approve" }>,
  ) {
    const { sessionId } = action;
    const request = seen.get(sessionId);
    if (approval !== null || request === undefined || request.code !== action.code) {
      return yield* outdated;
    }
    const me = yield* environment.getEnvironmentId;
    const there = request.joining.environmentId;
    const agreed: Approval = {
      sessionId,
      grants: [
        { controller: me, controlled: there, access: action.access },
        ...(action.reverseAccess === undefined
          ? []
          : [{ controller: there, controlled: me, access: action.reverseAccess }]),
      ],
    };
    const signed = yield* grants.signTerms(
      there,
      pairingTermsPayload({ ...agreed, code: request.code }),
    );
    const answer = yield* askWindow({
      action: "approve",
      sessionId,
      grants: agreed.grants,
      approval: signed,
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ComputerPairingError({ message: "GS Connect did not answer. Try again.", cause }),
      ),
    );
    if (!answer.ok) return yield* outdated;
    approval = agreed;
    yield* set({
      stage: "waiting-for-yes",
      label: request.joining.label,
      grants: agreed.grants,
      code: request.code,
    });
  });

  const act: ComputerPairing["Service"]["act"] = Effect.fn("ComputerPairing.act")(function* (
    action,
    from,
  ) {
    const letsOthersIn =
      action.action === "allow" ||
      (action.action === "approve" && action.reverseAccess !== undefined);
    if (letsOthersIn && !from.here) {
      return yield* new ComputerPairingError({
        message: "Only someone at this computer can let another one use it. Finish there.",
      });
    }
    switch (action.action) {
      case "listen":
      case "ask": {
        if (!available) {
          return yield* new ComputerPairingError({
            message: "This version of Gradespace IDE has no GS Connect to add computers with.",
          });
        }
        if (action.action === "listen" && !(yield* onConnect)) {
          return yield* new ComputerPairingError({
            message: "Turn on GS Connect on this computer first, then add another one.",
          });
        }
        yield* reset;
        yield* set(
          action.action === "ask"
            ? { stage: "asking" }
            : { stage: "listening", minutesLeft: 10, requests: [] },
        );
        yield* run(action.action === "ask" ? ask : listen);
        return;
      }
      case "approve":
        return yield* approve(action);
      case "reject": {
        seen.delete(action.sessionId);
        yield* askWindow({ action: "reject", sessionId: action.sessionId }).pipe(Effect.ignore);
        return;
      }
      case "allow": {
        if (lastYes === null || lastYes.code !== action.code) return yield* outdated;
        yield* Deferred.succeed(lastYes.said, undefined);
        return;
      }
      case "cancel": {
        const listening = (yield* SubscriptionRef.get(state)).stage;
        yield* reset;
        if (listening === "listening" || listening === "waiting-for-yes") {
          yield* askWindow({ action: "close" }).pipe(Effect.ignore);
        }
        yield* setIdle;
        return;
      }
    }
  }, lock.withPermits(1));

  yield* setIdle;
  // GS Connect can come up, or be turned on or off, before or while someone looks at the screen.
  const recheckIdle = Effect.gen(function* () {
    const linked = yield* onConnect;
    yield* SubscriptionRef.updateSome(state, (current) =>
      current.stage === "idle" && current.onConnect !== linked
        ? Option.some({ ...current, onConnect: linked })
        : Option.none(),
    );
  });
  const changes = Stream.unwrap(
    recheckIdle.pipe(
      Effect.as(
        SubscriptionRef.changes(state).pipe(
          Stream.merge(
            Stream.fromEffectRepeat(recheckIdle.pipe(Effect.delay("3 seconds"))).pipe(Stream.drain),
          ),
        ),
      ),
    ),
  );
  return ComputerPairing.of({ changes, act });
});

export const layer = Layer.effect(ComputerPairing, make);
