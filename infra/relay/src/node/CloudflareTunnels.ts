import * as Cause from "effect/Cause";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Base64 from "effect/encoding/Base64";
import * as Function from "effect/Function";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import * as RelayConfiguration from "../Config.ts";
import * as ManagedEndpointProvider from "../environments/ManagedEndpointProvider.ts";
import * as ManagedEndpointReaper from "../environments/ManagedEndpointReaper.ts";
import * as ManagedEndpointReleaseQueue from "../environments/ManagedEndpointReleaseQueue.ts";
import { optionalText, RelayEnvInvalid } from "./env.ts";

/** What the Node relay needs to give each linked computer its own Cloudflare Tunnel. */
export interface CloudflareTunnelSettings {
  readonly accountId: string;
  readonly apiToken: Redacted.Redacted<string>;
  readonly zoneId: string;
  /** Hostnames are `<hostPrefix>-<16 hex>.<baseDomain>`, one label below the zone. */
  readonly baseDomain: string;
  readonly hostPrefix: string;
  readonly cleanupMode: RelayConfiguration.ManagedEndpointCleanupMode;
}

const isCleanupMode = Schema.is(RelayConfiguration.ManagedEndpointCleanupMode);
const CLOUDFLARE_ID = /^[0-9a-f]{32}$/u;
// One DNS label, already in the form the hostname slug keeps unchanged.
const HOST_PREFIX = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;
const DNS_NAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u;

const CLOUDFLARE_VARIABLES = [
  "RELAY_CLOUDFLARE_ACCOUNT_ID",
  "RELAY_CLOUDFLARE_API_TOKEN",
  "RELAY_CLOUDFLARE_ZONE_ID",
  "RELAY_MANAGED_ENDPOINT_BASE_DOMAIN",
] as const;

/** All four set turns tunnels on; none keeps them off; anything between is a mistake worth stopping for. */
export const loadCloudflare = Effect.gen(function* () {
  const accountId = yield* optionalText("RELAY_CLOUDFLARE_ACCOUNT_ID");
  const apiToken = yield* optionalText("RELAY_CLOUDFLARE_API_TOKEN");
  const zoneId = yield* optionalText("RELAY_CLOUDFLARE_ZONE_ID");
  const baseDomain = yield* optionalText("RELAY_MANAGED_ENDPOINT_BASE_DOMAIN");
  const hostPrefix = yield* optionalText("RELAY_MANAGED_ENDPOINT_HOST_PREFIX");
  const cleanupMode = yield* optionalText("RELAY_TUNNEL_CLEANUP_MODE");
  const given = [accountId, apiToken, zoneId, baseDomain];
  if (given.every(Option.isNone)) {
    for (const [variable, value] of [
      ["RELAY_MANAGED_ENDPOINT_HOST_PREFIX", hostPrefix],
      ["RELAY_TUNNEL_CLEANUP_MODE", cleanupMode],
    ] as const) {
      if (Option.isSome(value)) {
        return yield* new RelayEnvInvalid({
          variable,
          problem: `only applies with ${CLOUDFLARE_VARIABLES.join(", ")}`,
        });
      }
    }
    return null;
  }
  if (
    Option.isNone(accountId) ||
    Option.isNone(apiToken) ||
    Option.isNone(zoneId) ||
    Option.isNone(baseDomain)
  ) {
    return yield* new RelayEnvInvalid({
      variable: CLOUDFLARE_VARIABLES.filter((_, index) => Option.isNone(given[index]!)).join(", "),
      problem: `must be set too: managed tunnels need all of ${CLOUDFLARE_VARIABLES.join(", ")}`,
    });
  }
  if (!CLOUDFLARE_ID.test(accountId.value)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_CLOUDFLARE_ACCOUNT_ID",
      problem: "must be the 32-character hex account id from the Cloudflare dashboard",
    });
  }
  if (!CLOUDFLARE_ID.test(zoneId.value)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_CLOUDFLARE_ZONE_ID",
      problem: "must be the 32-character hex zone id from the Cloudflare dashboard",
    });
  }
  if (!/^[\x21-\x7e]{20,}$/u.test(apiToken.value)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_CLOUDFLARE_API_TOKEN",
      problem: "must be a Cloudflare API token (20 or more printable characters, no spaces)",
    });
  }
  if (!DNS_NAME.test(baseDomain.value)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_MANAGED_ENDPOINT_BASE_DOMAIN",
      problem: "must be a lowercase domain such as example.com, with no scheme or path",
    });
  }
  const prefix = Option.getOrElse(hostPrefix, () => "gs");
  if (!HOST_PREFIX.test(prefix)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_MANAGED_ENDPOINT_HOST_PREFIX",
      problem:
        "must be 1 to 32 lowercase letters, digits or hyphens, not starting or ending with one",
    });
  }
  const mode = Option.getOrElse(cleanupMode, () => "enabled");
  if (!isCleanupMode(mode)) {
    return yield* new RelayEnvInvalid({
      variable: "RELAY_TUNNEL_CLEANUP_MODE",
      problem: "must be enabled, dry-run or off",
    });
  }
  return {
    accountId: accountId.value,
    apiToken: Redacted.make(apiToken.value),
    zoneId: zoneId.value,
    baseDomain: baseDomain.value,
    hostPrefix: prefix,
    cleanupMode: mode,
  } satisfies CloudflareTunnelSettings;
});

