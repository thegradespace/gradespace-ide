import { expect, it } from "@effect/vitest";
import { isNull } from "drizzle-orm";
import * as Aead from "effect/crypto/Aead";
import * as Digest from "effect/crypto/Digest";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as PGliteRelayDb from "../../testkit/PGliteRelayDb.ts";
import { ownerTokenGeneration } from "../auth/ownerTokenGeneration.ts";
import * as RelayConfiguration from "../Config.ts";
import * as EnvironmentCredentials from "../environments/EnvironmentCredentials.ts";
import * as EnvironmentLinks from "../environments/EnvironmentLinks.ts";
import * as ManagedEndpointAllocations from "../environments/ManagedEndpointAllocations.ts";
import * as ManagedEndpointConnectorTokens from "../environments/ManagedEndpointConnectorTokens.ts";
import * as ManagedEndpointProvider from "../environments/ManagedEndpointProvider.ts";
import * as ManagedTunnelLimits from "../environments/ManagedTunnelLimits.ts";
import * as CloudflareTunnels from "../node/CloudflareTunnels.ts";
import { layerHookInboxOff } from "../node/runtime.ts";
import {
  relayEnvironmentCredentials,
  relayEnvironmentLinks,
  relayLiveActivities,
  relayManagedEndpointAllocations,
  relayMobileDevices,
  relayOwnerTokenGenerations,
} from "../persistence/schema.ts";
import * as OwnerTokenRotation from "./OwnerTokenRotation.ts";

const OWNER = "owner";
const FIRST_TOKEN = "first-owner-token-0123456789abcdef0123456789";
const SECOND_TOKEN = "second-owner-token-0123456789abcdef012345678";
const NOW = "2026-12-23T00:00:00.000Z";
// Starting PGlite with every migration can take longer than the default 5s when files run together.
const PGLITE_TIMEOUT = 30_000;

const configWith = (auth: RelayConfiguration.RelayAuthSettings) =>
  RelayConfiguration.RelayConfiguration.of({
    relayIssuer: "https://connect.example.test",
    apns: null,
    auth,
    apnsDeliveryJobSigningSecret: Redacted.make("job-secret"),
    managedEndpointConnectorTokenKey: Redacted.make("connector-token-key"),
    cloudMintPrivateKey: Redacted.make("cloud-private-key"),
    cloudMintPublicKey: "cloud-public-key",
    managedEndpointBaseDomain: "example.test",
    managedEndpointNamespace: "gs",
    managedEndpointCleanupMode: "enabled",
    legacyManagedEndpointCleanupMode: "off",
  });

const ownerConfig = (token: string) =>
  configWith({ mode: "owner", ownerToken: Redacted.make(token), ownerUserId: OWNER });

const cloudflare: CloudflareTunnels.CloudflareTunnelSettings = {
  accountId: "a".repeat(32),
  apiToken: Redacted.make("cf-test-token-never-printed-0123456789"),
  zoneId: "b".repeat(32),
  baseDomain: "example.test",
  hostPrefix: "gs",
  cleanupMode: "enabled",
};

