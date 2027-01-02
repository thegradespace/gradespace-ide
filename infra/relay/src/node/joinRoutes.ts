import {
  JOIN_PATH,
  JOIN_WINDOW_PATH,
  JoinAction,
  type JoinAnswer,
  JoinWindowAction,
  type JoinWindowAnswer,
} from "@t3tools/contracts/computerJoin";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  RelayEnvironmentLinkProofPayload,
  type RelayEnvironmentLinkResponse,
} from "@t3tools/contracts/relay";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";
import { decodeRelayJwt } from "@t3tools/shared/relayJwt";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import * as RelayTokens from "../auth/RelayTokens.ts";
import * as RelayConfiguration from "../Config.ts";
import * as EnvironmentCredentials from "../environments/EnvironmentCredentials.ts";
import * as EnvironmentLinker from "../environments/EnvironmentLinker.ts";
import * as EnvironmentLinks from "../environments/EnvironmentLinks.ts";
import { makeJoinWindow, networkOf } from "./joinWindow.ts";

const LINK_REQUEST = {
  notificationsEnabled: true,
  liveActivitiesEnabled: true,
  managedTunnelsEnabled: true,
} as const;
const LINK_CHALLENGE_SECONDS = 5 * 60;

// A PEM has more than one spelling.
const sameKey = (one: string, other: string) => {
  const thumbprint = hostKeyThumbprint(one);
  return thumbprint !== null && thumbprint === hostKeyThumbprint(other);
};

const decodeProof = Schema.decodeUnknownEffect(RelayEnvironmentLinkProofPayload);

// A link answer holds the computer's credential.
const json = (body: JoinAnswer | JoinWindowAnswer) =>
  HttpServerResponse.jsonUnsafe(body, { headers: { "cache-control": "no-store" } });
const unavailable = HttpServerResponse.empty({ status: 503 });

/**
 * "Add a computer" for an owner relay. A computer already on Connect opens the window with its own
 * environment credential, and the one it approves is enrolled by its own key, so neither ever
 * holds the owner token.
 */
