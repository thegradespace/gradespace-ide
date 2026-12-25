// oxlint-disable-next-line effecttsgo/node-builtin-import -- Effect's Crypto has no generateKeyPairSync.
import * as NodeCrypto from "node:crypto";

import { describe, expect, it } from "@effect/vitest";
import { signRelayJwt } from "@t3tools/shared/relayJwt";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Digest from "effect/crypto/Digest";
import * as Signature from "effect/crypto/Signature";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as TestClock from "effect/testing/TestClock";

import * as CloudMintSigner from "./CloudMintSigner.ts";
import * as RelayConfiguration from "../Config.ts";
import * as RelayTokens from "./RelayTokens.ts";

const keyPair = NodeCrypto.generateKeyPairSync("ed25519", {
  privateKeyEncoding: { format: "pem", type: "pkcs8" },
  publicKeyEncoding: { format: "pem", type: "spki" },
});

const config = RelayConfiguration.RelayConfiguration.of({
  relayIssuer: "https://relay.example.test/",
  apns: {
    environment: "sandbox",
    teamId: "team-id",
    keyId: "key-id",
    privateKey: Redacted.make("private-key"),
    bundleId: "com.t3tools.t3code.dev",
  },
  apnsDeliveryJobSigningSecret: Redacted.make("job-secret"),
  managedEndpointConnectorTokenKey: Redacted.make("unused"),
  auth: {
    mode: "clerk",
    secretKey: Redacted.make("clerk-secret"),
    publishableKey: "pk_test_test",
    jwtAudience: "t3-code-relay",
  },
  cloudMintPrivateKey: Redacted.make(keyPair.privateKey),
  cloudMintPublicKey: keyPair.publicKey,
  managedEndpointBaseDomain: undefined,
  managedEndpointNamespace: undefined,
});

const layer = RelayTokens.layer.pipe(
  Layer.provide(CloudMintSigner.layer),
  Layer.provide(RelayConfiguration.layer(config)),
  Layer.provideMerge(Signature.layerWebCrypto),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(Digest.layerWebCrypto),
);

