// oxlint-disable effecttsgo/node-builtin-import -- A fake `gsafe` broker runs as a real process on a real socket.
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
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
import type { SafeAgentSecretsState } from "@t3tools/contracts/safeAgentSecrets";

/**
 * A stand-in for `gsafe agent serve --approver-fd 3`: gsafe 0.2.0 with protocol 1 and a stdin
 * prompt, or 0.3.0 with protocol 2 and `--unlock-fd 4` (FAKE_GS_VERSION). It records its argv and
 * what arrived on stdin and fd 4, and saves the approver token, so the test can look for leaks.
 */
const FAKE_GS = String.raw`
import { createServer } from "node:net";
import { chmodSync, closeSync, createReadStream, fstatSync, readFileSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

const args = process.argv.slice(2);
const V2 = process.env.FAKE_GS_VERSION === "2";
if (args[0] === "--version") { process.stdout.write(V2 ? "gsafe 0.3.0\n" : "gsafe 0.2.0\n"); process.exit(0); }
if (args[0] === "help") { process.stdout.write("gsafe agent serve [--approver-fd N]" + (V2 ? " [--unlock-fd N]" : "") + "\n"); process.exit(0); }
const viaPipe = args.join(" ") === "agent serve --approver-fd 3 --unlock-fd 4";
if (args.join(" ") !== "agent serve --approver-fd 3" && !(V2 && viaPipe)) process.exit(2);

const dir = process.env.FAKE_GS_DIR;
writeFileSync(join(dir, "broker-env.json"), JSON.stringify(process.env));
writeFileSync(join(dir, "broker-argv.json"), JSON.stringify(process.argv));
const readAll = (stream, done) => {
  let text = "";
  stream.setEncoding("utf8");
  stream.on("data", (d) => (text += d));
  stream.on("end", () => done(text));
};
const unlockFailed = (code, message) => {
  writeSync(3, JSON.stringify({ type: "unlock_failed", v: 1, code, message, secretKeySaved: process.env.FAKE_GS_KEY_SAVED === "1" }) + "\n");
  closeSync(3);
  process.exit(1);
};
if (viaPipe) {
  // As gsafe 0.3.0 does: only a pipe or a socket, read until the writer closes it.
  const st = fstatSync(4);
  if (!st.isFIFO() && !st.isSocket()) unlockFailed("bad_input", "File descriptor 4 isn't a pipe");
  writeFileSync(join(dir, "broker-stdin"), readFileSync(0));
  readAll(createReadStream("", { fd: 4 }), (text) => {
    writeFileSync(join(dir, "broker-fd4"), text);
    const lines = text.split("\n").map((l) => l.replace(/\r$/, ""));
    if (lines.at(-1) === "") lines.pop();
    if (lines.length === 0 || lines.length > 2 || !lines[0]) return unlockFailed("bad_input", "No master password arrived on file descriptor 4");
    if (lines[0] === "nobody") return unlockFailed("not_signed_in", "Nobody is signed in on this computer");
    if (lines[0] === "broken") return unlockFailed("failed", "Couldn't reach gradespacesafe.com");
    if (lines[0] !== "right horse") return unlockFailed("wrong_credentials", "That master password isn't right");
    if (process.env.FAKE_GS_KEY_SAVED !== "1") {
      if (lines[1] === undefined) return unlockFailed("secret_key_missing", "This computer hasn't saved your Secret Key");
      if (lines[1] !== "A3-RIGHT-KEY") return unlockFailed("wrong_credentials", "That Secret Key isn't right");
    }
    serve();
  });
} else {
  readAll(process.stdin, (input) => {
    writeFileSync(join(dir, "broker-stdin"), input);
    if (input.split("\n")[0] !== "right horse") {
      process.stderr.write("gsafe: That master password isn't right\n");
      process.exit(1);
    }
    serve();
  });
}

function serve() {
  const approverToken = "gsp_" + randomBytes(32).toString("base64url");
  writeFileSync(join(dir, "approver-token"), approverToken);
  const approvers = new Set();
  const pending = new Map();
  const grants = new Map();
  const threadTokens = new Map();
  const ended = [];
  const received = [];
  const v2Approvers = new Set();
  const send = (s, m) => s.write(JSON.stringify(m) + "\n");
  // Version 2 echoes the id of the message a reply answers.
  const reply = (s, request, m) =>
    send(s, V2 && typeof request.id === "string" ? { ...m, id: request.id } : m);
  const endGrant = (grantId, reason) => {
    const g = grants.get(grantId);
    if (!g) return;
    grants.delete(grantId);
    for (const a of v2Approvers) send(a, { type: "grant_ended", reason, ...g });
  };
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
  const close = (approvalId, decision, via, grant) => {
    pending.delete(approvalId);
    const named = V2 && grant ? { grantId: grant.grantId, expiresAt: grant.expiresAt } : {};
    for (const a of approvers) send(a, { type: "approval_closed", approvalId, decision, ...(via ? { via } : {}), ...named });
  };
  const grantList = () => [...grants.values()];

  const approveSock = join(dir, "approve.sock");
  const approveServer = createServer((s) => {
    let authed = false;
    lines(s, (m) => {
      received.push(m);
      if (!authed) {
        const versionOk = V2 ? m.v === 1 || m.v === 2 : m.v === 1;
        if (m.type !== "hello" || !versionOk || m.role !== "approver" || m.token !== approverToken) {
          reply(s, m, { type: "error", code: "unauthorised" });
          return s.end();
        }
        authed = true;
        approvers.add(s);
        if (m.v === 2) v2Approvers.add(s);
        s.on("close", () => (approvers.delete(s), v2Approvers.delete(s)));
        const account = V2 ? { email: "sarah@example.com", secretKeySaved: process.env.FAKE_GS_KEY_SAVED === "1" } : {};
        reply(s, m, { type: "ready", v: m.v, role: "approver", grants: grantList(), ...account });
        for (const p of pending.values()) send(s, { type: "approval_request", ...p });
        return;
      }
      if (m.type === "decide") {
        const p = pending.get(m.approvalId);
        if (!p || !p.choices.includes(m.decision)) {
          return reply(s, m, { type: "decided", approvalId: m.approvalId, ok: false, message: "No" });
        }
        let grant;
        if (m.decision === "thread") {
          const grantId = "grt_" + randomBytes(12).toString("base64url");
          grant = { grantId, threadId: p.threadId, agent: p.agent, projectId: p.projectId, env: p.env, keys: p.keys, grantedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), via: "ide" };
          grants.set(grantId, grant);
        }
        const named = V2 && grant ? { grantId: grant.grantId, expiresAt: grant.expiresAt } : {};
        reply(s, m, { type: "decided", approvalId: m.approvalId, ok: true, ...named });
        close(m.approvalId, m.decision, "ide", grant);
      } else if (m.type === "issue_thread_token") {
        const token = "gst_" + randomBytes(32).toString("base64url");
        threadTokens.set(token, { threadId: m.threadId, agent: m.agent });
        const kept = V2 && m.persist === true ? { persisted: true, expiresAt: new Date(Date.now() + 7 * 86400e3).toISOString() } : {};
        reply(s, m, { type: "thread_token", threadId: m.threadId, agent: m.agent, token, ...kept });
      } else if (m.type === "list_grants") {
        reply(s, m, { type: "grants", grants: grantList() });
      } else if (m.type === "revoke_grant") {
        const ok = grants.has(m.grantId);
        reply(s, m, { type: "grant_revoked", grantId: m.grantId, ok });
        endGrant(m.grantId, "revoked");
      } else if (m.type === "thread_ended") {
        ended.push(m.threadId);
        let n = 0;
        for (const [id, g] of grants) if (g.threadId === m.threadId) (endGrant(id, "thread_ended"), n++);
        for (const [t, b] of threadTokens) if (b.threadId === m.threadId) threadTokens.delete(t);
        for (const p of [...pending.values()]) if (p.threadId === m.threadId) close(p.approvalId, "thread_ended");
        reply(s, m, { type: "thread_ended", threadId: m.threadId, grantsEnded: n });
      } else if (V2 && m.type === "get_status") {
        reply(s, m, { type: "status", versions: [1, 2], email: "sarah@example.com", secretKeySaved: process.env.FAKE_GS_KEY_SAVED === "1", waiting: pending.size, grants: grants.size });
      } else {
        reply(s, m, { type: "error", code: "bad_message" });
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
    } else if (m.type === "expire") {
      // The grant's 8 hours pass.
      for (const id of [...grants.keys()]) endGrant(id, "expired");
      send(s, { type: "ok" });
    } else if (m.type === "log") {
      send(s, { type: "log", received: received.map(({ token: _token, ...rest }) => rest) });
    }
  }));

  // A socket left behind by an earlier run is removed at start, as the real broker does.
  for (const sock of [approveSock, join(dir, "control.sock")]) rmSync(sock, { force: true });
  approveServer.listen(approveSock, () => {
    chmodSync(approveSock, 0o600);
    controlServer.listen(join(dir, "control.sock"), () => {
      const v2Fields = V2 ? { versions: [1, 2], secretKeySaved: process.env.FAKE_GS_KEY_SAVED === "1" } : {};
      writeSync(3, JSON.stringify({ type: "approver", v: 1, ...v2Fields, socket: approveSock, token: approverToken }) + "\n");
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

const PASSWORD = "right horse";
const KEY = "A3-RIGHT-KEY";
const unlockRight = (safe: SafeAgentSecrets.SafeAgentSecrets["Service"]) =>
  safe.unlock({ masterPassword: Redacted.make(PASSWORD), secretKey: Redacted.make(KEY) });
const readFake = (dir: string, name: string) =>
  NodeFS.readFileSync(NodePath.join(dir, name), "utf8");

const withFakeBroker = <A, E>(
  version: 1 | 2,
  body: (input: {
    readonly safe: SafeAgentSecrets.SafeAgentSecrets["Service"];
    readonly dir: string;
    readonly logs: ReadonlyArray<string>;
  }) => Effect.Effect<A, E>,
  environment: Readonly<Record<string, string>> = {},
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
        FAKE_GS_VERSION: String(version),
        // An IDE started from an agent's shell must not hand its own thread token on.
        GSAFE_AGENT_TOKEN: "gst_from_the_parent_shell",
        GS_AGENT_TOKEN: "gst_old_name_from_the_parent_shell",
        ...environment,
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
  describe.each([1, 2] as const)("with a version %i broker", (version) => {
    it.live("unlocks the broker through the approver pipe and binds thread tokens to threads", () =>
      withFakeBroker(version, ({ safe, dir, logs }) =>
        Effect.gen(function* () {
          const found = yield* waitForState(
            safe,
            (state) => state.status !== "checking" && state.status !== "off",
          );
          expect(found).toMatchObject(
            version === 2
              ? { status: "locked", cliVersion: "0.3.0", unlockFd: true }
              : { status: "locked", cliVersion: "0.2.0", unlockFd: false },
          );

          const wrong = yield* safe
            .unlock({ masterPassword: Redacted.make("wrong"), secretKey: Redacted.make(KEY) })
            .pipe(Effect.flip);
          expect(wrong.reason).toBe("unlock_failed");
          expect(yield* safe.state).toMatchObject(
            version === 2
              ? { message: "That master password isn't right", unlockFailure: "wrong_credentials" }
              : { message: "gsafe: That master password isn't right", unlockFailure: null },
          );

          yield* unlockRight(safe);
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
        withFakeBroker(version, ({ safe, dir }) =>
          Effect.gen(function* () {
            yield* waitForState(safe, (state) => state.status === "locked");
            yield* unlockRight(safe);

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
              (state) =>
                state.approvals[0]?.state === "allowed_thread" && state.grants.length === 1,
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
      withFakeBroker(version, ({ safe, dir }) =>
        Effect.gen(function* () {
          yield* waitForState(safe, (state) => state.status === "locked");
          yield* unlockRight(safe);
          const before = yield* safe.threadEnvironment({ threadId: "thread-2", agent: "Codex" });

          yield* safe.endThread("thread-2");
          expect(yield* control(dir, { type: "ended" })).toEqual({
            type: "ended",
            threads: ["thread-2"],
          });
          expect(yield* control(dir, { type: "binding", token: before.GSAFE_AGENT_TOKEN })).toEqual(
            {
              type: "binding",
            },
          );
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

  const logOf = (dir: string) =>
    control(dir, { type: "log" }).pipe(
      Effect.map((reply) => reply.received as ReadonlyArray<Record<string, unknown>>),
    );
  const stagingRequest = (approvalId: string, threadId: string) => ({
    type: "request",
    approvalId,
    threadId,
    agent: "Claude",
    env: "staging",
    keys: ["DATABASE_URL"],
  });

  it.live("speaks version 1, without ids or kept tokens, to a broker that lists no versions", () =>
    withFakeBroker(1, ({ safe, dir }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        yield* unlockRight(safe);
        expect(yield* safe.state).toMatchObject({ protocolVersion: 1, secretKeySaved: null });

        yield* safe.threadEnvironment({ threadId: "thread-1", agent: "Claude" });
        yield* control(dir, stagingRequest("apr_1", "thread-1"));
        yield* waitForState(safe, (state) => state.approvals.length === 1);
        yield* safe.decide({ approvalId: "apr_1", decision: "thread" });
        const allowed = yield* waitForState(safe, (state) => state.grants.length === 1);
        // A version 1 broker doesn't name the grant; the card finds it by what it covers.
        expect(allowed.approvals[0]).not.toHaveProperty("grantId");
        yield* safe.endThread("thread-1");

        const sent = yield* logOf(dir);
        expect(sent[0]).toEqual({ type: "hello", v: 1, role: "approver" });
        expect(sent.filter((message) => "id" in message)).toEqual([]);
        expect(sent.find((message) => message.type === "issue_thread_token")).toEqual({
          type: "issue_thread_token",
          threadId: "thread-1",
          agent: "Claude",
        });
        expect(sent.some((message) => message.type === "get_status")).toBe(false);
      }),
    ),
  );

  it.live("speaks version 2 with request ids, kept thread tokens and the Secret Key status", () =>
    withFakeBroker(2, ({ safe, dir }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        yield* unlockRight(safe);
        expect(yield* safe.state).toMatchObject({ protocolVersion: 2, secretKeySaved: false });

        const environment = yield* safe.threadEnvironment({
          threadId: "thread-1",
          agent: "Claude",
        });
        expect(environment.GSAFE_AGENT_TOKEN).toMatch(/^gst_/);
        yield* control(dir, stagingRequest("apr_1", "thread-1"));
        yield* waitForState(safe, (state) => state.approvals.length === 1);
        yield* safe.decide({ approvalId: "apr_1", decision: "once" });
        yield* waitForState(safe, (state) => state.approvals[0]?.state === "allowed_once");

        const sent = yield* logOf(dir);
        expect(sent[0]).toMatchObject({ type: "hello", v: 2, role: "approver" });
        const requests = sent.filter((message) =>
          ["hello", "decide", "issue_thread_token"].includes(message.type as string),
        );
        expect(requests.map((message) => typeof message.id)).toEqual([
          "string",
          "string",
          "string",
        ]);
        expect(new Set(requests.map((message) => message.id)).size).toBe(requests.length);
        expect(sent.find((message) => message.type === "issue_thread_token")).toMatchObject({
          persist: true,
        });
        // An answer makes the IDE ask again whether the Secret Key is saved.
        expect(sent.some((message) => message.type === "get_status")).toBe(true);
      }),
    ),
  );

  it.live("names each thread grant and follows it until the broker says it ended", () =>
    withFakeBroker(2, ({ safe, dir }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        yield* unlockRight(safe);
        const allowFor = (approvalId: string, threadId: string) =>
          Effect.gen(function* () {
            yield* control(dir, stagingRequest(approvalId, threadId));
            yield* waitForState(safe, (state) =>
              state.approvals.some((approval) => approval.approvalId === approvalId),
            );
            yield* safe.decide({ approvalId, decision: "thread" });
            const state = yield* waitForState(safe, (current) =>
              current.approvals.some(
                (approval) =>
                  approval.approvalId === approvalId &&
                  approval.grantId !== undefined &&
                  current.grants.some((grant) => grant.grantId === approval.grantId),
              ),
            );
            const approval = state.approvals.find((item) => item.approvalId === approvalId)!;
            const grant = state.grants.find((item) => item.grantId === approval.grantId)!;
            expect(approval.grantExpiresAt).toBe(grant.expiresAt);
            return approval.grantId!;
          });
        const endedAs = (approvalId: string) =>
          safe.state.pipe(
            Effect.map(
              (state) =>
                state.approvals.find((approval) => approval.approvalId === approvalId)?.grantEnded,
            ),
          );

        const expiring = yield* allowFor("apr_expire", "thread-1");
        yield* control(dir, { type: "expire" });
        yield* waitForState(safe, (state) =>
          state.grants.every((grant) => grant.grantId !== expiring),
        );
        expect(yield* endedAs("apr_expire")).toBe("expired");

        const revoked = yield* allowFor("apr_revoke", "thread-1");
        yield* safe.revokeGrant({ grantId: revoked });
        yield* waitForState(safe, (state) =>
          state.approvals.some(
            (approval) => approval.approvalId === "apr_revoke" && approval.grantEnded === "revoked",
          ),
        );

        yield* allowFor("apr_thread", "thread-2");
        yield* safe.endThread("thread-2");
        yield* waitForState(safe, (state) => state.grants.length === 0);

        yield* allowFor("apr_stop", "thread-3");
        yield* safe.stop;
        expect(yield* endedAs("apr_stop")).toBe("broker_stopped");
        expect((yield* safe.state).secretKeySaved).toBe(false);
      }),
    ),
  );

  it.live("gives gsafe 0.3.0 the password once through fd 4, and nothing on stdin", () =>
    withFakeBroker(2, ({ safe, dir, logs }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        yield* unlockRight(safe);
        expect((yield* safe.state).status).toBe("running");

        expect(readFake(dir, "broker-fd4")).toBe(`${PASSWORD}\n${KEY}\n`);
        expect(readFake(dir, "broker-stdin")).toBe("");
        const argv = JSON.parse(readFake(dir, "broker-argv.json")) as Array<string>;
        expect(argv.slice(2)).toEqual(["agent", "serve", "--approver-fd", "3", "--unlock-fd", "4"]);
        for (const secret of [PASSWORD, KEY]) {
          expect(JSON.stringify(argv)).not.toContain(secret);
          expect(readFake(dir, "broker-env.json")).not.toContain(secret);
          expect(logs.join("\n")).not.toContain(secret);
          expect(JSON.stringify(yield* safe.state)).not.toContain(secret);
        }
      }),
    ),
  );

  it.live("leaves the Secret Key off the pipe when this computer has saved it", () =>
    withFakeBroker(
      2,
      ({ safe, dir }) =>
        Effect.gen(function* () {
          yield* waitForState(safe, (state) => state.status === "locked");
          yield* unlockRight(safe);
          expect(yield* safe.state).toMatchObject({ status: "running", secretKeySaved: true });
          yield* safe.stop;
          // Now the IDE knows the key is saved, so only the password goes.
          yield* unlockRight(safe);
          expect(readFake(dir, "broker-fd4")).toBe(`${PASSWORD}\n`);
        }),
      { FAKE_GS_KEY_SAVED: "1" },
    ),
  );

  it.live("keeps typing the password into gsafe 0.2.0's prompt on stdin", () =>
    withFakeBroker(1, ({ safe, dir, logs }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        expect((yield* safe.state).unlockFd).toBe(false);
        yield* unlockRight(safe);
        expect((yield* safe.state).status).toBe("running");
        expect(readFake(dir, "broker-stdin")).toBe(`${PASSWORD}\n${KEY}\n`);
        const argv = JSON.parse(readFake(dir, "broker-argv.json")) as Array<string>;
        expect(argv.slice(2)).toEqual(["agent", "serve", "--approver-fd", "3"]);
        expect(JSON.stringify(argv)).not.toContain(PASSWORD);
        expect(logs.join("\n")).not.toContain(PASSWORD);
      }),
    ),
  );

  it.live.each([
    ["secret_key_missing", PASSWORD, undefined],
    ["wrong_credentials", "wrong", KEY],
    ["not_signed_in", "nobody", KEY],
    ["failed", "broken", KEY],
  ] as const)("reports unlock_failed %s and lets the person try again", ([code, password, key]) =>
    withFakeBroker(2, ({ safe, logs }) =>
      Effect.gen(function* () {
        yield* waitForState(safe, (state) => state.status === "locked");
        const failure = yield* safe
          .unlock({
            masterPassword: Redacted.make(password),
            ...(key === undefined ? {} : { secretKey: Redacted.make(key) }),
          })
          .pipe(Effect.flip);
        expect(failure.reason).toBe("unlock_failed");
        const failed = yield* safe.state;
        expect(failed).toMatchObject({ status: "failed", unlockFailure: code });
        expect(failed.message).not.toBeNull();
        expect(logs.join("\n")).not.toContain(password);

        yield* unlockRight(safe);
        expect(yield* safe.state).toMatchObject({ status: "running", unlockFailure: null });
      }),
    ),
  );

  it.live(
    "refuses a password that can't go through the pipe as one line, without starting gsafe",
    () =>
      withFakeBroker(2, ({ safe, dir }) =>
        Effect.gen(function* () {
          yield* waitForState(safe, (state) => state.status === "locked");
          yield* safe.unlock({ masterPassword: Redacted.make("two\nlines") }).pipe(Effect.flip);
          expect(yield* safe.state).toMatchObject({ status: "failed", unlockFailure: "bad_input" });
          expect(NodeFS.existsSync(NodePath.join(dir, "broker-argv.json"))).toBe(false);
        }),
      ),
  );
});
