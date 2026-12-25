// oxlint-disable effecttsgo/node-builtin-import -- The broker speaks over a private Unix socket it names.
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";

import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FiberHandle from "effect/FiberHandle";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Redacted from "effect/Redacted";
import * as Ref from "effect/Ref";
import * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import { forkParked } from "../serverActivation.ts";
import * as ServerSettings from "../serverSettings.ts";
import {
  type ApproverMessage,
  type BrokerMessage,
  LineSplitter,
  type ProtocolVersion,
  approvalFromRequest,
  cleanBrokerText,
  closedApprovalState,
  decodeApproverHandshake,
  decodeBrokerMessage,
  encodeApproverMessage,
  grantFromBroker,
  isBrokerAgentName,
  isBrokerThreadId,
  negotiatedVersion,
  parseSafeCliVersion,
  decodeUnlockFailedLine,
  supportsUnlockFd,
  unlockFdPayload,
} from "./SafeBrokerProtocol.ts";
import {
  type SafeAgentApproval,
  type SafeAgentSecretsDecideInput,
  SafeAgentSecretsError,
  type SafeAgentSecretsRevokeGrantInput,
  type SafeAgentSecretsState,
  type SafeAgentSecretsUnlockInput,
  type SafeAgentUnlockFailureCode,
} from "@t3tools/contracts/safeAgentSecrets";

/** Variables only the IDE sets for an agent; a broker started from an agent's shell must not inherit them. */
const AGENT_ENV_NAMES = [
  "GSAFE_AGENT_TOKEN",
  "GSAFE_AGENT_THREAD",
  "GSAFE_AGENT_NAME",
  "GSAFE_AGENT_THREAD_TITLE",
  // The names gsafe 0.1 (then called gs) read, which it still accepts.
  "GS_AGENT_TOKEN",
  "GS_AGENT_THREAD",
  "GS_AGENT_NAME",
  "GS_AGENT_THREAD_TITLE",
];
const CLOSED_APPROVALS_KEPT = 50;
const REPLY_TIMEOUT = "5 seconds";
// Unlocking signs in to the Safe server first.
const UNLOCK_TIMEOUT = "2 minutes";
const CHECK_TIMEOUT = "10 seconds";
const STDERR_TAIL_BYTES = 4096;

export type AgentThreadEnvironment = Readonly<Record<string, string>>;

export class SafeAgentSecrets extends Context.Service<
  SafeAgentSecrets,
  {
    readonly state: Effect.Effect<SafeAgentSecretsState>;
    readonly changes: Stream.Stream<SafeAgentSecretsState>;
    /** Starts `gsafe agent serve --approver-fd 3`, giving it the master password on stdin. */
    readonly unlock: (
      input: SafeAgentSecretsUnlockInput,
    ) => Effect.Effect<void, SafeAgentSecretsError>;
    /** Stops the broker, which ends every thread grant. */
    readonly stop: Effect.Effect<void>;
    readonly decide: (
      input: SafeAgentSecretsDecideInput,
    ) => Effect.Effect<void, SafeAgentSecretsError>;
    readonly revokeGrant: (
      input: SafeAgentSecretsRevokeGrantInput,
    ) => Effect.Effect<void, SafeAgentSecretsError>;
    /** Ends a thread's grants and thread tokens and refuses its waiting requests. */
    readonly endThread: (threadId: string) => Effect.Effect<void>;
    /** What an agent in this thread gets: its thread, its name and a thread token. Never the approver token. */
    readonly threadEnvironment: (input: {
      readonly threadId: string;
      readonly agent: string;
    }) => Effect.Effect<AgentThreadEnvironment>;
  }
>()("t3/safeAgent/SafeAgentSecrets") {}

const INITIAL_STATE: SafeAgentSecretsState = {
  status: "off",
  cliVersion: null,
  message: null,
  unlockFd: null,
  unlockFailure: null,
  protocolVersion: null,
  secretKeySaved: null,
  approvals: [],
  grants: [],
};

interface Connection {
  readonly version: ProtocolVersion;
  readonly send: (message: ApproverMessage) => Effect.Effect<void>;
  readonly request: (
    key: string,
    message: ApproverMessage,
  ) => Effect.Effect<BrokerMessage, SafeAgentSecretsError>;
}

