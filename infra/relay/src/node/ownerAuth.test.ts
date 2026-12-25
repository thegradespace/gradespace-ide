import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

import * as IdentityProvider from "../auth/IdentityProvider.ts";
import * as RelayConfiguration from "../Config.ts";
import { verifyRelaySubjectToken } from "../http/Api.ts";

const OWNER_TOKEN = "owner-token-0123456789abcdef0123456789abcdef";

const config = RelayConfiguration.RelayConfiguration.of({
  relayIssuer: "https://connect.example.test",
  apns: null,
  auth: { mode: "owner", ownerToken: Redacted.make(OWNER_TOKEN), ownerUserId: "owner-1" },
  apnsDeliveryJobSigningSecret: Redacted.make("job-secret"),
  managedEndpointConnectorTokenKey: Redacted.make("connector-token-key"),
  cloudMintPrivateKey: Redacted.make("cloud-private-key"),
  cloudMintPublicKey: "cloud-public-key",
  managedEndpointBaseDomain: "example.test",
  managedEndpointNamespace: "gs",
  managedEndpointCleanupMode: "off",
  legacyManagedEndpointCleanupMode: "off",
});

it.effect("an owner relay accepts exactly the owner token and never asks Clerk", () =>
  Effect.gen(function* () {
    const asked: Array<string> = [];
    // A Clerk session that would verify must not open an owner-mode relay.
    const clerk = IdentityProvider.IdentityProvider.of({
      verifySessionToken: (token) =>
        Effect.sync(() => {
          asked.push(token);
          return { sub: "user_session", aud: "t3-code-relay" };
        }),
      verifyOAuthToken: (token) =>
        Effect.sync(() => {
          asked.push(token);
          return { sub: "user_oauth" };
        }),
      getUserEmails: () => Effect.succeed({ primaryEmail: null, verifiedEmails: [] }),
    });

    for (const acceptClerkOAuthToken of [true, false]) {
      expect(
        yield* verifyRelaySubjectToken(config, clerk, OWNER_TOKEN, { acceptClerkOAuthToken }),
      ).toEqual({ sub: "owner-1", mode: "owner_token" });

      for (const rejected of [
        "session-token",
        OWNER_TOKEN.slice(0, -1),
        `${OWNER_TOKEN}0`,
        `${OWNER_TOKEN.slice(0, -1)}e`,
        OWNER_TOKEN.toUpperCase(),
        ` ${OWNER_TOKEN}`,
      ]) {
        const error = yield* verifyRelaySubjectToken(config, clerk, rejected, {
          acceptClerkOAuthToken,
        }).pipe(Effect.flip);
        expect(error._tag).toBe("OwnerTokenRejected");
      }
    }
    expect(asked).toEqual([]);
  }).pipe(Effect.provide(NodeCrypto.layerDigest)),
);
