import type { SafeAgentApproval, SafeAgentGrant, SafeAgentSecretsState } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  safeAgentCommandLine,
  safeAgentEnvBadgeVariant,
  safeAgentGrantForApproval,
  safeAgentThreadApprovals,
} from "./SafeAgentApprovalCard.logic";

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

describe("safeAgentGrantForApproval", () => {
  it("finds the grant a thread answer made", () => {
    expect(safeAgentGrantForApproval(approval({ state: "allowed_thread" }), [grant])).toBe(grant);
  });

  it("ignores other threads, missing keys and answers that weren't for the thread", () => {
    expect(safeAgentGrantForApproval(approval({ state: "allowed_once" }), [grant])).toBeNull();
    expect(
      safeAgentGrantForApproval(approval({ state: "allowed_thread", threadId: "thread-b" }), [
        grant,
      ]),
    ).toBeNull();
    expect(
      safeAgentGrantForApproval(approval({ state: "allowed_thread", keys: ["NEW_KEY"] }), [grant]),
    ).toBeNull();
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
