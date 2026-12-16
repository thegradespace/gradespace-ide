import { assert, describe, it } from "@effect/vitest";
import { afterEach, vi } from "vite-plus/test";

import { installPasskeyFallback } from "./PasskeyFallback.ts";

const install = () => {
  // Chromium without a system passkey sheet: only an abort ever settles a request.
  const native = vi.fn(
    (options?: { readonly signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        options?.signal?.addEventListener("abort", () => reject(options.signal?.reason));
      }),
  );
  class FakeCredentialsContainer {
    create(options?: CredentialCreationOptions) {
      return native(options);
    }
    get(options?: CredentialRequestOptions) {
      return native(options);
    }
  }
  vi.stubGlobal("CredentialsContainer", FakeCredentialsContainer);
  vi.stubGlobal("PublicKeyCredential", {});
  const onUnavailable = vi.fn();
  installPasskeyFallback(onUnavailable);
  const credentials = new FakeCredentialsContainer() as unknown as CredentialsContainer;
  return { native, onUnavailable, credentials };
};

const challenge = new Uint8Array([1]);
const id = new Uint8Array([2]);
const errorName = (request: Promise<unknown>) =>
  request.then(
    () => "resolved",
    (error: unknown) => (error as Error).name,
  );

describe("installPasskeyFallback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refuses at once what only a passkey can answer", async () => {
    const { native, onUnavailable, credentials } = install();
    const requests = [
      credentials.get({ publicKey: { challenge } }),
      credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: "public-key", id, transports: ["internal", "hybrid"] }],
        },
      }),
      credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Example" },
          user: { id, name: "a", displayName: "A" },
          pubKeyCredParams: [],
          authenticatorSelection: { authenticatorAttachment: "platform" },
        },
      }),
    ];

    assert.deepStrictEqual(await Promise.all(requests.map(errorName)), [
      "NotAllowedError",
      "NotAllowedError",
      "NotAllowedError",
    ]);
    assert.strictEqual(native.mock.calls.length, 0);
    assert.strictEqual(onUnavailable.mock.calls.length, 3);
  });

  it("leaves security keys to Chromium but ends the wait at the page's timeout", async () => {
    const { native, onUnavailable, credentials } = install();
    const usb: PublicKeyCredentialDescriptor = { type: "public-key", id, transports: ["usb"] };

    const timedOut = credentials.get({
      publicKey: { challenge, allowCredentials: [usb], timeout: 1 },
    });
    assert.strictEqual(await errorName(timedOut), "NotAllowedError");

    const controller = new AbortController();
    const aborted = credentials.get({
      publicKey: { challenge, allowCredentials: [usb] },
      signal: controller.signal,
    });
    controller.abort();
    assert.strictEqual(await errorName(aborted), "AbortError");

    assert.strictEqual(native.mock.calls.length, 2);
    assert.strictEqual(onUnavailable.mock.calls.length, 0);
  });
});
