import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { decodeUnlockFailedLine, supportsUnlockFd, unlockFdPayload } from "./SafeBrokerProtocol.ts";

describe("supportsUnlockFd", () => {
  it("is true from gsafe 0.3.0", () => {
    expect(supportsUnlockFd("0.3.0")).toBe(true);
    expect(supportsUnlockFd("0.10.1")).toBe(true);
    expect(supportsUnlockFd("1.0.0")).toBe(true);
    expect(supportsUnlockFd("0.2.0")).toBe(false);
    expect(supportsUnlockFd("0.2.9")).toBe(false);
    expect(supportsUnlockFd("not a version")).toBe(false);
  });
});

describe("unlockFdPayload", () => {
  it("puts the password on the first line and the Secret Key on a second only if given", () => {
    expect(unlockFdPayload("pw", null)?.toString()).toBe("pw\n");
    expect(unlockFdPayload("pw", "")?.toString()).toBe("pw\n");
    expect(unlockFdPayload("pw", "A3-KEY")?.toString()).toBe("pw\nA3-KEY\n");
  });

  it("refuses what the broker would misread or refuse", () => {
    expect(unlockFdPayload("", null)).toBeNull();
    expect(unlockFdPayload("two\nlines", null)).toBeNull();
    expect(unlockFdPayload("pw", "A3\r")).toBeNull();
    expect(unlockFdPayload("x".repeat(4096), null)).toBeNull();
  });
});

describe("decodeUnlockFailedLine", () => {
  it("reads the broker's unlock_failed line, and nothing else", () => {
    expect(
      decodeUnlockFailedLine(
        '{"type":"unlock_failed","v":1,"code":"secret_key_missing","message":"No key","secretKeySaved":false}',
      ),
    ).toEqual(
      Option.some({
        type: "unlock_failed",
        code: "secret_key_missing",
        message: "No key",
        secretKeySaved: false,
      }),
    );
    expect(Option.isNone(decodeUnlockFailedLine('{"type":"approver","v":1}'))).toBe(true);
    expect(
      Option.isNone(decodeUnlockFailedLine('{"type":"unlock_failed","code":"something_new"}')),
    ).toBe(true);
  });
});
