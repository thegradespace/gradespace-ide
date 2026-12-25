import { describe, expect, it } from "vite-plus/test";

import {
  safeAgentCommandLine,
  safeAgentEnvBadgeVariant,
  safeAgentThreadAnswer,
  safeAgentThreadApprovals,
} from "./SafeAgentApprovalCard.logic";
import type {
  SafeAgentApproval,
  SafeAgentGrant,
  SafeAgentSecretsState,
} from "@t3tools/contracts/safeAgentSecrets";

const approval = (overrides: Partial<SafeAgentApproval>): SafeAgentApproval => ({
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
  argv: ["npm", "run", "migrate"],
  cwd: "/work/shop",
  choices: ["once", "thread", "deny"],
  state: "pending",
  via: null,
  ...overrides,
});

const grant: SafeAgentGrant = {
  grantId: "grt_1",
  threadId: "thread-a",
  agent: "Claude",
  projectId: "prj_shop",
  env: "Staging",
  keys: ["STRIPE_KEY", "DATABASE_URL", "OTHER"],
  grantedAt: "2026-12-12T10:01:00.000Z",
  expiresAt: "2026-12-12T18:01:00.000Z",
};

const state = (approvals: ReadonlyArray<SafeAgentApproval>): SafeAgentSecretsState => ({
  status: "running",
  cliVersion: "0.4.0",
  message: null,
  unlockFd: true,
  unlockFailure: null,
  protocolVersion: 2,
  secretKeySaved: true,
  approvals,
  grants: [],
});

describe("safeAgentThreadApprovals", () => {
  it("shows this thread's last three answers, then its waiting requests", () => {
    const answered = ["a", "b", "c", "d"].map((id) =>
      approval({ approvalId: id, state: "denied" }),
    );
    const result = safeAgentThreadApprovals(
      state([
        approval({ approvalId: "pending" }),
        ...answered,
        approval({ approvalId: "other", threadId: "thread-b" }),
      ]),
      "thread-a",
      new Set(["c"]),
    );
    expect(result.map((item) => item.approvalId)).toEqual(["a", "b", "d", "pending"]);
  });

  it("is empty before the state arrives", () => {
    expect(safeAgentThreadApprovals(null, "thread-a", new Set())).toEqual([]);
  });
});

const NOW = Date.parse("2026-12-12T12:00:00.000Z");

describe("safeAgentThreadAnswer with a version 1 broker", () => {
  it("finds the grant a thread answer made by what it covers", () => {
    expect(safeAgentThreadAnswer(approval({ state: "allowed_thread" }), [grant], NOW)).toEqual({
      kind: "live",
      grantId: "grt_1",
      expiresAt: "2026-12-12T18:01:00.000Z",
    });
  });

  it("ignores other threads, missing keys and answers that weren't for the thread", () => {
    expect(safeAgentThreadAnswer(approval({ state: "allowed_once" }), [grant], NOW)).toBeNull();
    expect(
      safeAgentThreadAnswer(
        approval({ state: "allowed_thread", threadId: "thread-b" }),
        [grant],
        NOW,
      ),
    ).toEqual({ kind: "ended", reason: null });
    expect(
      safeAgentThreadAnswer(approval({ state: "allowed_thread", keys: ["NEW_KEY"] }), [grant], NOW),
    ).toEqual({ kind: "ended", reason: null });
  });
});

describe("safeAgentThreadAnswer with a version 2 broker", () => {
  const named = (overrides: Partial<SafeAgentApproval> = {}) =>
    approval({
      state: "allowed_thread",
      grantId: "grt_2",
      grantExpiresAt: "2026-12-12T19:16:00.000Z",
      ...overrides,
    });

  it("follows the grant the broker named, not one that happens to cover the same keys", () => {
    const own = { ...grant, grantId: "grt_2", expiresAt: "2026-12-12T19:16:00.000Z" };
    expect(safeAgentThreadAnswer(named(), [grant, own], NOW)).toEqual({
      kind: "live",
      grantId: "grt_2",
      expiresAt: "2026-12-12T19:16:00.000Z",
    });
  });

  it("uses the answer's end time until the grant list catches up", () => {
    expect(safeAgentThreadAnswer(named(), [], NOW)).toEqual({
      kind: "live",
      grantId: "grt_2",
      expiresAt: "2026-12-12T19:16:00.000Z",
    });
  });

  it("says why the grant ended once the broker says so", () => {
    expect(safeAgentThreadAnswer(named({ grantEnded: "revoked" }), [], NOW)).toEqual({
      kind: "ended",
      reason: "revoked",
    });
  });

  it("treats a grant past its end time as expired", () => {
    expect(safeAgentThreadAnswer(named(), [], Date.parse("2026-12-12T19:16:00.000Z"))).toEqual({
      kind: "ended",
      reason: "expired",
    });
  });
});

describe("safeAgentCommandLine", () => {
  it("quotes only the arguments a shell would split", () => {
    expect(safeAgentCommandLine(["psql", "-c", "select 1", "it's", "", "a=b"])).toBe(
      `psql -c 'select 1' 'it'\\''s' '' a=b`,
    );
  });
});

describe("safeAgentEnvBadgeVariant", () => {
  it("colours production red, staging amber and development green", () => {
    expect(safeAgentEnvBadgeVariant("prd")).toBe("error");
    expect(safeAgentEnvBadgeVariant("stg")).toBe("warning");
    expect(safeAgentEnvBadgeVariant("dev")).toBe("success");
    expect(safeAgentEnvBadgeVariant("oth")).toBe("outline");
  });
});