export const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4";
// The Worker's gate allows the same per call; the reaper passes a longer one for big lists.
const DEFAULT_TIMEOUT = Duration.seconds(8);
// Cloudflare reports a tunnel without remote configuration as code 1055, not 404.
const TUNNEL_CONFIGURATION_NOT_FOUND = 1055;

/** Never carries the token: only the method, the path and what Cloudflare said. */
export class CloudflareApiError extends Schema.TaggedError<CloudflareApiError>()(
  "CloudflareApiError",
  {
    method: Schema.String,
    path: Schema.String,
    status: Schema.optionalKey(Schema.Number),
    codes: Schema.Array(Schema.Number),
    detail: Schema.String,
  },
) {
  override get message(): string {
    const status = this.status === undefined ? "failed" : `returned ${this.status}`;
    return `Cloudflare ${this.method} ${this.path} ${status}: ${this.detail}`;
  }
}

const ErrorBody = Schema.Struct({
  errors: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        code: Schema.optionalKey(Schema.Number),
        message: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
});
const decodeErrorBody = Schema.decodeUnknownOption(ErrorBody);

const Nullable = <S extends Schema.Top>(schema: S) => Schema.optionalKey(Schema.NullOr(schema));

const Tunnel = Schema.Struct({
  id: Nullable(Schema.String),
  name: Nullable(Schema.String),
  status: Nullable(Schema.String),
  created_at: Nullable(Schema.String),
  conns_inactive_at: Nullable(Schema.String),
  deleted_at: Nullable(Schema.String),
});

const toTunnel = (tunnel: typeof Tunnel.Type): ManagedEndpointProvider.ManagedEndpointTunnel => ({
  id: tunnel.id ?? null,
  name: tunnel.name ?? null,
  status: tunnel.status ?? null,
  createdAt: tunnel.created_at ?? null,
  connsInactiveAt: tunnel.conns_inactive_at ?? null,
  deletedAt: tunnel.deleted_at ?? null,
});

const ResultInfo = Schema.Struct({
  page: Nullable(Schema.Number),
  per_page: Nullable(Schema.Number),
  total_count: Nullable(Schema.Number),
});

const Ingress = Schema.Array(
  Schema.Struct({
    hostname: Nullable(Schema.String),
    path: Nullable(Schema.String),
    service: Schema.String,
  }),
);

const DnsRecord = Schema.Struct({ id: Schema.String, name: Schema.String });

// Every v4 answer wraps its payload in `result`, with paging in `result_info`.
const envelope = <S extends Schema.Top>(result: S) =>
  Schema.decodeUnknownEffect(Schema.Struct({ result, result_info: Nullable(ResultInfo) }));
