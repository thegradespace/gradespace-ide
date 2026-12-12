import type { SafeAgentGrant } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";
import { SafeAgentGrantItem, SafeAgentSecretKeyNotice } from "./SafeAgentSecretsSettings";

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
