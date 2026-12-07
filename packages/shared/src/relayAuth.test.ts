import { describe, expect, it } from "vite-plus/test";

import {
  clerkFrontendApiHostnameFromPublishableKey,
  clerkFrontendApiUrlFromPublishableKey,
  parseOwnerToken,
} from "./relayAuth.ts";

const clerkPublishableKey = (hostname: string): string => `pk_test_${btoa(`${hostname}$`)}`;

describe("Clerk relay auth", () => {
  it("derives a custom Frontend API hostname from a Clerk publishable key", () => {
    expect(clerkFrontendApiHostnameFromPublishableKey(clerkPublishableKey("clerk.t3.codes"))).toBe(
      "clerk.t3.codes",
    );
    expect(clerkFrontendApiUrlFromPublishableKey(clerkPublishableKey("clerk.t3.codes"))).toBe(
      "https://clerk.t3.codes",
    );
  });
});

it.each([
  { input: "  owner-token_1.~  \n", token: "owner-token_1.~" },
  { input: "", token: null },
  { input: "   ", token: null },
  { input: "two words", token: null },
  { input: "line\r\nx-injected: 1", token: null },
])("parseOwnerToken keeps only a token that is safe in a header: $input", ({ input, token }) => {
  expect(parseOwnerToken(input)).toBe(token);
});
