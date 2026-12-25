import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as RelayConfiguration from "../Config.ts";
import * as ManagedEndpointAllocations from "../environments/ManagedEndpointAllocations.ts";
import * as ManagedEndpointConnectorTokens from "../environments/ManagedEndpointConnectorTokens.ts";
import { layerWebcrypto } from "../runtime.ts";
import * as ManagedEndpointProvider from "../environments/ManagedEndpointProvider.ts";
import * as ManagedEndpointReaper from "../environments/ManagedEndpointReaper.ts";
import * as ManagedTunnelLimits from "../environments/ManagedTunnelLimits.ts";
import * as CloudflareTunnels from "./CloudflareTunnels.ts";

const TOKEN = "cf-test-token-never-printed-0123456789";
const ACCOUNT = "a".repeat(32);
const ZONE = "b".repeat(32);

const settings: CloudflareTunnels.CloudflareTunnelSettings = {
  accountId: ACCOUNT,
  apiToken: Redacted.make(TOKEN),
  zoneId: ZONE,
  baseDomain: "thegradespace.com",
  hostPrefix: "gs",
  cleanupMode: "enabled",
};

const config = RelayConfiguration.RelayConfiguration.of({
  relayIssuer: "https://connect.example.test",
  apns: null,
  auth: { mode: "owner", ownerToken: Redacted.make("o".repeat(32)), ownerUserId: "owner" },
  apnsDeliveryJobSigningSecret: Redacted.make("job-secret"),
  managedEndpointConnectorTokenKey: Redacted.make("connector-token-key"),
  cloudMintPrivateKey: Redacted.make("cloud-private-key"),
  cloudMintPublicKey: "cloud-public-key",
  managedEndpointBaseDomain: settings.baseDomain,
  managedEndpointNamespace: settings.hostPrefix,
  managedEndpointCleanupMode: settings.cleanupMode,
  legacyManagedEndpointCleanupMode: "off",
});

interface FakeTunnel {
  id: string;
  name: string;
  status: string;
  created_at: string;
  conns_inactive_at: string | null;
  config: { ingress: ReadonlyArray<{ hostname?: string; service: string }> } | null;
}

interface FakeRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
}

/** Cloudflare's v4 API, in memory, for the calls the relay makes. Anything else is a 404. */
function fakeCloudflare(options?: { readonly rateLimited?: boolean }) {
  const tunnels = new Map<string, FakeTunnel>();
  const records = new Map<string, FakeRecord>();
  const seenTokens = new Set<string>();
  let nextId = 0;
  const client = HttpClient.make((request) =>
    Effect.sync(() => {
      const url = new URL(request.url);
      seenTokens.add(request.headers.authorization ?? "");
      const body =
        request.body._tag === "Uint8Array"
          ? JSON.parse(new TextDecoder().decode(request.body.body))
          : undefined;
      const reply = (status: number, payload: Record<string, unknown>) =>
        HttpClientResponse.fromWeb(
          request,
          new Response(JSON.stringify({ success: status < 300, errors: [], ...payload }), {
            status,
            headers: { "content-type": "application/json" },
          }),
        );
      const fail = (status: number, code: number, message: string) =>
        reply(status, { errors: [{ code, message }], result: null });
      if (options?.rateLimited) return fail(429, 10000, "rate limited");

      const tunnelBase = `/client/v4/accounts/${ACCOUNT}/cfd_tunnel`;
      const recordBase = `/client/v4/zones/${ZONE}/dns_records`;
      const path = url.pathname;
      const view = (tunnel: FakeTunnel) => {
        const { config: _config, ...rest } = tunnel;
        return rest;
      };

      if (path === tunnelBase && request.method === "GET") {
        const params = url.searchParams;
        const result = [...tunnels.values()].filter(
          (tunnel) =>
            (!params.has("name") || tunnel.name === params.get("name")) &&
            (!params.has("include_prefix") ||
              tunnel.name.startsWith(params.get("include_prefix")!)) &&
            (!params.has("status") || tunnel.status === params.get("status")),
        );
        return reply(200, {
          result: result.map(view),
          result_info: { page: 1, per_page: 100, total_count: result.length },
        });
      }
      if (path === tunnelBase && request.method === "POST") {
        const tunnel: FakeTunnel = {
          id: `tunnel-${++nextId}`,
          name: body.name,
          status: "inactive",
          created_at: "1969-12-31T00:00:00.000Z",
          conns_inactive_at: null,
          config: null,
        };
        tunnels.set(tunnel.id, tunnel);
        return reply(200, { result: view(tunnel) });
      }
      const tunnelMatch =
        /^(?:.*\/cfd_tunnel\/)([^/]+)(\/configurations|\/token|\/connections)?$/u.exec(path);
      if (path.startsWith(`${tunnelBase}/`) && tunnelMatch) {
        const tunnel = tunnels.get(tunnelMatch[1]!);
        if (tunnel === undefined) return fail(404, 1003, "tunnel not found");
        switch (`${request.method} ${tunnelMatch[2] ?? ""}`) {
          case "GET ":
            return reply(200, { result: view(tunnel) });
          case "DELETE ":
            tunnels.delete(tunnel.id);
            return reply(200, { result: view(tunnel) });
          case "PATCH ":
            return reply(200, { result: view(tunnel) });
          case "PUT /configurations":
            tunnel.config = body.config;
            return reply(200, { result: { config: body.config } });
          case "GET /configurations":
            return tunnel.config === null
              ? fail(404, 1055, "no configuration")
              : reply(200, { result: { config: tunnel.config } });
          case "GET /token":
            return reply(200, { result: `connector-token-for-${tunnel.id}` });
          case "DELETE /connections":
            return reply(200, { result: null });
        }
      }
      if (path === recordBase && request.method === "GET") {
        const name = url.searchParams.get("name");
        return reply(200, {
          result: [...records.values()].filter((record) => record.name === name),
        });
      }
      if (path === recordBase && request.method === "POST") {
        const record: FakeRecord = { id: `record-${++nextId}`, ...body };
        records.set(record.id, record);
        return reply(200, { result: record });
      }
      if (path.startsWith(`${recordBase}/`)) {
        const id = path.slice(recordBase.length + 1);
        const record = records.get(id);
        if (record === undefined) return fail(404, 81044, "record not found");
        if (request.method === "PUT") {
          records.set(id, { id, ...body });
          return reply(200, { result: records.get(id) });
        }
        if (request.method === "DELETE") {
          records.delete(id);
          return reply(200, { result: { id } });
        }
      }
      return fail(404, 7003, "no route");
    }),
  );
  return { client, tunnels, records, seenTokens };
}