/** A relay database holding what one owner token set up: a phone, two computers, one with a tunnel. */
const setUp = Effect.fn("test.setUp")(function* (options?: { readonly cloudflareFails?: boolean }) {
  const pglite = yield* PGliteRelayDb.makePgliteRelayDb;
  const { db } = pglite;
  // Cloudflare's API is the only part faked: it deletes whatever it is asked to, or is down.
  const cloudflareCalls: Array<string> = [];
  const layerCloudflareApi = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        cloudflareCalls.push(
          `${request.method} ${new URL(request.url).pathname.split("/").at(-1)}`,
        );
        const failed = options?.cloudflareFails === true;
        return HttpClientResponse.fromWeb(
          request,
          Response.json(
            {
              success: !failed,
              errors: failed ? [{ code: 10000, message: "down" }] : [],
              result: {},
            },
            { status: failed ? 500 : 200 },
          ),
        );
      }),
    ),
  );
  const layerFor = (config: RelayConfiguration.RelayConfiguration["Service"]) =>
    ManagedEndpointProvider.layer.pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          EnvironmentLinks.layer,
          EnvironmentCredentials.layer,
          ManagedEndpointAllocations.layer,
          ManagedEndpointConnectorTokens.layer,
          // Limits only gate new tunnels, and the real ones ask T3 Chat.
          Layer.succeed(
            ManagedTunnelLimits.ManagedTunnelLimits,
            ManagedTunnelLimits.ManagedTunnelLimits.of({
              withCapacity: (_input, reserve) => reserve,
              getOverride: () => Effect.succeed(null),
            }),
          ),
          CloudflareTunnels.layerClients(cloudflare),
          layerHookInboxOff,
        ),
      ),
      Layer.provideMerge(pglite.layer),
      Layer.provideMerge(RelayConfiguration.layer(config)),
      Layer.provide(layerCloudflareApi),
      Layer.provide(
        Layer.mergeAll(Aead.layerWebCrypto, Digest.layerWebCrypto).pipe(
          Layer.provideMerge(SecureRandom.layerWebCrypto),
        ),
      ),
    );
  const layer = layerFor(ownerConfig(FIRST_TOKEN));

  const credentialTokens = yield* Effect.gen(function* () {
    const credentials = yield* EnvironmentCredentials.EnvironmentCredentials;
    const tokens: Array<string> = [];
    for (const environmentId of ["env-tunnel", "env-alerts"]) {
      yield* Effect.promise(() =>
        db.insert(relayEnvironmentLinks).values({
          userId: OWNER,
          environmentId,
          environmentPublicKey: `key-${environmentId}`,
          endpointHttpBaseUrl: "https://gs-0123456789abcdef.example.test",
          endpointWsBaseUrl: "wss://gs-0123456789abcdef.example.test/ws",
          endpointProviderKind: environmentId === "env-tunnel" ? "managed" : "manual",
          managedTunnelsEnabled: environmentId === "env-tunnel",
          createdAt: NOW,
          updatedAt: NOW,
        }),
      );
      tokens.push(
        yield* credentials.create({ environmentId, environmentPublicKey: `key-${environmentId}` }),
      );
    }
    return tokens;
  }).pipe(Effect.provide(layer));
  yield* Effect.promise(async () => {
    await db.insert(relayManagedEndpointAllocations).values({
      userId: OWNER,
      environmentId: "env-tunnel",
      hostname: "gs-0123456789abcdef.example.test",
      tunnelId: "tunnel-1",
      tunnelName: "t3coderelay-managedendpoint-gs-0123456789abcdef",
      dnsRecordId: "record-1",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(relayMobileDevices).values({
      userId: OWNER,
      deviceId: "phone-1",
      platform: "ios",
      pushToken: "push-token-1",
      preferencesJson: {
        liveActivitiesEnabled: true,
        notificationsEnabled: true,
        notifyOnApproval: true,
        notifyOnInput: true,
        notifyOnCompletion: true,
        notifyOnFailure: true,
      },
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(relayLiveActivities).values({
      userId: OWNER,
      deviceId: "phone-1",
      activityPushToken: "activity-token-1",
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  const start = (config: RelayConfiguration.RelayConfiguration["Service"]) =>
    OwnerTokenRotation.reconcileOwnerToken().pipe(Effect.provide(layerFor(config)));
  const count = Effect.promise(async () => ({
    devices: (await db.select().from(relayMobileDevices)).length,
    liveActivities: (await db.select().from(relayLiveActivities)).length,
    activeLinks: (
      await db.select().from(relayEnvironmentLinks).where(isNull(relayEnvironmentLinks.revokedAt))
    ).length,
    activeCredentials: (
      await db
        .select()
        .from(relayEnvironmentCredentials)
        .where(isNull(relayEnvironmentCredentials.revokedAt))
    ).length,
    allocations: (await db.select().from(relayManagedEndpointAllocations)).length,
    generations: (await db.select().from(relayOwnerTokenGenerations)).map((row) => row.generation),
  }));
  const authenticates = (token: string) =>
    EnvironmentCredentials.EnvironmentCredentials.pipe(
      Effect.flatMap((credentials) => credentials.authenticate(token)),
      Effect.map(Option.isSome),
      // A fresh service, as after a restart: the accepted-credential cache is per process.
      Effect.provide(Layer.fresh(layer)),
    );
  return { start, count, cloudflareCalls, credentialTokens, authenticates };
});

const untouched = {
  devices: 1,
  liveActivities: 1,
  activeLinks: 2,
  activeCredentials: 2,
  allocations: 1,
};

it.effect(
  "the first start records the owner token generation and removes nothing",
  () =>
    Effect.gen(function* () {
      const relay = yield* setUp();
      const first = ownerTokenGeneration(ownerConfig(FIRST_TOKEN).auth)!;
      expect(first).toMatch(/^[A-Za-z0-9_-]{16}$/u);
      expect(first).not.toBe(ownerTokenGeneration(ownerConfig(SECOND_TOKEN).auth));

      expect(yield* relay.start(ownerConfig(FIRST_TOKEN))).toEqual({ outcome: "adopted" });
      expect(yield* relay.count).toEqual({ ...untouched, generations: [first] });

      expect(yield* relay.start(ownerConfig(FIRST_TOKEN))).toEqual({ outcome: "unchanged" });
      expect(yield* relay.count).toEqual({ ...untouched, generations: [first] });
      expect(relay.cloudflareCalls).toEqual([]);
    }),
  PGLITE_TIMEOUT,
);

it.effect(
  "a start with another owner token removes phones, credentials and links, once",
  () =>
    Effect.gen(function* () {
      const relay = yield* setUp();
      yield* relay.start(ownerConfig(FIRST_TOKEN));

      expect(yield* relay.start(ownerConfig(SECOND_TOKEN))).toEqual({
        outcome: "replaced",
        devices: 1,
        liveActivities: 1,
        credentials: 2,
        links: 2,
        tunnelsLeft: [],
      });
      const second = ownerTokenGeneration(ownerConfig(SECOND_TOKEN).auth)!;
      expect(yield* relay.count).toEqual({
        devices: 0,
        liveActivities: 0,
        activeLinks: 0,
        activeCredentials: 0,
        allocations: 0,
        generations: [second],
      });
      // The unlink path released the computer's DNS record and tunnel.
      expect(relay.cloudflareCalls).toEqual(["DELETE record-1", "DELETE tunnel-1"]);
      for (const token of relay.credentialTokens) {
        expect(yield* relay.authenticates(token)).toBe(false);
      }

      expect(yield* relay.start(ownerConfig(SECOND_TOKEN))).toEqual({ outcome: "unchanged" });
      expect(relay.cloudflareCalls).toHaveLength(2);
    }),
  PGLITE_TIMEOUT,
);

it.effect(
  "a tunnel Cloudflare will not release does not stop the start, and stays recorded",
  () =>
    Effect.gen(function* () {
      const relay = yield* setUp({ cloudflareFails: true });
      yield* relay.start(ownerConfig(FIRST_TOKEN));

      expect(yield* relay.start(ownerConfig(SECOND_TOKEN))).toMatchObject({
        outcome: "replaced",
        links: 2,
        credentials: 2,
        tunnelsLeft: ["env-tunnel"],
      });
      expect(yield* relay.count).toMatchObject({
        activeLinks: 0,
        activeCredentials: 0,
        devices: 0,
        // The row the reaper and a later unlink need to find the tunnel.
        allocations: 1,
        generations: [ownerTokenGeneration(ownerConfig(SECOND_TOKEN).auth)],
      });
    }),
  PGLITE_TIMEOUT,
);

it.effect(
  "a relay that signs in with Clerk keeps no generation and removes nothing",
  () =>
    Effect.gen(function* () {
      const relay = yield* setUp();
      const clerk = configWith({
        mode: "clerk",
        secretKey: Redacted.make("clerk-secret"),
        publishableKey: "pk_test_test",
        jwtAudience: "t3-code-relay",
      });
      expect(yield* relay.start(clerk)).toEqual({ outcome: "not-owner-mode" });
      expect(yield* relay.count).toEqual({ ...untouched, generations: [] });
    }),
  PGLITE_TIMEOUT,
);
