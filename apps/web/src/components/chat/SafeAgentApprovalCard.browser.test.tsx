import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";
import { SafeAgentApprovalCard, type SafeAgentThreadAnswerView } from "./SafeAgentApprovalCard";
import type { SafeAgentApproval } from "@t3tools/contracts/safeAgentSecrets";

const approval = (overrides: Partial<SafeAgentApproval> = {}): SafeAgentApproval => ({
  approvalId: "apr_1",
  requestedAt: "2026-12-12T10:00:00.000Z",
  agent: "Claude",
  threadId: "thread-a",
  threadTitle: null,
  project: "Shop",
  projectId: "prj_shop",
  env: "staging",
  envTone: "stg",
  keys: ["STRIPE_KEY", "DATABASE_URL"],
  argv: ["npm", "run", "migrate", "--name", "add users"],
  cwd: "/work/shop",
  choices: ["once", "thread", "deny"],
  state: "pending",
  via: null,
  ...overrides,
});

const live: SafeAgentThreadAnswerView = {
  kind: "live",
  grantId: "grt_1",
  expiresAt: "2026-12-12T18:01:00.000Z",
  until: "18:01",
};

function renderCard(props: {
  readonly approval: SafeAgentApproval;
  readonly threadAnswer?: SafeAgentThreadAnswerView | null;
  readonly busy?: boolean;
  readonly error?: string | null;
}) {
  const handlers = { onDecide: vi.fn(), onRevoke: vi.fn(), onDismiss: vi.fn() };
  return {
    handlers,
    screen: render(
      <SafeAgentApprovalCard
        approval={props.approval}
        threadAnswer={props.threadAnswer ?? null}
        busy={props.busy ?? false}
        error={props.error ?? null}
        {...handlers}
      />,
    ),
  };
}

describe("SafeAgentApprovalCard", () => {
  it("asks with the command, the environment and masked key names", async () => {
    const { screen: rendering, handlers } = renderCard({ approval: approval() });
    await using screen = await rendering;
    await expect
      .element(screen.getByRole("heading", { name: "Allow Claude to use 2 secrets?" }))
      .toBeVisible();
    await expect.element(screen.getByText(/npm run migrate --name 'add users'$/)).toBeVisible();
    await expect.element(screen.getByText("staging", { exact: true })).toBeVisible();
    const secrets = screen.getByRole("list", { name: "Secrets" });
    await expect.element(secrets.getByText("STRIPE_KEY", { exact: true })).toBeVisible();
    await expect.element(secrets.getByText("DATABASE_URL", { exact: true })).toBeVisible();
    expect(secrets.getByText("value hidden").elements()).toHaveLength(2);
    await expect.element(screen.getByText(/after 8 hours/)).toBeVisible();

    await screen.getByRole("button", { name: "Allow for this thread" }).click();
    expect(handlers.onDecide).toHaveBeenLastCalledWith("thread");
    await screen.getByRole("button", { name: "Allow once" }).click();
    expect(handlers.onDecide).toHaveBeenLastCalledWith("once");
    await screen.getByRole("button", { name: "Deny" }).click();
    expect(handlers.onDecide).toHaveBeenLastCalledWith("deny");
  });

  it("offers only once or deny for production", async () => {
    const { screen: rendering } = renderCard({
      approval: approval({ env: "prod", envTone: "prd", keys: ["DB"], choices: ["once", "deny"] }),
    });
    await using screen = await rendering;
    await expect
      .element(screen.getByRole("heading", { name: "Allow Claude to use 1 secret?" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Allow for this thread" }))
      .not.toBeInTheDocument();
    await expect.element(screen.getByText(/can only be allowed once/)).toBeVisible();
  });

  it("disables the answers while one is on its way and shows a failure", async () => {
    const { screen: rendering } = renderCard({
      approval: approval(),
      busy: true,
      error: "The agent broker isn't running.",
    });
    await using screen = await rendering;
    await expect.element(screen.getByRole("button", { name: "Allow once" })).toBeDisabled();
    await expect.element(screen.getByRole("button", { name: "Deny" })).toBeDisabled();
    await expect
      .element(screen.getByRole("alert"))
      .toHaveTextContent("The agent broker isn't running.");
  });

  it("shows a thread answer with its end time and Revoke while its grant lasts", async () => {
    const { screen: rendering, handlers } = renderCard({
      approval: approval({ state: "allowed_thread", via: "ide" }),
      threadAnswer: live,
    });
    await using screen = await rendering;
    await expect
      .element(screen.getByText("Allowed for this thread until 18:01", { exact: true }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Revoke" }).click();
    expect(handlers.onRevoke).toHaveBeenCalledWith("grt_1");
    await screen.getByRole("button", { name: "Hide this result" }).click();
    expect(handlers.onDismiss).toHaveBeenCalled();
  });

  it("says a thread answer has ended once a version 1 broker's grant is gone", async () => {
    const { screen: rendering } = renderCard({
      approval: approval({ state: "allowed_thread" }),
      threadAnswer: { kind: "ended", reason: null },
    });
    await using screen = await rendering;
    await expect.element(screen.getByText("Allowed for this thread, now ended")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
  });

  it.each([
    ["expired", "Allowed for this thread, now expired"],
    ["revoked", "Allowed for this thread, now revoked"],
    ["thread_ended", "Allowed for this thread, ended with the thread"],
    ["broker_stopped", "Allowed for this thread, ended when the agent broker stopped"],
  ] as const)("says why a version 2 broker ended the grant (%s)", async (reason, label) => {
    const { screen: rendering } = renderCard({
      approval: approval({ state: "allowed_thread", grantId: "grt_1", grantEnded: reason }),
      threadAnswer: { kind: "ended", reason },
    });
    await using screen = await rendering;
    await expect.element(screen.getByText(label, { exact: true })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
  });

  it.each([
    ["allowed_once", "Allowed once"],
    ["denied", "Denied"],
    ["expired", "Expired: nobody answered in 10 minutes"],
  ] as const)("shows the %s result without the question", async (state, label) => {
    const { screen: rendering } = renderCard({ approval: approval({ state }) });
    await using screen = await rendering;
    await expect.element(screen.getByText(label, { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Allow once" }))
      .not.toBeInTheDocument();
  });

  it("fits a narrow thread", async () => {
    const container = document.createElement("div");
    container.style.width = "280px";
    document.body.append(container);
    await using screen = await render(
      <SafeAgentApprovalCard
        approval={approval({ argv: ["node", "-e", "x".repeat(200)] })}
        threadAnswer={null}
        busy={false}
        error={null}
        onDecide={() => {}}
        onRevoke={() => {}}
        onDismiss={() => {}}
      />,
      { container },
    );
    const card = screen.container.querySelector("section");
    expect(card).not.toBeNull();
    expect(card!.scrollWidth).toBeLessThanOrEqual(280);
  });
});