const key = (input: { readonly userId: string; readonly environmentId: string }) =>
  `${input.userId}:${input.environmentId}`;

// Just enough of the Postgres-backed store: generations guard every claim, as there.
function memoryAllocations() {
  const rows = new Map<string, ManagedEndpointAllocations.ManagedEndpointAllocation>();
  const recovery = new Set<string>();
  const bump = (
    input: { readonly userId: string; readonly environmentId: string },
    change: Partial<ManagedEndpointAllocations.ManagedEndpointAllocation> = {},
  ) => {
    const row = rows.get(key(input))!;
    const next = { ...row, ...change, generation: row.generation + 1, updatedAt: "now" };
    rows.set(key(input), next);
    return next.generation;
  };
  const matches = (input: {
    readonly userId: string;
    readonly environmentId: string;
    readonly generation: number;
    readonly tunnelId?: string;
  }) => {
    const row = rows.get(key(input));
    return (
      row !== undefined &&
      row.generation === input.generation &&
      (input.tunnelId === undefined || row.tunnelId === input.tunnelId)
    );
  };
  const service = ManagedEndpointAllocations.ManagedEndpointAllocations.of({
    get: (input) => Effect.sync(() => rows.get(key(input)) ?? null),
    getByTunnelName: (name) =>
      Effect.sync(() => [...rows.values()].find((row) => row.tunnelName === name) ?? null),
    reserve: (input) =>
      Effect.sync(() => {
        const row = rows.get(key(input)) ?? {
          ...input,
          tunnelId: null,
          dnsRecordId: null,
          readyAt: null,
          origin: null,
          connectorToken: null,
          updatedAt: "now",
          generation: 0,
          tunnelReleasedAt: null,
        };
        rows.set(key(input), row);
        return row;
      }),
    recordTunnel: (input) =>
      Effect.sync(() =>
        matches({
          userId: input.userId,
          environmentId: input.environmentId,
          generation: input.generation,
        })
          ? bump(input, { tunnelId: input.tunnelId, tunnelReleasedAt: null })
          : null,
      ),
    recordDns: (input) =>
      Effect.sync(() => (matches(input) ? bump(input, { dnsRecordId: input.dnsRecordId }) : null)),
    markReady: (input) =>
      Effect.sync(() => {
        if (!matches(input)) return false;
        bump(input, { readyAt: "1970-01-01T00:00:00.000Z", origin: input.origin });
        return true;
      }),
    recordConnectorToken: (input) =>
      Effect.sync(() => {
        const row = rows.get(key(input));
        if (row === undefined || !matches(input) || row.tunnelReleasedAt !== null) return;
        rows.set(key(input), { ...row, connectorToken: input.connectorToken });
      }),
    enableRecovery: (input) =>
      Effect.sync(() => {
        if (rows.get(key(input))?.tunnelId !== input.tunnelId) return false;
        recovery.add(key(input));
        return true;
      }),
    listByTunnelNames: (names) =>
      Effect.sync(() =>
        [...rows.values()]
          .filter((row) => names.includes(row.tunnelName))
          .map((row) => ({ ...row, recoveryEnabled: recovery.has(key(row)) })),
      ),
    claimRelease: (input) =>
      Effect.sync(() =>
        matches(input)
          ? bump(input, input.markReleased ? { tunnelReleasedAt: "1970-01-01T00:00:00.000Z" } : {})
          : null,
      ),
    withClaimedTunnel: (input, effect) =>
      Effect.suspend(() => (matches(input) ? Effect.asSome(effect) : Effect.succeedNone)),
    claimDeprovision: (input) => Effect.sync(() => (matches(input) ? bump(input) : null)),
    removeClaimed: (input) => Effect.sync(() => (matches(input) ? rows.delete(key(input)) : false)),
  });
  return { service, rows };
}

