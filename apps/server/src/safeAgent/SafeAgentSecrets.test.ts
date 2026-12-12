// @effect-diagnostics nodeBuiltinImport:off - A fake `gsafe` broker runs as a real process on a real socket.
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import type { SafeAgentSecretsState } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Stream from "effect/Stream";

import * as ServerSettings from "../serverSettings.ts";
import * as SafeAgentSecrets from "./SafeAgentSecrets.ts";

/**
 * A stand-in for Safe's `gsafe`: `agent serve --approver-fd 3` reads the password from stdin, writes the
 * handshake to fd 3 and speaks the approver protocol. Its control socket plays the agent, and it
 * saves the approver token (the real broker never does) so the test can look for leaks.
 */
const FAKE_GS = String.raw`
import { createServer } from "node:net";
import { chmodSync, closeSync, writeFileSync, writeSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

const args = process.argv.slice(2);
if (args[0] === "--version") { process.stdout.write("gsafe 1.4.0\n"); process.exit(0); }
if (args[0] === "help") { process.stdout.write("gsafe agent serve [--approver-fd N]\n"); process.exit(0); }
if (args.join(" ") !== "agent serve --approver-fd 3") process.exit(2);

const dir = process.env.FAKE_GS_DIR;
writeFileSync(join(dir, "broker-env.json"), JSON.stringify(process.env));
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  if (input.split("\n")[0] !== "right horse") {
    process.stderr.write("gsafe: That master password isn't right\n");
    process.exit(1);
  }
  serve();
});

function serve() {
  const approverToken = "gsp_" + randomBytes(32).toString("base64url");
  writeFileSync(join(dir, "approver-token"), approverToken);
  const approvers = new Set();
  const pending = new Map();
  const grants = new Map();
  const threadTokens = new Map();
  const ended = [];
  const send = (s, m) => s.write(JSON.stringify(m) + "\n");
  const lines = (s, onLine) => {
    let buf = "";
    s.on("data", (d) => {
      buf += d;
      for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (line.trim()) onLine(JSON.parse(line));
      }
    });
  };
  const close = (approvalId, decision, via) => {
    pending.delete(approvalId);
    for (const a of approvers) send(a, { type: "approval_closed", approvalId, decision, ...(via ? { via } : {}) });
  };
  const grantList = () => [...grants.values()];

  const approveSock = join(dir, "approve.sock");
  const approveServer = createServer((s) => {
    let authed = false;
    lines(s, (m) => {
      if (!authed) {
        if (m.type !== "hello" || m.v !== 1 || m.role !== "approver" || m.token !== approverToken) {
          send(s, { type: "error", code: "unauthorised" });
          return s.end();
        }
        authed = true;
        approvers.add(s);
        s.on("close", () => approvers.delete(s));
        send(s, { type: "ready", v: 1, role: "approver", grants: grantList() });
        for (const p of pending.values()) send(s, { type: "approval_request", ...p });
        return;
      }
      if (m.type === "decide") {
        const p = pending.get(m.approvalId);
        if (!p || !p.choices.includes(m.decision)) {
          return send(s, { type: "decided", approvalId: m.approvalId, ok: false, message: "No" });
        }
        send(s, { type: "decided", approvalId: m.approvalId, ok: true });
        if (m.decision === "thread") {
          const grantId = "grt_" + randomBytes(12).toString("base64url");
          grants.set(grantId, { grantId, threadId: p.threadId, agent: p.agent, projectId: p.projectId, env: p.env, keys: p.keys, grantedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), via: "ide" });
        }
        close(m.approvalId, m.decision, "ide");
      } else if (m.type === "issue_thread_token") {
        const token = "gst_" + randomBytes(32).toString("base64url");
        threadTokens.set(token, { threadId: m.threadId, agent: m.agent });
        send(s, { type: "thread_token", threadId: m.threadId, agent: m.agent, token });
      } else if (m.type === "list_grants") {
        send(s, { type: "grants", grants: grantList() });
      } else if (m.type === "revoke_grant") {
        send(s, { type: "grant_revoked", grantId: m.grantId, ok: grants.delete(m.grantId) });
      } else if (m.type === "thread_ended") {
        ended.push(m.threadId);
        let n = 0;
        for (const [id, g] of grants) if (g.threadId === m.threadId) (grants.delete(id), n++);
        for (const [t, b] of threadTokens) if (b.threadId === m.threadId) threadTokens.delete(t);
        for (const p of [...pending.values()]) if (p.threadId === m.threadId) close(p.approvalId, "thread_ended");
        send(s, { type: "thread_ended", threadId: m.threadId, grantsEnded: n });
      }
    });
  });

  const controlServer = createServer((s) => lines(s, (m) => {
    if (m.type === "request") {
      const prod = /^(prod|live$)/i.test(m.env);
      const p = { approvalId: m.approvalId, requestedAt: new Date().toISOString(), agent: m.agent, threadId: m.threadId, threadTitle: "Fix checkout webhook", project: "Tutor website", projectId: "vlt_1", env: m.env, envTone: prod ? "prd" : "stg", keys: m.keys, argv: ["npm", "run", "test:e2e"], cwd: "/tmp", choices: prod ? ["once", "deny"] : ["once", "thread", "deny"] };
      pending.set(p.approvalId, p);
      for (const a of approvers) send(a, { type: "approval_request", ...p });
      send(s, { type: "ok" });
    } else if (m.type === "binding") {
      send(s, { type: "binding", ...(threadTokens.get(m.token) ?? {}) });
    } else if (m.type === "ended") {
      send(s, { type: "ended", threads: ended });
    }
  }));

  approveServer.listen(approveSock, () => {
    chmodSync(approveSock, 0o600);
    controlServer.listen(join(dir, "control.sock"), () => {
      writeSync(3, JSON.stringify({ type: "approver", v: 1, socket: approveSock, token: approverToken }) + "\n");
      closeSync(3);
    });
  });
  process.on("SIGTERM", () => process.exit(0));
}
`;

