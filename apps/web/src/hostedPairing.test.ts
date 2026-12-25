import { describe, expect, it, vi } from "vite-plus/test";

import {
  hasHostedPairingRequest,
  readHostedPairingRequest,
  buildHostedChannelSelectionUrl,
  configuredHostedAppUrl,
  isHostedStaticApp,
} from "./hostedPairing";

describe("hostedPairing", () => {
  it("reads hosted pairing host and query token parameters", () => {
    const url = new URL("https://hosted.example.test/pair?host=100.64.1.2:3773&token=ABCD1234");

    expect(readHostedPairingRequest(url)).toEqual({
      host: "100.64.1.2:3773",
      token: "ABCD1234",
      label: "",
    });
    expect(hasHostedPairingRequest(url)).toBe(true);
  });

  it("has no hosted app unless one is configured", () => {
    vi.stubEnv("VITE_HOSTED_APP_URL", "");

    expect(configuredHostedAppUrl()).toBeNull();
    expect(buildHostedChannelSelectionUrl({ channel: "latest" })).toBeNull();
    expect(isHostedStaticApp(new URL("https://hosted.example.test/"))).toBe(false);
  });
});