export const layer = Layer.unwrap(
  Effect.gen(function* () {
    const config = yield* RelayConfiguration.RelayConfiguration;
    const credentials = yield* EnvironmentCredentials.EnvironmentCredentials;
    const linker = yield* EnvironmentLinker.EnvironmentLinker;
    const links = yield* EnvironmentLinks.EnvironmentLinks;
    const relayTokens = yield* RelayTokens.RelayTokens;
    const random = yield* SecureRandom.SecureRandom;
    const clock = yield* Clock.Clock;
    const { auth } = config;
    if (auth.mode !== "owner") return Layer.empty;
    const userId = auth.ownerUserId;
    const window = makeJoinWindow(() => clock.currentTimeMillisUnsafe());

    const urlOf = (environmentId: string, publicKey: string) =>
      links
        .getForUser({ userId, environmentId })
        .pipe(
          Effect.map((link) =>
            link !== null && sameKey(link.environmentPublicKey, publicKey)
              ? link.endpoint.httpBaseUrl
              : null,
          ),
        );

    const issueChallenge = Effect.gen(function* () {
      const issuedAtEpochSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1_000);
      return yield* relayTokens.issueLinkChallenge({
        userId,
        request: LINK_REQUEST,
        jti: yield* random.uuidV4(),
        issuedAtEpochSeconds,
        expiresAtEpochSeconds: issuedAtEpochSeconds + LINK_CHALLENGE_SECONDS,
      });
    });

    const enrol = Effect.fn("relay.join.enrol")(function* (
      sessionId: string,
      proof: string | null,
    ) {
      const found = window.follow(sessionId);
      if (!found.ok) return found;
      const { entry, approving } = found;
      if (entry.progress.stage !== "accepted") {
        return { ok: false, reason: "out-of-order" } as const;
      }
      let link: RelayEnvironmentLinkResponse | undefined;
      if (proof !== null) {
        // Only the key the two people compared codes for may use this approval. The linker checks
        // the signature.
        const claims = yield* decodeRelayJwt(proof).pipe(
          Effect.flatMap(decodeProof),
          Effect.option,
        );
        if (
          Option.isNone(claims) ||
          claims.value.environmentId !== entry.joining.environmentId ||
          !sameKey(claims.value.environmentPublicKey, entry.joining.publicKey)
        ) {
          return { ok: false, reason: "invalid" } as const;
        }
        const linked = yield* linker.link({ userId, request: { ...LINK_REQUEST, proof } });
        link = {
          ok: true,
          cloudUserId: userId,
          ...linked,
          relayIssuer: config.relayIssuer,
          cloudMintPublicKey: config.cloudMintPublicKey,
        };
      }
      const [joiningUrl, approvingUrl] = yield* Effect.all([
        urlOf(entry.joining.environmentId, entry.joining.publicKey),
        urlOf(approving.environmentId, approving.publicKey),
      ]);
      if (joiningUrl === null || approvingUrl === null) {
        return { ok: false, reason: "link-failed" } as const;
      }
      const moved = window.linked(sessionId, { joiningUrl, approvingUrl });
      // The credential is only ever sent here, so it goes out even when the window just closed.
      const done = moved.ok ? moved : found;
      return { ...done, ...(link === undefined ? {} : { link }) };
    });

    const join = Effect.fn("relay.join.join")(function* (action: JoinAction, network: string) {
      switch (action.action) {
        case "ask": {
          const { sessionId, joining, commitment } = action;
          return window.ask({ sessionId, joining, commitment }, network);
        }
        case "reveal":
          return window.reveal(action.sessionId, action.joiningNonce);
        case "accept":
          return window.accept(action.sessionId, action.acceptance);
        case "link-challenge": {
          const found = window.follow(action.sessionId);
          if (!found.ok) return found;
          if (found.entry.progress.stage !== "accepted") {
            return { ok: false, reason: "out-of-order" } as const;
          }
          return { ...found, challenge: yield* issueChallenge };
        }
        case "link":
          return yield* enrol(action.sessionId, action.proof).pipe(
            Effect.tapError((error) =>
              Effect.logWarning("Could not enrol an approved computer", { errorTag: error._tag }),
            ),
            Effect.catch((error) =>
              Effect.succeed({
                ok: false,
                reason:
                  error._tag === "ManagedTunnelLimitExceeded" ? "tunnel-limit" : "link-failed",
              } as const),
            ),
          );
        case "follow":
          return window.follow(action.sessionId);
        case "withdraw": {
          const found = window.follow(action.sessionId);
          window.withdraw(action.sessionId);
          return found;
        }
      }
    });

    const manage = (
      action: JoinWindowAction,
      approver: EnvironmentCredentials.EnvironmentCredentialPrincipal,
    ): JoinWindowAnswer => {
      const id = approver.environmentId;
      const result = (() => {
        switch (action.action) {
          case "open":
            return window.open({
              environmentId: EnvironmentId.make(id),
              publicKey: approver.environmentPublicKey,
              label: action.label,
              os: action.os,
            });
          case "close":
            return window.close(id);
          case "list":
            return undefined;
          case "answer":
            return window.answer(id, action.sessionId, action.approvingNonce);
          case "reject":
            return window.reject(id, action.sessionId);
          case "approve":
            return window.approve(id, action.sessionId, action);
        }
      })();
      return result && !result.ok ? result : { ok: true, ...window.list(id) };
    };

    const badRequest = HttpServerResponse.empty({ status: 400 });
    const joinRoute = HttpRouter.add(
      "POST",
      JOIN_PATH,
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const action = yield* HttpServerRequest.schemaBodyJson(JoinAction).pipe(Effect.option);
        if (Option.isNone(action)) return badRequest;
        const network = networkOf(request.headers["cf-connecting-ip"]);
        return yield* join(action.value, network).pipe(
          Effect.map(json),
          Effect.orElseSucceed(() => unavailable),
        );
      }),
    );
    const windowRoute = HttpRouter.add(
      "POST",
      JOIN_WINDOW_PATH,
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const bearer = /^Bearer +(\S+)$/iu.exec(request.headers.authorization ?? "")?.[1];
        if (bearer === undefined) return HttpServerResponse.empty({ status: 401 });
        const approver = yield* credentials.authenticate(bearer);
        if (Option.isNone(approver)) return HttpServerResponse.empty({ status: 401 });
        const action = yield* HttpServerRequest.schemaBodyJson(JoinWindowAction).pipe(
          Effect.option,
        );
        return Option.isNone(action) ? badRequest : json(manage(action.value, approver.value));
      }).pipe(Effect.orElseSucceed(() => unavailable)),
    );
    return Layer.merge(joinRoute, windowRoute);
  }),
);
