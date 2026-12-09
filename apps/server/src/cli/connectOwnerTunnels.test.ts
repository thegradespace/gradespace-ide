import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as ServerConfig from "../config.ts";
import {
  OWNER_RELAY_ALERTS_ONLY,
  requireConnectDeviceApproval,
  requireManagedTunnels,
} from "./connectOwnerTunnels.ts";

type Relay = { readonly status: number; readonly body: unknown } | "unreachable";

it.effect.each([
  {
    name: "allows a Clerk relay without asking",
    mode: "clerk",
    relay: "unreachable",
    asked: false,
    fails: null,
  },
  {
    name: "allows an owner relay that offers tunnels",
    mode: "owner",
    relay: { status: 200, body: { managedEndpoints: true } },
    asked: true,
    fails: null,
  },
  {
    name: "refuses an owner relay that offers alerts only",
    mode: "owner",
    relay: { status: 200, body: { managedEndpoints: false } },
    asked: true,
    fails: OWNER_RELAY_ALERTS_ONLY,
  },
  {
    name: "refuses an older owner relay without the capabilities route",
    mode: "owner",
    relay: { status: 404, body: {} },
    asked: true,
    fails: OWNER_RELAY_ALERTS_ONLY,
  },
  {
    name: "refuses with the reason while the owner relay cannot be reached",
    mode: "owner",
    relay: "unreachable",
    asked: true,
    fails: "Could not ask the relay at https://relay.test",
  },
  {
    name: "refuses a build without a relay",
    mode: null,
    relay: "unreachable",
    asked: false,
    fails: OWNER_RELAY_ALERTS_ONLY,
  },
] as const satisfies ReadonlyArray<{
  name: string;
  mode: "clerk" | "owner" | null;
  relay: Relay;
  asked: boolean;
  fails: string | null;
}>)("a full link $name", ({ mode, relay, asked, fails }) => {
  const sent: Array<string> = [];
  return Effect.gen(function* () {
    const result = yield* Effect.exit(requireManagedTunnels(mode));
    assert.deepEqual(sent, asked ? ["GET https://relay.test/v1/gradespace/capabilities"] : []);
    if (fails === null) return assert.isTrue(Exit.isSuccess(result));
    assert.include(Cause.pretty(Exit.isFailure(result) ? result.cause : Cause.empty), fails);
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        ConfigProvider.layer(
          ConfigProvider.fromEnv({ env: { T3CODE_RELAY_URL: "https://relay.test" } }),
        ),
        Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request) => {
            sent.push(`${request.method} ${request.url}`);
            return relay === "unreachable"
              ? Effect.fail(
                  new HttpClientError.HttpClientError({
                    reason: new HttpClientError.TransportError({ request }),
                  }),
                )
              : Effect.succeed(
                  HttpClientResponse.fromWeb(
                    request,
                    Response.json(relay.body, { status: relay.status }),
                  ),
                );
          }),
        ),
      ),
    ),
  );
});

it.effect("an owner full link turns device approval on and keeps the other settings", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const { settingsPath } = yield* ServerConfig.ServerConfig;
    yield* fs.writeFileString(
      settingsPath,
      JSON.stringify({ environmentName: "MacBook", requireConnectDeviceApproval: false }),
    );

    assert.isTrue(yield* requireConnectDeviceApproval());
    assert.deepEqual(JSON.parse(yield* fs.readFileString(settingsPath)), {
      environmentName: "MacBook",
      requireConnectDeviceApproval: true,
    });
    assert.isFalse(yield* requireConnectDeviceApproval());
  }).pipe(
    Effect.provide(
      ServerConfig.layerTest(process.cwd(), { prefix: "gs-owner-approval-" }).pipe(
        Layer.provideMerge(NodeServices.layer),
      ),
    ),
  ),
);