const decodeTunnel = envelope(Tunnel);
const decodeTunnels = envelope(Schema.Array(Tunnel));
const decodeAnything = envelope(Schema.Unknown);
const decodeText = envelope(Schema.String);
const decodeConfiguration = envelope(
  Schema.Struct({ config: Nullable(Schema.Struct({ ingress: Nullable(Ingress) })) }),
);
const decodeRecord = envelope(DnsRecord);
const decodeRecords = envelope(Schema.Array(DnsRecord));

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** A token-authenticated Cloudflare v4 client for the few tunnel and DNS calls the relay makes. */
export const makeCloudflareApi = (
  settings: CloudflareTunnelSettings,
  client: HttpClient.HttpClient,
) =>
  Effect.fnUntraced(function* <A, E>(
    method: Method,
    path: string,
    decode: (body: unknown) => Effect.Effect<A, E>,
    options?: {
      readonly urlParams?: Record<string, string>;
      readonly body?: unknown;
      readonly timeout?: Duration.Input;
    },
  ) {
    const failure = (fields: {
      readonly status?: number;
      readonly codes: ReadonlyArray<number>;
      readonly detail: string;
    }) => new CloudflareApiError({ method, path, ...fields });
    const response = yield* HttpClientRequest.make(method)(`${CLOUDFLARE_API}${path}`, {
      acceptJson: true,
      ...(options?.urlParams === undefined ? {} : { urlParams: options.urlParams }),
    }).pipe(
      options?.body === undefined
        ? Function.identity
        : HttpClientRequest.bodyJsonUnsafe(options.body),
      HttpClientRequest.bearerToken(Redacted.value(settings.apiToken)),
      client.execute,
      Effect.timeout(options?.timeout ?? DEFAULT_TIMEOUT),
      Effect.mapError((cause) =>
        failure({
          codes: [],
          detail: Cause.isTimeoutError(cause) ? "timed out" : "request did not complete",
        }),
      ),
    );
    const body = yield* response.json.pipe(Effect.orElseSucceed(() => null));
    if (response.status < 200 || response.status >= 300) {
      const errors = decodeErrorBody(body).pipe((parsed) =>
        parsed._tag === "Some" ? (parsed.value.errors ?? []) : [],
      );
      return yield* failure({
        status: response.status,
        codes: errors.flatMap((error) => (error.code === undefined ? [] : [error.code])),
        detail: errors.flatMap((error) => error.message ?? []).join("; ") || "no detail",
      });
    }
    return yield* decode(body).pipe(
      Effect.mapError(() =>
        failure({ status: response.status, codes: [], detail: "unexpected response body" }),
      ),
    );
  });

