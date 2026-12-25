import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";
import {
  SafeAgentGrantItem,
  SafeAgentSecretKeyNotice,
  SafeAgentUnlockFailureText,
  SafeAgentUpdateHint,
} from "./SafeAgentSecretsSettings";
import type { SafeAgentGrant } from "@t3tools/contracts/safeAgentSecrets";

const grant: SafeAgentGrant = {
  grantId: "grt_1",
  threadId: "thread-a",
  agent: "Claude",
  projectId: "prj_shop",
  env: "staging",
  keys: ["STRIPE_KEY", "DATABASE_URL"],
  grantedAt: "2026-12-12T10:01:00.000Z",
  expiresAt: "2026-12-12T18:01:00.000Z",
};

describe("SafeAgentGrantItem", () => {
  it("says what the grant covers and until when, and revokes it", async () => {
    const onRevoke = vi.fn();
    await using screen = await render(
      <ul>
        <SafeAgentGrantItem grant={grant} until="18:01" onRevoke={onRevoke} />
      </ul>,
    );
    await expect
      .element(screen.getByRole("listitem"))
      .toHaveTextContent(
        "Claude may use STRIPE_KEY, DATABASE_URL from prj_shop staging in this thread until 18:01Revoke",
      );
    await screen.getByRole("button", { name: "Revoke" }).click();
    expect(onRevoke).toHaveBeenCalled();
  });
});

describe("SafeAgentSecretKeyNotice", () => {
  it("says this computer hasn't saved the Secret Key and how to save it", async () => {
    await using screen = await render(<SafeAgentSecretKeyNotice />);
    await expect
      .element(screen.getByRole("note"))
      .toHaveTextContent(
        "This computer hasn’t saved your Secret Key, so you need to type it each time you unlock. To save it, run gsafe login --remember-secret-key.",
      );
  });
});

describe("SafeAgentUnlockFailureText", () => {
  it.each([
    [
      "secret_key_missing",
      "This computer hasn’t saved your Secret Key. Enter it with your master password, or save it by running gsafe login --remember-secret-key, then try again.",
    ],
    [
      "wrong_credentials",
      "Gradespace Safe didn’t accept that master password or Secret Key. Check them and try again.",
    ],
    [
      "not_signed_in",
      "Nobody is signed in to Gradespace Safe on this computer. Run gsafe login in a terminal, then try again.",
    ],
    ["bad_input", "Gradespace Safe couldn’t read the password from the IDE. Try again."],
    ["failed", "Gradespace Safe couldn’t unlock: Couldn't reach gradespacesafe.com. Try again."],
  ] as const)("explains %s", async (code, text) => {
    await using screen = await render(
      <p data-testid="failure">
        <SafeAgentUnlockFailureText code={code} brokerMessage="Couldn't reach gradespacesafe.com" />
      </p>,
    );
    await expect.element(screen.getByTestId("failure")).toHaveTextContent(text);
  });
});

describe("SafeAgentUpdateHint", () => {
  it("asks for gsafe 0.3.0 or later in one line", async () => {
    await using screen = await render(<SafeAgentUpdateHint />);
    await expect
      .element(screen.getByText(/^Update gsafe to 0\.3\.0 or later/))
      .toHaveTextContent(
        "Update gsafe to 0.3.0 or later so the IDE can unlock it through a private pipe.",
      );
  });
});
