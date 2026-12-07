import { assert, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import {
  hostedAppUrlConfig,
  makeCloudCliOAuthConfig,
  resolveCloudAuthMode,
} from "./publicConfig.ts";

const provideEnv = (env: Readonly<Record<string, string>>) =>
  Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env })));

it.each([
  { label: "no relay", relayUrl: "", key: "pk_test", clientId: "oauth_client", mode: null },
  { label: "a relay alone", relayUrl: "https://relay.example.test", mode: "owner" },
  {
    label: "a relay with Clerk",
    relayUrl: "https://relay.example.test",
    key: "pk_test",
    clientId: "oauth_client",
    mode: "clerk",
  },
  {
    label: "a relay with a Clerk key but no CLI client",
    relayUrl: "https://relay.example.test",
    key: "pk_test",
    mode: null,
  },
] as const)("picks the Connect auth mode: $label", (input) => {
  assert.equal(
    resolveCloudAuthMode({
      relayUrl: input.relayUrl,
      clerkPublishableKey: "key" in input ? input.key : "",
      clerkCliOAuthClientId: "clientId" in input ? input.clientId : "",
    }),
    input.mode,
  );
});

it.effect("has no default hosted app URL", () =>
  hostedAppUrlConfig.pipe(
    provideEnv({}),
    Effect.result,
    Effect.map((result) => {
      assert.isTrue(Result.isFailure(result));
    }),
  ),
);

it.effect("derives direct Clerk OAuth endpoints from statically injected public config", () =>
  Effect.gen(function* () {
    const config = yield* makeCloudCliOAuthConfig({
      clerkPublishableKeyFallback: "pk_test_Y2xlcmsuZXhhbXBsZS50ZXN0JA==",
      clerkCliOAuthClientIdFallback: "oauth_client_embedded",
    }).pipe(provideEnv({}));

    assert.deepEqual(config, {
      tokenEndpoint: "https://clerk.example.test/oauth/token",
      deviceAuthorizationEndpoint: "https://clerk.example.test/oauth/device_authorization",
      clientId: "oauth_client_embedded",
      loopbackPort: 34338,
      redirectUri: "http://127.0.0.1:34338/callback",
      scopes: ["openid", "profile", "email", "offline_access"],
    });
  }),
);