export const makeTunnelClient = Effect.fnUntraced(function* (settings: CloudflareTunnelSettings) {
  const api = makeCloudflareApi(settings, yield* HttpClient.HttpClient);
  const random = yield* SecureRandom.SecureRandom;
  const tunnels = `/accounts/${settings.accountId}/cfd_tunnel`;
  const wrap =
    (operation: ManagedEndpointProvider.ManagedEndpointTunnelClientError["operation"]) =>
    (target: { readonly tunnelId?: string; readonly tunnelName?: string }) =>
      Effect.mapError(
        (cause: CloudflareApiError) =>
          new ManagedEndpointProvider.ManagedEndpointTunnelClientError({
            operation,
            ...target,
            cause,
          }),
      );
  return ManagedEndpointProvider.ManagedEndpointTunnelClient.of({
    get: Effect.fn("CloudflareTunnels.get")(function* (tunnelId) {
      const { result } = yield* api("GET", `${tunnels}/${tunnelId}`, decodeTunnel).pipe(
        wrap("get")({ tunnelId }),
      );
      return toTunnel(result);
    }),
    list: Effect.fn("CloudflareTunnels.list")(function* (request, options) {
      const urlParams: Record<string, string> = { is_deleted: String(request.isDeleted) };
      if (request.name !== undefined) urlParams.name = request.name;
      if (request.includePrefix !== undefined) urlParams.include_prefix = request.includePrefix;
      if (request.status !== undefined) urlParams.status = request.status;
      if (request.existedAt !== undefined) urlParams.existed_at = request.existedAt;
      if (request.wasInactiveAt !== undefined) urlParams.was_inactive_at = request.wasInactiveAt;
      if (request.page !== undefined) urlParams.page = String(request.page);
      if (request.perPage !== undefined) urlParams.per_page = String(request.perPage);
      const { result, result_info } = yield* api("GET", tunnels, decodeTunnels, {
        urlParams,
        ...(options?.timeout === undefined ? {} : { timeout: options.timeout }),
      }).pipe(wrap("list")(request.name === undefined ? {} : { tunnelName: request.name }));
      return {
        result: result.map(toTunnel),
        resultInfo:
          result_info === undefined || result_info === null
            ? null
            : {
                page: result_info.page ?? null,
                perPage: result_info.per_page ?? null,
                totalCount: result_info.total_count ?? null,
              },
      };
    }),
    create: Effect.fn("CloudflareTunnels.create")(function* (request) {
      const { result } = yield* api("POST", tunnels, decodeTunnel, {
        body: { name: request.name, config_src: request.configSrc },
      }).pipe(wrap("create")({ tunnelName: request.name }));
      return toTunnel(result);
    }),
    putConfiguration: Effect.fn("CloudflareTunnels.putConfiguration")(function* (tunnelId, config) {
      return yield* api("PUT", `${tunnels}/${tunnelId}/configurations`, decodeAnything, {
        body: { config },
      }).pipe(wrap("put-configuration")({ tunnelId }));
    }),
    getConfiguration: Effect.fn("CloudflareTunnels.getConfiguration")(function* (tunnelId) {
      const response = yield* api(
        "GET",
        `${tunnels}/${tunnelId}/configurations`,
        decodeConfiguration,
      ).pipe(
        Effect.map((body) => body.result.config?.ingress ?? []),
        Effect.catchIf(
          (error) => error.codes.includes(TUNNEL_CONFIGURATION_NOT_FOUND),
          () => Effect.succeed([]),
        ),
        wrap("get-configuration")({ tunnelId }),
      );
      return {
        ingress: response.map((rule) => ({
          service: rule.service,
          ...(rule.hostname === undefined ? {} : { hostname: rule.hostname }),
          ...(rule.path === undefined ? {} : { path: rule.path }),
        })),
      };
    }),
    getToken: Effect.fn("CloudflareTunnels.getToken")(function* (tunnelId) {
      const { result } = yield* api("GET", `${tunnels}/${tunnelId}/token`, decodeText).pipe(
        wrap("get-token")({ tunnelId }),
      );
      return result;
    }),
    delete: Effect.fn("CloudflareTunnels.delete")(function* (tunnelId) {
      return yield* api("DELETE", `${tunnels}/${tunnelId}`, decodeAnything).pipe(
        wrap("delete")({ tunnelId }),
      );
    }),
    // Rotating the secret stops the connectors reconnecting; then the live ones are dropped.
    disconnect: Effect.fn("CloudflareTunnels.disconnect")(function* (tunnelId) {
      const secret = yield* random.randomBytes(32);
      yield* api("PATCH", `${tunnels}/${tunnelId}`, decodeAnything, {
        body: { tunnel_secret: Base64.encode(secret) },
      }).pipe(
        Effect.andThen(api("DELETE", `${tunnels}/${tunnelId}/connections`, decodeAnything)),
        wrap("disconnect")({ tunnelId }),
      );
    }),
  });
});

const normalizeHostname = (hostname: string) => hostname.trim().toLowerCase().replace(/\.$/u, "");

export const makeDnsClient = Effect.fnUntraced(function* (settings: CloudflareTunnelSettings) {
  const api = makeCloudflareApi(settings, yield* HttpClient.HttpClient);
  const records = `/zones/${settings.zoneId}/dns_records`;
  const wrap =
    (operation: ManagedEndpointProvider.ManagedEndpointDnsClientError["operation"]) =>
    (target: { readonly hostname?: string; readonly dnsRecordId?: string }) =>
      Effect.mapError(
        (cause: CloudflareApiError) =>
          new ManagedEndpointProvider.ManagedEndpointDnsClientError({
            operation,
            ...target,
            cause,
          }),
      );
  return ManagedEndpointProvider.ManagedEndpointDnsClient.of({
    listRecords: Effect.fn("CloudflareTunnels.listRecords")(function* (hostname) {
      const wanted = normalizeHostname(hostname);
      const { result } = yield* api("GET", records, decodeRecords, {
        urlParams: { name: wanted, per_page: "100" },
      }).pipe(wrap("list-records")({ hostname }));
      return result
        .filter((record) => normalizeHostname(record.name) === wanted)
        .map((record) => ({ id: record.id }));
    }),
    createRecord: Effect.fn("CloudflareTunnels.createRecord")(function* (request) {
      const { result } = yield* api("POST", records, decodeRecord, { body: request }).pipe(
        wrap("create-record")({ hostname: request.name }),
      );
      return { id: result.id };
    }),
    updateRecord: Effect.fn("CloudflareTunnels.updateRecord")(function* (dnsRecordId, request) {
      return yield* api("PUT", `${records}/${dnsRecordId}`, decodeAnything, {
        body: request,
      }).pipe(wrap("update-record")({ hostname: request.name, dnsRecordId }));
    }),
    deleteRecord: Effect.fn("CloudflareTunnels.deleteRecord")(function* (dnsRecordId) {
      return yield* api("DELETE", `${records}/${dnsRecordId}`, decodeAnything).pipe(
        wrap("delete-record")({ dnsRecordId }),
      );
    }),
  });
});

