import { describe, expect, it } from "vite-plus/test";

import { isLegalDocumentUrl, LEGAL_URL } from "./legal-document-url";

describe("isLegalDocumentUrl", () => {
  it("opens the Gradespace IDE legal page", () => {
    expect(LEGAL_URL).toBe("https://thegradespace.com/ide/legal");
  });

  it.each([
    "https://thegradespace.com/ide/legal",
    "https://thegradespace.com/ide/terms",
    "https://thegradespace.com/ide/privacy",
    "https://thegradespace.com/ide/privacy/",
    "https://thegradespace.com/privacy",
    "https://thegradespace.com/terms",
    "https://thegradespace.com/cookies",
  ])("allows a Gradespace legal page: %s", (url) => {
    expect(isLegalDocumentUrl(url)).toBe(true);
  });

  it.each([
    "https://example.com/legal",
    "https://thegradespace.com/legal",
    "https://thegradespace.com/terms-of-service",
  ])("rejects a URL outside the legal-document allowlist: %s", (url) => {
    expect(isLegalDocumentUrl(url)).toBe(false);
  });
});