describe("RelayTokens", () => {
  it.effect("issues a user-bound environment link challenge", () =>
    Effect.gen(function* () {
      const relayTokens = yield* RelayTokens.RelayTokens;
      const token = yield* relayTokens.issueLinkChallenge({
        userId: "user_123",
        request: {
          notificationsEnabled: true,
          liveActivitiesEnabled: true,
          managedTunnelsEnabled: true,
        },
        jti: "challenge-1",
        issuedAtEpochSeconds: 100,
        expiresAtEpochSeconds: 200,
      });
      yield* TestClock.setTime(150_000);

      expect(
        yield* relayTokens.verifyLinkChallenge({
          token,
          userId: "user_123",
          request: {
            notificationsEnabled: true,
            liveActivitiesEnabled: true,
            managedTunnelsEnabled: true,
          },
        }),
      ).toMatchObject({ sub: "user_123", jti: "challenge-1" });
      expect(
        yield* relayTokens.verifyLinkChallenge({
          token,
          userId: "attacker",
          request: {
            notificationsEnabled: true,
            liveActivitiesEnabled: true,
            managedTunnelsEnabled: true,
          },
        }),
      ).toBeNull();
    }).pipe(Effect.provide(layer)),
  );

  it.effect("issues and verifies DPoP access tokens bound to one proof-key thumbprint", () =>
    Effect.gen(function* () {
      const relayTokens = yield* RelayTokens.RelayTokens;
      const token = yield* relayTokens.issueDpopAccessToken({
        userId: "user_123",
        proofKeyThumbprint: "proof-key-thumbprint",
        jti: "access-token-1",
        issuedAtEpochSeconds: 100,
        expiresAtEpochSeconds: 1_900,
        clientId: "t3-mobile",
        scopes: ["environment:connect", "environment:status", "mobile:registration"],
      });

      yield* TestClock.setTime(700_000);
      expect(yield* relayTokens.verifyDpopAccessToken({ token })).toMatchObject({
        sub: "user_123",
        cnf: { jkt: "proof-key-thumbprint" },
        client_id: "t3-mobile",
        scope: ["environment:connect", "environment:status", "mobile:registration"],
      });
      yield* TestClock.setTime(1_961_000);
      expect(yield* relayTokens.verifyDpopAccessToken({ token })).toBeNull();
    }).pipe(Effect.provide(layer)),
  );

  it.effect("in owner mode an access token dies with the owner token it was issued under", () =>
    Effect.gen(function* () {
      const ownerLayer = (ownerToken: string) =>
        RelayTokens.layer.pipe(
          Layer.provide(CloudMintSigner.layer),
          Layer.provide(
            RelayConfiguration.layer({
              ...config,
              auth: { mode: "owner", ownerToken: Redacted.make(ownerToken), ownerUserId: "owner" },
            }),
          ),
          Layer.provideMerge(Signature.layerWebCrypto),
          Layer.provide(Layer.merge(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)),
        );
      const first = ownerLayer("first-owner-token-0123456789abcdef0123456789");
      const second = ownerLayer("second-owner-token-0123456789abcdef012345678");
      const issue = RelayTokens.RelayTokens.use((relayTokens) =>
        relayTokens.issueDpopAccessToken({
          userId: "owner",
          proofKeyThumbprint: "proof-key-thumbprint",
          jti: "access-token-1",
          issuedAtEpochSeconds: 100,
          expiresAtEpochSeconds: 1_900,
          clientId: "t3-mobile",
          scopes: ["mobile:registration"],
        }),
      );
      const verify = (token: string) =>
        RelayTokens.RelayTokens.use((relayTokens) => relayTokens.verifyDpopAccessToken({ token }));
      yield* TestClock.setTime(700_000);

      const underFirst = yield* issue.pipe(Effect.provide(first));
      expect(yield* verify(underFirst).pipe(Effect.provide(first))).toMatchObject({ sub: "owner" });
      // Same signing key, issuer and lifetime: only the owner token changed.
      expect(yield* verify(underFirst).pipe(Effect.provide(second))).toBeNull();

      // Issued before the claim existed, or by a relay that signs in with Clerk.
      const withoutClaim = yield* issue.pipe(Effect.provide(layer));
      expect(yield* verify(withoutClaim).pipe(Effect.provide(first))).toBeNull();
      // Clerk mode neither writes nor reads the claim.
      expect(yield* verify(withoutClaim).pipe(Effect.provide(layer))).toMatchObject({
        sub: "owner",
      });
      expect(yield* verify(underFirst).pipe(Effect.provide(layer))).toMatchObject({ sub: "owner" });
    }),
  );

  it.effect("issues tunnel-only DPoP access tokens to web public clients", () =>
    Effect.gen(function* () {
      const relayTokens = yield* RelayTokens.RelayTokens;
      const token = yield* relayTokens.issueDpopAccessToken({
        userId: "user_123",
        proofKeyThumbprint: "web-proof-key-thumbprint",
        jti: "web-access-token-1",
        issuedAtEpochSeconds: 100,
        expiresAtEpochSeconds: 200,
        clientId: "t3-web",
        scopes: ["environment:connect", "environment:status"],
      });

      yield* TestClock.setTime(150_000);
      expect(yield* relayTokens.verifyDpopAccessToken({ token })).toMatchObject({
        client_id: "t3-web",
        scope: ["environment:connect", "environment:status"],
        cnf: { jkt: "web-proof-key-thumbprint" },
      });
    }).pipe(Effect.provide(layer)),
  );

  it.effect("rejects signed DPoP tokens whose scope is outside the relay policy", () =>
    Effect.gen(function* () {
      const relayTokens = yield* RelayTokens.RelayTokens;
      const token = yield* signRelayJwt({
        privateKey: keyPair.privateKey,
        typ: "t3-relay-dpop-access+jwt",
        payload: {
          iss: "https://relay.example.test",
          aud: "https://relay.example.test",
          sub: "user_123",
          jti: "access-token-invalid-scope",
          iat: 100,
          exp: 200,
          client_id: "t3-mobile",
          scope: "environment:admin",
          cnf: { jkt: "proof-key-thumbprint" },
        },
      });

      yield* TestClock.setTime(150_000);
      expect(yield* relayTokens.verifyDpopAccessToken({ token })).toBeNull();
    }).pipe(Effect.provide(layer)),
  );

  it.effect("rejects mobile registration scope on a web public client token", () =>
    Effect.gen(function* () {
      const relayTokens = yield* RelayTokens.RelayTokens;
      const token = yield* signRelayJwt({
        privateKey: keyPair.privateKey,
        typ: "t3-relay-dpop-access+jwt",
        payload: {
          iss: "https://relay.example.test",
          aud: "https://relay.example.test",
          sub: "user_123",
          jti: "web-token-invalid-mobile-scope",
          iat: 100,
          exp: 200,
          client_id: "t3-web",
          scope: "environment:connect mobile:registration",
          cnf: { jkt: "proof-key-thumbprint" },
        },
      });

      yield* TestClock.setTime(150_000);
      expect(yield* relayTokens.verifyDpopAccessToken({ token })).toBeNull();
    }).pipe(Effect.provide(layer)),
  );
});