const replyKey = {
  token: (threadId: string, agent: string) => `token\n${threadId}\n${agent}`,
  decided: (approvalId: string) => `decided\n${approvalId}`,
  revoked: (grantId: string) => `revoked\n${grantId}`,
  ended: (threadId: string) => `ended\n${threadId}`,
  grants: "grants",
  id: (id: string) => `id\n${id}`,
};

function keyForReply(message: BrokerMessage): string | null {
  switch (message.type) {
    case "thread_token":
      return replyKey.token(message.threadId, message.agent);
    case "decided":
      return replyKey.decided(message.approvalId);
    case "grant_revoked":
      return replyKey.revoked(message.grantId);
    case "thread_ended":
      return replyKey.ended(message.threadId);
    case "grants":
      return replyKey.grants;
    default:
      return null;
  }
}

function withApproval(
  approvals: ReadonlyArray<SafeAgentApproval>,
  approvalId: string,
  update: (approval: SafeAgentApproval) => SafeAgentApproval,
): ReadonlyArray<SafeAgentApproval> {
  return approvals.map((approval) =>
    approval.approvalId === approvalId ? update(approval) : approval,
  );
}

/** Keeps every waiting request and the most recent answered ones, for the cards' result state. */
function pruneApprovals(approvals: ReadonlyArray<SafeAgentApproval>) {
  const closed = approvals.filter((approval) => approval.state !== "pending");
  if (closed.length <= CLOSED_APPROVALS_KEPT) return approvals;
  const dropped = new Set(
    closed.slice(0, closed.length - CLOSED_APPROVALS_KEPT).map((approval) => approval.approvalId),
  );
  return approvals.filter((approval) => !dropped.has(approval.approvalId));
}

/** A thread token, and when a token kept across broker restarts stops working. */
interface ThreadToken {
  readonly token: string;
  readonly expiresAt: number | null;
}

/** The broker names its socket; use it only if it is a socket this user owns and nobody else can open. */
function isPrivateSocket(path: string, uid: number | undefined): boolean {
  try {
    const stat = NodeFS.lstatSync(path);
    return stat.isSocket() && (uid === undefined || stat.uid === uid) && (stat.mode & 0o077) === 0;
  } catch {
    return false;
  }
}

const connectSocket = (path: string) =>
  Effect.callback<NodeNet.Socket, SafeAgentSecretsError>((resume) => {
    const socket = NodeNet.createConnection(path);
    const onError = (cause: Error) =>
      resume(Effect.fail(new SafeAgentSecretsError({ reason: "unlock_failed", cause })));
    socket.once("error", onError);
    socket.once("connect", () => {
      socket.off("error", onError);
      resume(Effect.succeed(socket));
    });
    return Effect.sync(() => {
      socket.off("error", onError);
      if (socket.connecting) socket.destroy();
    });
  });