const unlimited = ManagedTunnelLimits.ManagedTunnelLimits.of({
  withCapacity: (_input, reserve) => reserve,
  getOverride: () => Effect.succeed(null),
});

function harness(options?: { readonly rateLimited?: boolean }) {
  const cloudflare = fakeCloudflare(options);
  const allocations = memoryAllocations();
  const layer = ManagedEndpointReaper.layer.pipe(
    Layer.provideMerge(CloudflareTunnels.layerReleaseInProcess),
    Layer.provideMerge(ManagedEndpointProvider.layer),
    Layer.provideMerge(CloudflareTunnels.layerClients(settings)),
    Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
    Layer.provide(RelayConfiguration.layer(config)),
    Layer.provide(Layer.succeed(HttpClient.HttpClient, cloudflare.client)),
    Layer.provide(
      Layer.succeed(ManagedEndpointAllocations.ManagedEndpointAllocations, allocations.service),
    ),
    Layer.provide(
      ManagedEndpointConnectorTokens.layer.pipe(
        Layer.provide(RelayConfiguration.layer(config)),
        Layer.provide(layerWebcrypto),
      ),
    ),
    Layer.provide(Layer.succeed(ManagedTunnelLimits.ManagedTunnelLimits, unlimited)),
  );
  return { cloudflare, allocations, layer };
}

const link = { userId: "owner", environmentId: "env_macbook" } as const;
const origin = { localHttpHost: "127.0.0.1", localHttpPort: 3773 } as const;

