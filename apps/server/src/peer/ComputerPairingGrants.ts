import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ConnectLinkAccess } from "@t3tools/contracts/computerPairing";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Signature from "effect/crypto/Signature";
import * as Effect from "effect/Effect";
import * as Jws from "effect/jose/Jws";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import { hostKeyThumbprint } from "@t3tools/shared/hostRequest";
import { importRelayPublicKey } from "@t3tools/shared/relayJwt";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import { EnvironmentSigningKey } from "../cloud/environmentKeys.ts";
import * as ServerEnvironment from "../environment/ServerEnvironment.ts";
import * as ManagedLimits from "../policy/managedLimits.ts";

const TERMS_TYP = "gs-computer-pairing-terms+jwt";
const CODE_REQUEST_TYP = "gs-computer-pairing-code-request+jwt";
const CODE_ANSWER_TYP = "gs-computer-pairing-code+jwt";

/** Long enough for a new tunnel's address to spread, and no longer. */
const GRANT_TTL_MS = 10 * 60_000;
/** Every try mints a code, so a controller whose key misbehaves gets few. */
const MAX_CODES_PER_GRANT = 60;

const parties = { iss: Schema.String, aud: Schema.String };
const Terms = Schema.fromJsonString(Schema.Struct({ ...parties, terms: Schema.String }));
const CodeRequest = Schema.fromJsonString(
  Schema.Struct({ ...parties, sessionId: Schema.String, nonce: Schema.String }),
);
const CodeAnswer = Schema.fromJsonString(
  Schema.Struct({ ...parties, nonce: Schema.String, pairingCode: Schema.String }),
);

export class ComputerPairingRefused extends Schema.TaggedError<ComputerPairingRefused>()(
  "ComputerPairingRefused",
  { message: Schema.String },
) {}
const refused = new ComputerPairingRefused({
  message: "No pairing with that computer is under way here.",
});

interface Party {
  readonly environmentId: EnvironmentId;
  readonly publicKey: string;
}

interface Grant {
  readonly controller: Party & { readonly label: string };
  readonly access: ConnectLinkAccess;
  readonly expiresAt: number;
  readonly nonces: ReadonlySet<string>;
  /** The link code given out last. Once it is spent the controller is linked and gets no more. */
  readonly pairingLinkId: string | null;
}

/**
 * What two computers sign for each other once their codes matched, checked only against the key
 * that code confirmed. Clocks are not compared: a message counts for one session, which is short,
 * and a computer being added may have the wrong time.
 */
export class ComputerPairingGrants extends Context.Service<
  ComputerPairingGrants,
  {
    readonly signTerms: (to: EnvironmentId, terms: string) => Effect.Effect<string>;
    readonly termsSignedBy: (from: Party, signed: string, terms: string) => Effect.Effect<boolean>;
    /** Lets `controller` fetch a link code here until it is linked, for a user who said yes here. */
    readonly allow: (
      sessionId: string,
      controller: Grant["controller"],
      access: ConnectLinkAccess,
    ) => Effect.Effect<void>;
    /** Ends the controller's chance to link, and the access it has if it already did. */
    readonly withdraw: (sessionId: string) => Effect.Effect<void>;
    /** Answers a controller's signed request with a one-time link code, signed in turn. */
    readonly answerCodeRequest: (
      signed: string,
    ) => Effect.Effect<
      string,
      | ComputerPairingRefused
      | EnvironmentAuth.ServerAuthInternalError
      | ManagedLimits.ManagedPolicyRefusedError
    >;
    readonly signCodeRequest: (
      to: EnvironmentId,
      sessionId: string,
      nonce: string,
    ) => Effect.Effect<string>;
    /** The link code in an answer to `nonce`, when the other computer really signed it. */
    readonly codeSignedBy: (
      from: Party,
      nonce: string,
      signed: string,
    ) => Effect.Effect<string, ComputerPairingRefused>;
  }
>()("t3/peer/ComputerPairingGrants") {}