const make = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const platform = yield* HostProcess.Platform;
  const hostEnvironment = yield* HostProcess.Environment;
  const userId = yield* HostProcess.UserId;

  const stateRef = yield* SubscriptionRef.make<SafeAgentSecretsState>(INITIAL_STATE);
  const session = yield* FiberHandle.make<void, never>();
  const connectionRef = yield* Ref.make<Connection | null>(null);
  // Thread tokens, keyed by thread and agent. In memory only, and only for this broker run: a
  // version 2 broker keeps the agents' tokens across a restart, but a new run hands out new ones.
  const threadTokens = new Map<string, ThreadToken>();

  const brokerEnvironment: Record<string, string> = {};
  for (const [name, value] of Object.entries(hostEnvironment)) {
    if (value !== undefined && !AGENT_ENV_NAMES.includes(name)) brokerEnvironment[name] = value;
  }
  const gs = (args: ReadonlyArray<string>, options: ChildProcess.CommandOptions = {}) =>
    ChildProcess.make("gsafe", [...args], {
      env: brokerEnvironment,
      shell: false,
      detached: false,
      ...options,
    });

  const update = (f: (state: SafeAgentSecretsState) => SafeAgentSecretsState) =>
    SubscriptionRef.update(stateRef, f);

  const commandOutput = (args: ReadonlyArray<string>) =>
    spawner.lines(gs(args, { stdin: "ignore" })).pipe(
      Effect.map((lines) => lines.join("\n")),
      Effect.timeout(CHECK_TIMEOUT),
      Effect.orElseSucceed(() => null),
    );

  const checkCli = Effect.fn("SafeAgentSecrets.checkCli")(function* () {
    if (platform === "win32") {
      return yield* update((state) => ({ ...state, status: "unsupported" }));
    }
    yield* update((state) => ({ ...state, status: "checking", message: null }));
    const versionOutput = yield* commandOutput(["--version"]);
    const version = versionOutput === null ? null : parseSafeCliVersion(versionOutput);
    // Only Safe's CLI (gsafe) documents the approver pipe.
    const help = version === null ? null : yield* commandOutput(["help", "agent", "serve"]);
    const found = version !== null && help !== null && help.includes("--approver-fd");
    yield* update((state) =>
      state.status === "off"
        ? state
        : {
            ...state,
            status: found ? "locked" : "not_installed",
            cliVersion: found ? version : null,
            unlockFd: found ? supportsUnlockFd(version) : null,
          },
    );
  });

  const runSession = Effect.fn("SafeAgentSecrets.session")(function* (
    input: SafeAgentSecretsUnlockInput,
    ready: Deferred.Deferred<void, SafeAgentSecretsError>,
  ) {
    const scope = yield* Scope.Scope;
    const failUnlock = (message: string, failure: SafeAgentUnlockFailureCode | null = null) =>
      update((state) => ({ ...state, status: "failed", message, unlockFailure: failure })).pipe(
        Effect.andThen(
          Deferred.fail(ready, new SafeAgentSecretsError({ reason: "unlock_failed" })),
        ),
      );

    // gsafe 0.3.0 and later take the master password through a pipe on fd 4 (`--unlock-fd`,
    // protocol 2.3), which only this IDE and the broker it starts can read; stdin stays closed.
    // Older ones only have their prompt, which reads its answers from stdin. Which one is decided
    // from `gsafe --version` before starting it, so the password never reaches the wrong reader.
    const { unlockFd: viaPipe, secretKeySaved: keyKnownSaved } =
      yield* SubscriptionRef.get(stateRef);
    const typedSecretKey =
      input.secretKey === undefined ? "" : Redacted.value(input.secretKey).trim();
    let unlockBytes: Buffer | null = null;
    if (viaPipe === true) {
      // The Secret Key goes on a second line only when this computer hasn't saved it.
      unlockBytes = unlockFdPayload(
        Redacted.value(input.masterPassword),
        keyKnownSaved === true || typedSecretKey === "" ? null : typedSecretKey,
      );
      if (unlockBytes === null) {
        return yield* failUnlock(
          "The master password or Secret Key can't be sent to gsafe as typed.",
          "bad_input",
        );
      }
    }
    const wipeUnlockBytes = Effect.sync(() => unlockBytes?.fill(0));

    const child = yield* spawner
      .spawn(
        gs(
          [
            "agent",
            "serve",
            "--approver-fd",
            "3",
            ...(viaPipe === true ? ["--unlock-fd", "4"] : []),
          ],
          {
            stdin: viaPipe === true ? "ignore" : "pipe",
            stdout: "ignore",
            stderr: "pipe",
            additionalFds:
              viaPipe === true
                ? { fd3: { type: "output" }, fd4: { type: "input" } }
                : { fd3: { type: "output" } },
          },
        ),
      )
      .pipe(Effect.option);
    if (Option.isNone(child)) {
      yield* wipeUnlockBytes;
      return yield* failUnlock("The gsafe command could not be started.");
    }
    const handle = child.value;

    let stderrTail = "";
    const stderrDone = yield* handle.stderr.pipe(
      Stream.decodeText,
      Stream.runForEach((text) =>
        Effect.sync(() => {
          stderrTail = (stderrTail + text).slice(-STDERR_TAIL_BYTES);
        }),
      ),
      Effect.ignore,
      Effect.forkIn(scope),
    );
    const lastBrokerLine = () =>
      cleanBrokerText(
        stderrTail
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line !== "")
          .at(-1) ?? "",
      );

    if (unlockBytes !== null) {
      // Written once, then the pipe is closed (the broker reads until then, for up to 30 seconds).
      // The sink finishes only once Node has flushed the bytes, so they can be zeroed after.
      yield* Stream.run(Stream.make(unlockBytes), handle.getInputFd(4)).pipe(
        Effect.ignore,
        Effect.ensuring(wipeUnlockBytes),
      );
    } else {
      // gsafe before 0.3.0: its prompts read their answers from stdin, one line each.
      const answers = `${Redacted.value(input.masterPassword)}\n${typedSecretKey === "" ? "" : `${typedSecretKey}\n`}`;
      const bytes = new TextEncoder().encode(answers);
      yield* Stream.run(Stream.make(bytes), handle.stdin).pipe(
        Effect.ignore,
        Effect.ensuring(Effect.sync(() => bytes.fill(0))),
      );
    }

    const handshakeLine = yield* handle.getOutputFd(3).pipe(
      Stream.decodeText,
      Stream.splitLines,
      Stream.runHead,
      Effect.timeout(UNLOCK_TIMEOUT),
      Effect.orElseSucceed(() => Option.none<string>()),
    );
    const unlockFailed = Option.flatMap(handshakeLine, decodeUnlockFailedLine);
    if (Option.isSome(unlockFailed)) {
      const failed = unlockFailed.value;
      yield* handle.kill().pipe(Effect.ignore);
      if (failed.secretKeySaved !== undefined) {
        yield* update((state) => ({ ...state, secretKeySaved: failed.secretKeySaved ?? null }));
      }
      return yield* failUnlock(
        cleanBrokerText(failed.message ?? "") || "Gradespace Safe couldn't unlock.",
        failed.code,
      );
    }
    const handshake = Option.flatMap(handshakeLine, decodeApproverHandshake);
    if (Option.isNone(handshake)) {
      yield* handle.kill().pipe(Effect.ignore);
      yield* Effect.yieldNow;
      yield* Fiber.await(stderrDone).pipe(Effect.timeout("1 second"), Effect.ignore);
      return yield* failUnlock(lastBrokerLine() || "The agent broker stopped before it was ready.");
    }
    const approverToken = Redacted.make(handshake.value.token);
    if (!isPrivateSocket(handshake.value.socket, userId)) {
      return yield* failUnlock(
        "The agent broker's socket isn't private to you, so it wasn't used.",
      );
    }

    const socket = yield* Effect.acquireRelease(connectSocket(handshake.value.socket), (socket) =>
      Effect.sync(() => socket.destroy()),
    ).pipe(Effect.option);
    if (Option.isNone(socket)) {
      return yield* failUnlock("Couldn't connect to the agent broker.");
    }
    const inbound = yield* Queue.unbounded<BrokerMessage, Cause.Done>();
    const splitter = new LineSplitter();
    socket.value.on("data", (chunk: Buffer) => {
      try {
        for (const line of splitter.push(chunk)) {
          const message = decodeBrokerMessage(line);
          if (Option.isSome(message)) Queue.offerUnsafe(inbound, message.value);
        }
      } catch {
        socket.value.destroy();
      }
    });
    socket.value.on("error", () => Queue.endUnsafe(inbound));
    socket.value.on("close", () => Queue.endUnsafe(inbound));

    const version = negotiatedVersion(handshake.value);
    const write = (message: ApproverMessage, id?: string) =>
      Effect.sync(() => {
        if (!socket.value.destroyed) socket.value.write(encodeApproverMessage(message, id));
      });
    const send = (message: ApproverMessage) => write(message);
    // Version 2 echoes each message's id, so a reply is matched to its request by id. Version 1
    // has no ids: a reply is matched by what it names (its thread, approval or grant).
    let nextRequestId = 0;
    const waiters = new Map<string, Array<Deferred.Deferred<BrokerMessage>>>();
    const request = Effect.fn("SafeAgentSecrets.request")(function* (
      key: string,
      message: ApproverMessage,
    ) {
      const id = version === 2 ? `ide_${++nextRequestId}` : undefined;
      const waiterKey = id === undefined ? key : replyKey.id(id);
      const reply = yield* Deferred.make<BrokerMessage>();
      waiters.set(waiterKey, [...(waiters.get(waiterKey) ?? []), reply]);
      yield* write(message, id);
      const answer = yield* Deferred.await(reply).pipe(
        Effect.timeout(REPLY_TIMEOUT),
        Effect.mapError((cause) => new SafeAgentSecretsError({ reason: "no_answer", cause })),
        Effect.ensuring(
          Effect.sync(() => {
            const rest = (waiters.get(waiterKey) ?? []).filter((waiter) => waiter !== reply);
            if (rest.length === 0) waiters.delete(waiterKey);
            else waiters.set(waiterKey, rest);
          }),
        ),
      );
      // Only a version 2 broker says which message an error is about.
      if (answer.type === "error") {
        return yield* new SafeAgentSecretsError({ reason: "refused" });
      }
      return answer;
    });

    const helloId = version === 2 ? "ide_hello" : undefined;
    yield* write(
      { type: "hello", v: version, role: "approver", token: Redacted.value(approverToken) },
      helloId,
    );
    const first = yield* Queue.take(inbound).pipe(Effect.timeout(REPLY_TIMEOUT), Effect.option);
    if (Option.isNone(first) || first.value.type !== "ready") {
      return yield* failUnlock("The agent broker didn't accept this IDE.");
    }
    const initialGrants = first.value.grants.map(grantFromBroker);
    const secretKeySaved = first.value.secretKeySaved ?? handshake.value.secretKeySaved ?? null;
    yield* Ref.set(connectionRef, { version, send, request });
    yield* update((state) => ({
      ...state,
      status: "running",
      message: null,
      unlockFailure: null,
      protocolVersion: version,
      secretKeySaved,
      grants: initialGrants,
    }));
    yield* Deferred.succeed(ready, undefined);

    // Per message, inside the session's span.
    const onMessage = Effect.fnUntraced(function* (message: BrokerMessage) {
      switch (message.type) {
        case "approval_request": {
          const approval = approvalFromRequest(message);
          yield* update((state) => ({
            ...state,
            approvals: pruneApprovals([
              ...state.approvals.filter((item) => item.approvalId !== approval.approvalId),
              approval,
            ]),
          }));
          break;
        }
        case "approval_closed":
          yield* update((state) => ({
            ...state,
            approvals: withApproval(state.approvals, message.approvalId, (approval) => ({
              ...approval,
              state: closedApprovalState(message.decision),
              via: message.via ?? null,
              ...(message.grantId === undefined ? {} : { grantId: message.grantId }),
              ...(message.expiresAt === undefined ? {} : { grantExpiresAt: message.expiresAt }),
            })),
          }));
          if (message.decision === "thread") yield* send({ type: "list_grants" });
          // The person may have saved or removed the Secret Key since the broker started.
          if (version === 2) yield* send({ type: "get_status" });
          break;
        case "grant_ended":
          yield* update((state) => ({
            ...state,
            grants: state.grants.filter((grant) => grant.grantId !== message.grantId),
            approvals: state.approvals.map((approval) =>
              approval.grantId === message.grantId
                ? { ...approval, grantEnded: message.reason }
                : approval,
            ),
          }));
          break;
        case "status":
          yield* update((state) => ({ ...state, secretKeySaved: message.secretKeySaved }));
          break;
        case "grants":
          yield* update((state) => ({ ...state, grants: message.grants.map(grantFromBroker) }));
          break;
        case "grant_revoked":
          yield* update((state) => ({
            ...state,
            grants: state.grants.filter((grant) => grant.grantId !== message.grantId),
          }));
          break;
        case "thread_ended":
          yield* send({ type: "list_grants" });
          break;
        case "error":
          yield* Effect.logWarning("Gradespace Safe broker refused a message", {
            code: message.code.slice(0, 40),
          });
          break;
      }
      const key =
        version === 2
          ? "id" in message && message.id !== undefined
            ? replyKey.id(message.id)
            : null
          : keyForReply(message);
      const pending = key === null ? undefined : waiters.get(key);
      if (key !== null && pending !== undefined && pending.length > 0) {
        const [next, ...rest] = pending;
        if (rest.length === 0) waiters.delete(key);
        else waiters.set(key, rest);
        if (next !== undefined) yield* Deferred.succeed(next, message);
      }
    });

    const brokerExit = yield* handle.exitCode.pipe(Effect.ignore, Effect.forkIn(scope));
    yield* Effect.raceFirst(
      Stream.fromQueue(inbound).pipe(Stream.runForEach(onMessage)),
      Fiber.await(brokerExit),
    );
    yield* Fiber.await(stderrDone).pipe(Effect.timeout("1 second"), Effect.ignore);
    yield* update((state) => ({
      ...state,
      status: "locked",
      message: lastBrokerLine() || "The agent broker stopped.",
    }));
  });

  /** Clears what belonged to a broker run. Every way a run ends comes through here. */
  const endedRun = Effect.gen(function* () {
    yield* Ref.set(connectionRef, null);
    threadTokens.clear();
    yield* update((state) => ({
      ...state,
      status: state.status === "running" || state.status === "starting" ? "locked" : state.status,
      protocolVersion: null,
      grants: [],
      approvals: state.approvals.map((approval) => {
        if (approval.state === "pending") return { ...approval, state: "broker_stopped" as const };
        // Grants live only in the broker's memory, so they end with it.
        if (approval.grantId !== undefined && approval.grantEnded === undefined) {
          return { ...approval, grantEnded: "broker_stopped" as const };
        }
        return approval;
      }),
    }));
  });

  const unlock = Effect.fn("SafeAgentSecrets.unlock")(function* (
    input: SafeAgentSecretsUnlockInput,
  ) {
    const current = yield* SubscriptionRef.get(stateRef);
    switch (current.status) {
      case "off":
        return yield* new SafeAgentSecretsError({ reason: "off" });
      case "unsupported":
        return yield* new SafeAgentSecretsError({ reason: "unsupported" });
      case "checking":
      case "not_installed":
        return yield* new SafeAgentSecretsError({ reason: "not_installed" });
      case "running":
      case "starting":
        return;
    }
    const ready = yield* Deferred.make<void, SafeAgentSecretsError>();
    yield* update((state) => ({
      ...state,
      status: "starting",
      message: null,
      unlockFailure: null,
    }));
    yield* FiberHandle.run(
      session,
      Effect.scoped(runSession(input, ready)).pipe(
        Effect.onExit((exit) =>
          Effect.gen(function* () {
            if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
              yield* Effect.logWarning("Gradespace Safe broker session failed", {
                cause: Cause.pretty(exit.cause).slice(0, 500),
              });
            }
            yield* Deferred.fail(ready, new SafeAgentSecretsError({ reason: "unlock_failed" }));
            yield* endedRun;
          }),
        ),
        Effect.ignore,
      ),
    );
    yield* Deferred.await(ready);
  });

  const stop = Effect.gen(function* () {
    yield* FiberHandle.clear(session);
    yield* update((state) =>
      state.status === "failed"
        ? { ...state, status: "locked", message: null, unlockFailure: null }
        : state,
    );
  }).pipe(Effect.withSpan("SafeAgentSecrets.stop"));

  const connection = Effect.gen(function* () {
    const current = yield* Ref.get(connectionRef);
    if (current === null) return yield* new SafeAgentSecretsError({ reason: "not_running" });
    return current;
  });

  const decide = Effect.fn("SafeAgentSecrets.decide")(function* (
    input: SafeAgentSecretsDecideInput,
  ) {
    const broker = yield* connection;
    const reply = yield* broker.request(replyKey.decided(input.approvalId), {
      type: "decide",
      approvalId: input.approvalId,
      decision: input.decision,
    });
    if (reply.type === "decided" && !reply.ok) {
      return yield* new SafeAgentSecretsError({ reason: "refused" });
    }
  });

  const revokeGrant = Effect.fn("SafeAgentSecrets.revokeGrant")(function* (
    input: SafeAgentSecretsRevokeGrantInput,
  ) {
    const broker = yield* connection;
    yield* broker.request(replyKey.revoked(input.grantId), {
      type: "revoke_grant",
      grantId: input.grantId,
    });
  });

  const endThread = Effect.fn("SafeAgentSecrets.endThread")(function* (threadId: string) {
    for (const key of threadTokens.keys()) {
      if (key.startsWith(`${threadId}\n`)) threadTokens.delete(key);
    }
    yield* update((state) => ({
      ...state,
      approvals: state.approvals.filter(
        (approval) => approval.threadId !== threadId || approval.state === "pending",
      ),
    }));
    const broker = yield* Ref.get(connectionRef);
    if (broker === null || !isBrokerThreadId(threadId)) return;
    yield* broker
      .request(replyKey.ended(threadId), { type: "thread_ended", threadId })
      .pipe(Effect.ignore);
  });

  const threadEnvironment = Effect.fn("SafeAgentSecrets.threadEnvironment")(function* (input: {
    readonly threadId: string;
    readonly agent: string;
  }) {
    const { status } = yield* SubscriptionRef.get(stateRef);
    const usable =
      status === "locked" || status === "starting" || status === "running" || status === "failed";
    if (!usable || !isBrokerThreadId(input.threadId) || !isBrokerAgentName(input.agent)) {
      return {};
    }
    const base = { GSAFE_AGENT_THREAD: input.threadId, GSAFE_AGENT_NAME: input.agent };
    const broker = yield* Ref.get(connectionRef);
    if (broker === null) return base;
    const cacheKey = `${input.threadId}\n${input.agent}`;
    const cached = threadTokens.get(cacheKey);
    const now = yield* Clock.currentTimeMillis;
    if (cached !== undefined && (cached.expiresAt === null || cached.expiresAt > now)) {
      return { ...base, GSAFE_AGENT_TOKEN: cached.token };
    }
    // A version 2 broker can keep the token (as a hash) across its own restarts, so an agent that
    // is already running with it keeps working when the broker is restarted.
    const reply = yield* broker
      .request(replyKey.token(input.threadId, input.agent), {
        type: "issue_thread_token",
        threadId: input.threadId,
        agent: input.agent,
        ...(broker.version === 2 ? { persist: true as const } : {}),
      })
      .pipe(Effect.option);
    if (Option.isNone(reply) || reply.value.type !== "thread_token") return base;
    const expiresAt =
      reply.value.persisted === true && reply.value.expiresAt !== undefined
        ? Date.parse(reply.value.expiresAt)
        : Number.NaN;
    threadTokens.set(cacheKey, {
      token: reply.value.token,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
    });
    return { ...base, GSAFE_AGENT_TOKEN: reply.value.token };
  });

  const applyEnabled = Effect.fn("SafeAgentSecrets.applyEnabled")(function* (enabled: boolean) {
    const current = yield* SubscriptionRef.get(stateRef);
    if (enabled && current.status === "off") return yield* checkCli();
    if (!enabled && current.status !== "off") {
      yield* FiberHandle.clear(session);
      yield* SubscriptionRef.set(stateRef, INITIAL_STATE);
    }
  });

  yield* forkParked(
    settings.getSettings.pipe(
      Effect.flatMap((current) => applyEnabled(current.safeAgentSecrets)),
      Effect.andThen(
        settings.streamChanges.pipe(
          Stream.map((current) => current.safeAgentSecrets),
          Stream.changes,
          Stream.runForEach(applyEnabled),
        ),
      ),
      Effect.ignore,
    ),
  );

  return SafeAgentSecrets.of({
    state: SubscriptionRef.get(stateRef),
    changes: SubscriptionRef.changes(stateRef),
    unlock,
    stop,
    decide,
    revokeGrant,
    endThread,
    threadEnvironment,
  });
});

export const layer = Layer.effect(SafeAgentSecrets, make);

/** Archiving or deleting a thread ends its grants and thread tokens in the broker. */
export const layerThreadEndings = Layer.effectDiscard(
  Effect.gen(function* () {
    const safe = yield* SafeAgentSecrets;
    const threads = yield* ThreadManagement.ThreadManagementService;
    yield* forkParked(
      Stream.runForEach(threads.streamDomainEvents, (event) =>
        event.type === "thread.archived" || event.type === "thread.deleted"
          ? safe.endThread(event.threadId)
          : Effect.void,
      ),
    );
  }),
);