describe("Node relay Cloudflare tunnels", () => {
  it.effect("a link gets its own tunnel and a proxied gs-<hex> CNAME; unlink removes both", () => {
    const { cloudflare, layer } = harness();
    return Effect.gen(function* () {
      const provider = yield* ManagedEndpointProvider.ManagedEndpointProvider;
      const provisioned = yield* provider.provision({ ...link, origin });

      const hostname = new URL(provisioned.endpoint.httpBaseUrl).hostname;
      expect(hostname).toMatch(/^gs-[0-9a-f]{16}\.thegradespace\.com$/u);
      expect(provisioned.endpoint.wsBaseUrl).toBe(`wss://${hostname}/ws`);

      const [tunnel] = [...cloudflare.tunnels.values()];
      expect(tunnel?.name).toBe(`t3coderelay-managedendpoint-${hostname.split(".")[0]}`);
      expect(tunnel?.config?.ingress).toEqual([
        { hostname, service: "http://127.0.0.1:3773" },
        { service: "http_status:404" },
      ]);
      expect(provisioned.runtime.connectorToken).toBe(`connector-token-for-${tunnel?.id}`);
      expect([...cloudflare.records.values()]).toEqual([
        {
          id: expect.any(String),
          type: "CNAME",
          name: hostname,
          content: `${tunnel?.id}.cfargotunnel.com`,
          ttl: 1,
          proxied: true,
        },
      ]);
      expect([...cloudflare.seenTokens]).toEqual([`Bearer ${TOKEN}`]);

      const target = yield* provider.prepareDeprovision(link);
      expect(yield* provider.deprovision({ ...link, target })).toBe(true);
      expect(cloudflare.tunnels.size).toBe(0);
      expect(cloudflare.records.size).toBe(0);
    }).pipe(Effect.provide(layer));
  });

  it.effect("the reaper releases a tunnel that has been down past its grace period", () => {
    const { cloudflare, allocations, layer } = harness();
    return Effect.gen(function* () {
      const provider = yield* ManagedEndpointProvider.ManagedEndpointProvider;
      const provisioned = yield* provider.provision({ ...link, origin });
      const tunnel = [...cloudflare.tunnels.values()][0]!;
      yield* allocations.service.enableRecovery({
        ...link,
        tunnelId: tunnel.id,
        environmentPublicKey: "environment-public-key",
        origin,
      });
      tunnel.status = "down";
      tunnel.conns_inactive_at = "1969-12-31T00:00:00.000Z";

      const result = yield* (yield* ManagedEndpointReaper.ManagedEndpointReaper).sweep;

      expect(result).toMatchObject({ mode: "enabled", enqueued: 1 });
      expect(cloudflare.tunnels.size).toBe(0);
      // The hostname stays reserved, so the computer comes back at the same address.
      expect(cloudflare.records.size).toBe(1);
      expect(allocations.rows.get(key(link))?.hostname).toBe(
        new URL(provisioned.endpoint.httpBaseUrl).hostname,
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect("a missing tunnel is a 404 the provider understands, and a 429 a rate limit", () =>
    Effect.gen(function* () {
      const missing = yield* Effect.gen(function* () {
        const tunnels = yield* ManagedEndpointProvider.ManagedEndpointTunnelClient;
        return yield* Effect.flip(tunnels.get("gone"));
      }).pipe(Effect.provide(harness().layer));
      expect(missing.cause).toMatchObject({ _tag: "CloudflareApiError", status: 404 });

      const limited = yield* Effect.gen(function* () {
        const dns = yield* ManagedEndpointProvider.ManagedEndpointDnsClient;
        return yield* Effect.flip(dns.listRecords("gs-0000000000000000.thegradespace.com"));
      }).pipe(Effect.provide(harness({ rateLimited: true }).layer));
      expect(ManagedEndpointProvider.isCloudflareRateLimited(limited)).toBe(true);
      expect(limited.message).not.toContain(TOKEN);
      expect(String(limited.cause)).not.toContain(TOKEN);
    }),
  );
});

const loadWith = (env: Record<string, string>) =>
  CloudflareTunnels.loadCloudflare.pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env))),
  );

const complete = {
  RELAY_CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
  RELAY_CLOUDFLARE_API_TOKEN: TOKEN,
  RELAY_CLOUDFLARE_ZONE_ID: ZONE,
  RELAY_MANAGED_ENDPOINT_BASE_DOMAIN: "thegradespace.com",
};

describe("loadCloudflare", () => {
  it.effect("stays off with no settings, including Compose's empty strings", () =>
    Effect.gen(function* () {
      expect(yield* loadWith({})).toBeNull();
      expect(
        yield* loadWith(Object.fromEntries(Object.keys(complete).map((name) => [name, ""]))),
      ).toBeNull();
    }),
  );

  it.effect("turns on with all four, defaulting the prefix to gs and cleanup to enabled", () =>
    Effect.gen(function* () {
      const loaded = yield* loadWith(complete);
      expect(loaded).toMatchObject({
        accountId: ACCOUNT,
        zoneId: ZONE,
        baseDomain: "thegradespace.com",
        hostPrefix: "gs",
        cleanupMode: "enabled",
      });
      expect(loaded && Redacted.value(loaded.apiToken)).toBe(TOKEN);
    }),
  );

  it.effect.each([
    [
      { RELAY_CLOUDFLARE_API_TOKEN: TOKEN },
      "RELAY_CLOUDFLARE_ACCOUNT_ID, RELAY_CLOUDFLARE_ZONE_ID",
    ],
    [{ ...complete, RELAY_CLOUDFLARE_ZONE_ID: "thegradespace.com" }, "RELAY_CLOUDFLARE_ZONE_ID"],
    [{ ...complete, RELAY_MANAGED_ENDPOINT_BASE_DOMAIN: "https://x.com" }, "BASE_DOMAIN"],
    [{ ...complete, RELAY_MANAGED_ENDPOINT_HOST_PREFIX: "GS_" }, "HOST_PREFIX"],
    [{ ...complete, RELAY_TUNNEL_CLEANUP_MODE: "sometimes" }, "RELAY_TUNNEL_CLEANUP_MODE"],
    [{ RELAY_MANAGED_ENDPOINT_HOST_PREFIX: "gs" }, "only applies with"],
  ] as const)("refuses a half-done setup at startup: %o", ([env, expected]) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(loadWith(env));
      expect(error.message).toContain(expected);
      expect(error.message).not.toContain(TOKEN);
    }),
  );
});
