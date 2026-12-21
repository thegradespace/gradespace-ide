import { normalizeSecureRelayUrl } from "@t3tools/shared/relayUrl";

declare const __T3CODE_BUILD_RELAY_URL__: string | undefined;
declare const __T3CODE_BUILD_CLERK_PUBLISHABLE_KEY__: string | undefined;
declare const __T3CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__: string | undefined;

export function readBuildTimeValue(value: string | undefined): string {
  return typeof value === "undefined" ? "" : value.trim();
}

export const buildTimeRelayUrl =
  typeof __T3CODE_BUILD_RELAY_URL__ === "undefined"
    ? ""
    : (normalizeSecureRelayUrl(__T3CODE_BUILD_RELAY_URL__) ?? "");

export const buildTimeClerkPublishableKey = readBuildTimeValue(
  typeof __T3CODE_BUILD_CLERK_PUBLISHABLE_KEY__ === "undefined"
    ? undefined
    : __T3CODE_BUILD_CLERK_PUBLISHABLE_KEY__,
);

export const buildTimeClerkCliOAuthClientId = readBuildTimeValue(
  typeof __T3CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__ === "undefined"
    ? undefined
    : __T3CODE_BUILD_CLERK_CLI_OAUTH_CLIENT_ID__,
);

export type CloudAuthMode = "clerk" | "owner";

/**
 * Owner mode is a self-hosted relay with no Clerk: one owner token stands in for the Clerk JWT.
 * A Clerk key without its CLI client ID is an incomplete Clerk build, so Connect stays off.
 */
export function resolveCloudAuthMode(input: {
  readonly relayUrl: string;
  readonly clerkPublishableKey: string;
  readonly clerkCliOAuthClientId: string;
}): CloudAuthMode | null {
  if (!input.relayUrl) return null;
  if (!input.clerkPublishableKey) return "owner";
  return input.clerkCliOAuthClientId ? "clerk" : null;
}

export const cloudAuthMode = resolveCloudAuthMode({
  relayUrl: normalizeSecureRelayUrl(process.env.T3CODE_RELAY_URL ?? "") ?? buildTimeRelayUrl,
  clerkPublishableKey:
    process.env.T3CODE_CLERK_PUBLISHABLE_KEY?.trim() || buildTimeClerkPublishableKey,
  clerkCliOAuthClientId:
    process.env.T3CODE_CLERK_CLI_OAUTH_CLIENT_ID?.trim() || buildTimeClerkCliOAuthClientId,
});

export const hasCloudPublicConfig = cloudAuthMode !== null;