const make = Effect.gen(function* () {
  const auth = yield* EnvironmentAuth.EnvironmentAuth;
  const environment = yield* ServerEnvironment.ServerEnvironment;
  const signingKey = yield* EnvironmentSigningKey;
  const signature = yield* Signature.Signature;
  const grants = yield* Ref.make<ReadonlyMap<string, Grant>>(new Map());

  const sign = Effect.fnUntraced(function* (
    typ: string,
    aud: EnvironmentId,
    claims: Readonly<Record<string, string>>,
  ) {
    const iss = yield* environment.getEnvironmentId;
    return yield* signingKey.sign({ typ, payload: { ...claims, iss, aud } }).pipe(Effect.orDie);
  });

  /** The claims, when `from` signed them for this computer. */
  const open = Effect.fnUntraced(
    function* <A extends { readonly iss: string; readonly aud: string }>(
      schema: Schema.ConstraintDecoder<A>,
      typ: string,
      from: Party,
      signed: string,
    ) {
      const key = yield* importRelayPublicKey(from.publicKey);
      const verified = yield* Jws.verify(signed, key).pipe(
        Effect.provideService(Signature.Signature, signature),
      );
      const claims = yield* Schema.decodeEffect(schema)(new TextDecoder().decode(verified.payload));
      const self = yield* environment.getEnvironmentId;
      return verified.protectedHeader.typ === typ &&
        claims.iss === from.environmentId &&
        claims.aud === self
        ? claims
        : yield* refused;
    },
    Effect.mapError(() => refused),
  );

  const withdraw: ComputerPairingGrants["Service"]["withdraw"] = Effect.fn(
    "ComputerPairingGrants.withdraw",
  )(function* (sessionId) {
    const held = yield* Ref.modify(grants, (current) => {
      const next = new Map(current);
      next.delete(sessionId);
      return [current.get(sessionId), next];
    });
    if (held === undefined || held.pairingLinkId === null) return;
    const thumbprint = hostKeyThumbprint(held.controller.publicKey);
    yield* auth.revokePairingLink(held.pairingLinkId).pipe(
      Effect.flatMap((unspent) =>
        // Spent, so the other computer is already in with a session bound to its key.
        unspent || thumbprint === null ? Effect.void : auth.revokeConnectDevice(thumbprint),
      ),
      Effect.catch((cause) =>
        Effect.logWarning("Could not withdraw an added computer's access", { cause }),
      ),
    );
  });

  // One at a time, so at most one code is ever unspent.
  const answering = yield* Semaphore.make(1);
  const answerCodeRequest: ComputerPairingGrants["Service"]["answerCodeRequest"] = Effect.fn(
    "ComputerPairingGrants.answerCodeRequest",
  )(function* (signed) {
    const now = yield* Clock.currentTimeMillis;
    const live = [...(yield* Ref.get(grants))].filter(([, grant]) => grant.expiresAt > now);
    for (const [sessionId, grant] of live) {
      const claims = yield* open(CodeRequest, CODE_REQUEST_TYP, grant.controller, signed).pipe(
        Effect.orElseSucceed(() => null),
      );
      if (claims?.sessionId !== sessionId) continue;
      const fresh = yield* Ref.modify(grants, (current) => {
        const held = current.get(sessionId);
        if (
          held === undefined ||
          held.nonces.has(claims.nonce) ||
          held.nonces.size >= MAX_CODES_PER_GRANT
        ) {
          return [false, current] as const;
        }
        const nonces = new Set([...held.nonces, claims.nonce]);
        return [true, new Map(current).set(sessionId, { ...held, nonces })] as const;
      });
      if (!fresh) return yield* refused;
      const thumbprint = hostKeyThumbprint(grant.controller.publicKey);
      const last = (yield* Ref.get(grants)).get(sessionId)?.pairingLinkId ?? null;
      if (thumbprint === null || (last !== null && !(yield* auth.revokePairingLink(last)))) {
        return yield* refused;
      }
      const issued = yield* auth.issuePairingCredential(
        {
          access: grant.access,
          purpose: "peer-link",
          label: `Link · ${grant.controller.label}`,
        },
        thumbprint,
      );
      const kept = yield* Ref.modify(grants, (current) => {
        const held = current.get(sessionId);
        return held === undefined
          ? [false, current]
          : [true, new Map(current).set(sessionId, { ...held, pairingLinkId: issued.id })];
      });
      if (!kept) {
        yield* auth.revokePairingLink(issued.id);
        return yield* refused;
      }
      return yield* sign(CODE_ANSWER_TYP, grant.controller.environmentId, {
        nonce: claims.nonce,
        pairingCode: issued.credential,
      });
    }
    return yield* refused;
  }, answering.withPermits(1));

  return ComputerPairingGrants.of({
    signTerms: Effect.fn("ComputerPairingGrants.signTerms")((to, terms) =>
      sign(TERMS_TYP, to, { terms }),
    ),
    termsSignedBy: Effect.fn("ComputerPairingGrants.termsSignedBy")((from, signed, terms) =>
      open(Terms, TERMS_TYP, from, signed).pipe(
        Effect.map((claims) => claims.terms === terms),
        Effect.orElseSucceed(() => false),
      ),
    ),
    allow: Effect.fn("ComputerPairingGrants.allow")(function* (sessionId, controller, access) {
      const expiresAt = (yield* Clock.currentTimeMillis) + GRANT_TTL_MS;
      yield* Ref.update(grants, (current) =>
        new Map(current).set(sessionId, {
          controller,
          access,
          expiresAt,
          nonces: new Set(),
          pairingLinkId: null,
        }),
      );
    }),
    withdraw,
    answerCodeRequest,
    signCodeRequest: Effect.fn("ComputerPairingGrants.signCodeRequest")((to, sessionId, nonce) =>
      sign(CODE_REQUEST_TYP, to, { sessionId, nonce }),
    ),
    codeSignedBy: Effect.fn("ComputerPairingGrants.codeSignedBy")((from, nonce, signed) =>
      open(CodeAnswer, CODE_ANSWER_TYP, from, signed).pipe(
        Effect.flatMap((claims) =>
          claims.nonce === nonce ? Effect.succeed(claims.pairingCode) : Effect.fail(refused),
        ),
      ),
    ),
  });
});

export const layer = Layer.effect(ComputerPairingGrants, make);