export const layerClients = (settings: CloudflareTunnelSettings) =>
  Layer.mergeAll(
    Layer.effect(ManagedEndpointProvider.ManagedEndpointTunnelClient, makeTunnelClient(settings)),
    Layer.effect(ManagedEndpointProvider.ManagedEndpointDnsClient, makeDnsClient(settings)),
  );

// The Worker's cron step: a stuck sweep is cut off so the next one still runs.
export const reapManagedEndpoints = ManagedEndpointReaper.ManagedEndpointReaper.pipe(
  Effect.flatMap((reaper) => reaper.sweep.pipe(Effect.timeout("2 minutes"))),
  Effect.tap((result) =>
    result.scanned > 0 ? Effect.logInfo("Finished managed tunnel cleanup", result) : Effect.void,
  ),
  Effect.catchCause((cause) =>
    Cause.hasInterrupts(cause)
      ? Effect.interrupt
      : Effect.logWarning("Failed to clean up inactive managed tunnels", { cause }),
  ),
  Effect.withSpan("relay.maintenance.reap_managed_endpoints"),
);

// The Worker queues each expired tunnel for a consumer that deletes it. This relay has no queue,
// so the reaper's jobs run here, one at a time, with the consumer's checks.
export const layerReleaseInProcess = Layer.effect(
  ManagedEndpointReleaseQueue.ManagedEndpointReleaseQueueSender,
  Effect.gen(function* () {
    const provider = yield* ManagedEndpointProvider.ManagedEndpointProvider;
    const config = yield* RelayConfiguration.RelayConfiguration;
    return ManagedEndpointReleaseQueue.ManagedEndpointReleaseQueueSender.of({
      sendBatch: Effect.fn("CloudflareTunnels.releaseExpired")(function* (jobs) {
        for (const job of jobs) {
          const mode = job.legacy
            ? config.legacyManagedEndpointCleanupMode
            : config.managedEndpointCleanupMode;
          if (mode !== "enabled") continue;
          const result = yield* provider
            .releaseWithOutcome({
              userId: job.userId,
              environmentId: job.environmentId,
              expectedTunnelId: job.tunnelId,
              expectedInactiveBefore: job.inactiveBefore,
              expectedStatus: job.status,
              ...(job.legacy ? { markReleased: true } : {}),
            })
            .pipe(Effect.result);
          if (result._tag === "Success") {
            if (result.success === "deleted") {
              yield* Effect.logInfo("Deleted an inactive managed tunnel", {
                tunnelId: job.tunnelId,
                status: job.status,
              });
            }
            continue;
          }
          yield* Effect.logWarning("Failed to delete an inactive managed tunnel", {
            tunnelId: job.tunnelId,
            cause: result.failure,
          });
          // A 429 pauses every Cloudflare call; the next sweep finds the rest again.
          if (ManagedEndpointProvider.isCloudflareRateLimited(result.failure)) return;
        }
      }),
    });
  }),
);

const REAP_INTERVAL = "5 minutes";

/**
 * The upstream provider and reaper over a token-authenticated client instead of Worker
 * bindings, with the reaper on a timer for as long as the layer lives.
 */
export const layer = (settings: CloudflareTunnelSettings) =>
  Layer.effectDiscard(
    reapManagedEndpoints.pipe(Effect.repeat(Schedule.spaced(REAP_INTERVAL)), Effect.forkScoped),
  ).pipe(
    Layer.provideMerge(ManagedEndpointReaper.layer),
    Layer.provideMerge(layerReleaseInProcess),
    Layer.provideMerge(ManagedEndpointProvider.layer),
    Layer.provideMerge(layerClients(settings)),
  );