function makeFakeGs() {
  // Unix socket paths are short on macOS, so keep the folder name short too.
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "gs-"));
  NodeFS.writeFileSync(NodePath.join(dir, "fake-gs.mjs"), FAKE_GS);
  NodeFS.writeFileSync(
    NodePath.join(dir, "gsafe"),
    `#!/bin/sh\nexec "${process.execPath}" "${NodePath.join(dir, "fake-gs.mjs")}" "$@"\n`,
    { mode: 0o755 },
  );
  return dir;
}

const control = (dir: string, message: Record<string, unknown>) =>
  Effect.callback<Record<string, unknown>>((resume) => {
    const socket = NodeNet.createConnection(NodePath.join(dir, "control.sock"));
    let buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const end = buffer.indexOf("\n");
      if (end < 0) return;
      socket.end();
      resume(Effect.succeed(JSON.parse(buffer.slice(0, end)) as Record<string, unknown>));
    });
    socket.on("connect", () => socket.write(`${JSON.stringify(message)}\n`));
    return Effect.sync(() => socket.destroy());
  });

const waitForState = (
  safe: SafeAgentSecrets.SafeAgentSecrets["Service"],
  predicate: (state: SafeAgentSecretsState) => boolean,
) => safe.changes.pipe(Stream.filter(predicate), Stream.runHead, Effect.map(Option.getOrThrow));

const withFakeBroker = <A, E>(
  body: (input: {
    readonly safe: SafeAgentSecrets.SafeAgentSecrets["Service"];
    readonly dir: string;
    readonly logs: ReadonlyArray<string>;
  }) => Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const dir = makeFakeGs();
    const logs: Array<string> = [];
    const context = yield* Layer.build(
      SafeAgentSecrets.layer.pipe(
        Layer.provide(
          Layer.mergeAll(ServerSettings.layerTest({ safeAgentSecrets: true }), NodeServices.layer),
        ),
      ),
    ).pipe(
      Effect.provideService(HostProcess.Environment, {
        PATH: `${dir}:/usr/bin:/bin`,
        FAKE_GS_DIR: dir,
        // An IDE started from an agent's shell must not hand its own thread token on.
        GSAFE_AGENT_TOKEN: "gst_from_the_parent_shell",
        GS_AGENT_TOKEN: "gst_old_name_from_the_parent_shell",
      }),
    );
    const safe = Context.get(context, SafeAgentSecrets.SafeAgentSecrets);
    return yield* body({ safe, dir, logs }).pipe(
      Effect.provide(
        Logger.layer([Logger.make((entry) => void logs.push(Logger.formatLogFmt.log(entry)))], {
          mergeWithExisting: false,
        }),
      ),
      Effect.ensuring(Effect.sync(() => NodeFS.rmSync(dir, { recursive: true, force: true }))),
    );
  }).pipe(Effect.scoped);

