import { RELAY_CAPABILITIES_PATH, relayOffersManagedEndpoints } from "@t3tools/shared/relayAuth";
import { withRelayClientTracing } from "@t3tools/shared/relayTracing";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as CliError from "effect/cli/CliError";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import { type CloudAuthMode, relayUrlConfig } from "../cloud/publicConfig.ts";
import * as ServerConfig from "../config.ts";
import { updateSettingsFile } from "./theme.ts";

export const OWNER_RELAY_ALERTS_ONLY =
  "This relay sends alerts only, with no remote access. Run `gs connect link --publish-only`.";

const CAPABILITIES_TIMEOUT = Duration.seconds(10);

/**
 * A full link needs a relay that gives this computer its own tunnel. A Clerk relay always does;
 * an owner-mode relay says so on its capabilities route, and one without the route does not.
 */
export const requireManagedTunnels = Effect.fn("cloud.cli.require_managed_tunnels")(function* (
  mode: CloudAuthMode | null,
) {
  if (mode === "clerk") return;
  if (mode === "owner") {
    const relayUrl = yield* relayUrlConfig;
    const httpClient = yield* HttpClient.HttpClient;
    const offered = yield* HttpClientRequest.get(`${relayUrl}${RELAY_CAPABILITIES_PATH}`).pipe(
      httpClient.execute,
      Effect.flatMap((response) =>
        response.status === 404
          ? Effect.succeed(false)
          : HttpClientResponse.filterStatusOk(response).pipe(
              Effect.flatMap((ok) => ok.json),
              Effect.map(relayOffersManagedEndpoints),
            ),
      ),
      Effect.timeout(CAPABILITIES_TIMEOUT),
      withRelayClientTracing,
      Effect.mapError(
        () =>
          new CliError.UserError({
            cause: "owner-relay",
            userMessage: `Could not ask the relay at ${relayUrl} whether it offers remote access. Check that it is running and reachable, then try again, or run \`gs connect link --publish-only\`.`,
          }),
      ),
    );
    if (offered) return;
  }
  return yield* new CliError.UserError({
    cause: "owner-relay",
    userMessage: OWNER_RELAY_ALERTS_ONLY,
  });
});

/**
 * With an owner token, whoever holds it reaches this computer through its tunnel, so a new
 * phone or browser must also be approved from a device already trusted here. True when this
 * turned it on.
 */
export const requireConnectDeviceApproval = Effect.fn("cloud.cli.require_device_approval")(
  function* () {
    const { settingsPath } = yield* ServerConfig.ServerConfig;
    let turnedOn = false;
    yield* updateSettingsFile(settingsPath, (settings) => {
      turnedOn = settings.requireConnectDeviceApproval !== true;
      return { ...settings, requireConnectDeviceApproval: true };
    });
    return turnedOn;
  },
);