describe.skipIf(HostProcess.Platform.defaultValue() === "win32")("SafeAgentSecrets", () => {
  it.live("unlocks the broker through the approver pipe and binds thread tokens to threads", () =>
    withFakeBroker(({ safe, dir, logs }) =>
      Effect.gen(function* () {
        const found = yield* waitForState(
          safe,
          (state) => state.status !== "checking" && state.status !== "off",
        );
        expect(found).toMatchObject({ status: "locked", cliVersion: "1.4.0" });

        const wrong = yield* safe
          .unlock({ masterPassword: Redacted.make("wrong") })
          .pipe(Effect.flip);
        expect(wrong.reason).toBe("unlock_failed");
        expect((yield* safe.state).message).toBe("gsafe: That master password isn't right");

        yield* safe.unlock({ masterPassword: Redacted.make("right horse") });
        expect((yield* safe.state).status).toBe("running");

        const environment = yield* safe.threadEnvironment({
          threadId: "thread-1",
          agent: "Claude",
        });
        expect(environment).toMatchObject({
          GSAFE_AGENT_THREAD: "thread-1",
          GSAFE_AGENT_NAME: "Claude",
        });
        expect(environment.GSAFE_AGENT_TOKEN).toMatch(/^gst_/);
        expect(
          yield* control(dir, { type: "binding", token: environment.GSAFE_AGENT_TOKEN }),
        ).toEqual({ type: "binding", threadId: "thread-1", agent: "Claude" });
        // One token per thread and agent while the broker runs.
        expect(yield* safe.threadEnvironment({ threadId: "thread-1", agent: "Claude" })).toEqual(
          environment,
        );

        const approverToken = NodeFS.readFileSync(NodePath.join(dir, "approver-token"), "utf8");
        const brokerEnvironment = NodeFS.readFileSync(
          NodePath.join(dir, "broker-env.json"),
          "utf8",
        );
        expect(approverToken).toMatch(/^gsp_/);
        expect(JSON.stringify(environment)).not.toContain(approverToken);
        expect(JSON.stringify(yield* safe.state)).not.toContain(approverToken);
        expect(logs.join("\n")).not.toContain(approverToken);
        expect(brokerEnvironment).not.toContain(approverToken);
        expect(JSON.parse(brokerEnvironment)).not.toHaveProperty("GSAFE_AGENT_TOKEN");
        expect(JSON.parse(brokerEnvironment)).not.toHaveProperty("GS_AGENT_TOKEN");
      }),
    ),
  );

  it.live(
    "answers approval requests, offers no thread grant for production and revokes grants",
    () =>
      withFakeBroker(({ safe, dir }) =>
        Effect.gen(function* () {
          yield* waitForState(safe, (state) => state.status === "locked");
          yield* safe.unlock({ masterPassword: Redacted.make("right horse") });

          yield* control(dir, {
            type: "request",
            approvalId: "apr_staging",
            threadId: "thread-1",
            agent: "Claude",
            env: "staging",
            keys: ["DATABASE_URL", "STRIPE_SECRET_KEY"],
          });
          const waiting = yield* waitForState(safe, (state) => state.approvals.length === 1);
          expect(waiting.approvals[0]).toMatchObject({
            approvalId: "apr_staging",
            state: "pending",
            envTone: "stg",
            choices: ["once", "thread", "deny"],
          });

          yield* safe.decide({ approvalId: "apr_staging", decision: "thread" });
          const allowed = yield* waitForState(
            safe,
            (state) => state.approvals[0]?.state === "allowed_thread" && state.grants.length === 1,
          );
          expect(allowed.approvals[0]?.via).toBe("ide");
          expect(allowed.grants[0]).toMatchObject({ threadId: "thread-1", env: "staging" });

          yield* safe.revokeGrant({ grantId: allowed.grants[0]!.grantId });
          expect((yield* safe.state).grants).toEqual([]);

          yield* control(dir, {
            type: "request",
            approvalId: "apr_prod",
            threadId: "thread-1",
            agent: "Claude",
            env: "production",
            keys: ["DATABASE_URL"],
          });
          const prod = yield* waitForState(safe, (state) =>
            state.approvals.some((approval) => approval.approvalId === "apr_prod"),
          );
          expect(
            prod.approvals.find((approval) => approval.approvalId === "apr_prod"),
          ).toMatchObject({
            envTone: "prd",
            choices: ["once", "deny"],
          });
          const refused = yield* safe
            .decide({ approvalId: "apr_prod", decision: "thread" })
            .pipe(Effect.flip);
          expect(refused.reason).toBe("refused");
          yield* safe.decide({ approvalId: "apr_prod", decision: "deny" });
          yield* waitForState(safe, (state) =>
            state.approvals.some(
              (approval) => approval.approvalId === "apr_prod" && approval.state === "denied",
            ),
          );
        }),
      ),
  );

  it.live("ends a thread in the broker and stops the broker on request", () =>
    withFakeBroker(({ safe, dir }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        yield* safe.unlock({ masterPassword: Redacted.make("right horse") });
        const before = yield* safe.threadEnvironment({ threadId: "thread-2", agent: "Codex" });

        yield* safe.endThread("thread-2");
        expect(yield* control(dir, { type: "ended" })).toEqual({
          type: "ended",
          threads: ["thread-2"],
        });
        expect(yield* control(dir, { type: "binding", token: before.GSAFE_AGENT_TOKEN })).toEqual({
          type: "binding",
        });
        const after = yield* safe.threadEnvironment({ threadId: "thread-2", agent: "Codex" });
        expect(after.GSAFE_AGENT_TOKEN).not.toBe(before.GSAFE_AGENT_TOKEN);

        yield* control(dir, {
          type: "request",
          approvalId: "apr_waiting",
          threadId: "thread-3",
          agent: "Claude",
          env: "dev",
          keys: ["API_KEY"],
        });
        yield* waitForState(safe, (state) => state.approvals.length === 1);
        yield* safe.stop;
        const stopped = yield* safe.state;
        expect(stopped.status).toBe("locked");
        expect(stopped.approvals[0]?.state).toBe("broker_stopped");
        expect(yield* safe.threadEnvironment({ threadId: "thread-2", agent: "Codex" })).toEqual({
          GSAFE_AGENT_THREAD: "thread-2",
          GSAFE_AGENT_NAME: "Codex",
        });
      }),
    ),
  );
});
