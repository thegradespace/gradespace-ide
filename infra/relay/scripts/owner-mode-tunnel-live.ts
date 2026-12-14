// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-fetch, effecttsgo/process-env-in-effect -- Live developer check: Docker, the built server CLI, a local TLS proxy and the Cloudflare API.
import * as NodeChildProcess from "node:child_process";
import * as NodeDnsPromises from "node:dns/promises";
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodeHttps from "node:https";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeTls from "node:tls";
import * as NodeURL from "node:url";

import * as NodeCryptoLayer from "@effect/platform-node/NodeCrypto";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import {
  expect,
  expectRelayGuardsOwner,
  field,
  freePort,
  makeRelayRequests,
  parseJson,
  prepare,
  promise,
  startComposeStack,
  startFakeApns,
  toJson,
} from "./owner-mode-smoke.ts";

const USAGE = `LIVE check of per-computer Cloudflare tunnels against your real Cloudflare zone.
The relay runs in Docker on this machine with your RELAY_CLOUDFLARE_* settings and the address prefix
"gstest"; a throwaway server links fully, its tunnel must become reachable from the internet, and
unlinking must remove the tunnel and its DNS record. Leftovers are removed at the end either way.

  node scripts/owner-mode-tunnel-live.ts --cloudflare-env <file> [--cli <bin.mjs>] [--hold <minutes>]
      <file> holds RELAY_CLOUDFLARE_ACCOUNT_ID, RELAY_CLOUDFLARE_API_TOKEN, RELAY_CLOUDFLARE_ZONE_ID
      and RELAY_MANAGED_ENDPOINT_BASE_DOMAIN. --hold keeps the tunnel up that long for a manual check.`;

const PREFIX = "gstest";

const RELAY_DIR = NodePath.resolve(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), "..");
const REPO_DIR = NodePath.resolve(RELAY_DIR, "../..");
const SERVER_DIR = NodePath.join(REPO_DIR, "apps/server");
const CLI_TIMEOUT_MS = 180_000;
const SERVER_WAIT = "3 minutes";

interface CliResult {
  readonly code: number | null;
  readonly stdout: string;
  /** Both streams, for failure details and the check that no secret was printed. */
  readonly output: string;
  /** What a person running the command reads: its answer, plus its logs only when it failed. */
  readonly shown: string;
}

const withoutNodeNoise = (text: string) =>
  text
    .split("\n")
    .filter((line) => !/ExperimentalWarning|--trace-warnings|SQLite checkpoint worker/u.test(line))
    .join("\n")
    .trim();

/** Drops the server's own log entries, each a timestamped line with indented details, from a command's answer. */
const withoutLogEntries = (text: string) =>
  withoutNodeNoise(text.replace(/^\[\d\d:\d\d:\d\d\.\d+\] .*\n(?:[ \t}\]].*\n)*/gmu, ""));

const capture = (
  step: string,
  command: string,
  args: ReadonlyArray<string>,
  options: { readonly cwd: string; readonly env: Record<string, string> },
) =>
  promise(
    step,
    () =>
      new Promise<CliResult>((resolve, reject) => {
        const child = NodeChildProcess.spawn(command, args, {
          ...options,
          stdio: ["ignore", "pipe", "pipe"],
          timeout: CLI_TIMEOUT_MS,
        });
        let stdout = "";
        let output = "";
        child.stdout.on("data", (chunk: Buffer) => {
          stdout += chunk.toString("utf8");
          output += chunk.toString("utf8");
        });
        child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString("utf8")));
        child.once("error", reject);
        child.once("exit", (code) =>
          resolve({
            code,
            stdout,
            output: withoutNodeNoise(output),
            shown: withoutLogEntries(code === 0 ? stdout : output),
          }),
        );
      }),
  );

const flag = (name: string) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};

/** Terminates TLS for the relay's loopback port, as the proxy in front of a deployed relay does. */
const startTlsProxy = Effect.fn("e2e.startTlsProxy")(function* (input: {
  readonly dir: string;
  readonly port: number;
  readonly relayPort: number;
}) {
  const server = NodeHttps.createServer(
    {
      key: NodeFS.readFileSync(NodePath.join(input.dir, "apns-key.pem")),
      cert: NodeFS.readFileSync(NodePath.join(input.dir, "apns-cert.pem")),
    },
    (request, response) => {
      const upstream = NodeHttp.request(
        {
          host: "127.0.0.1",
          port: input.relayPort,
          method: request.method,
          path: request.url,
          headers: request.headers,
        },
        (answer) => {
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
        },
      );
      upstream.once("error", () => response.writeHead(502).end());
      request.pipe(upstream);
    },
  );
  yield* Effect.acquireRelease(
    promise(
      "start the TLS proxy",
      () =>
        new Promise<void>((resolve, reject) => {
          server.once("error", reject);
          server.listen(input.port, "127.0.0.1", () => resolve());
        }),
    ),
    () =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            server.closeAllConnections();
            server.close(() => resolve());
          }),
      ),
  );
});

const main = Effect.gen(function* () {
  if (process.argv.includes("--help")) return yield* Console.log(USAGE);
  // Outside the repository, so no key, token or server state can be committed.
  const dir = yield* Effect.acquireRelease(
    Effect.sync(() => NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "gs-connect-e2e-"))),
    (created) => Effect.sync(() => NodeFS.rmSync(created, { recursive: true, force: true })),
  );
  const relayPort = yield* freePort("pick a port for the relay");
  const proxyPort = yield* freePort("pick a port for the TLS proxy");
  const publicOrigin = `https://localhost:${proxyPort}`;
  const prepared = yield* prepare({
    dir,
    apnsHost: "host.docker.internal",
    hostPorts: { relay: relayPort, postgres: yield* freePort("pick a port for Postgres") },
    publicOrigin,
  });
  const certPath = NodePath.join(dir, "apns-cert.pem");
  // The phone role in this process dials the proxy too, so it must trust the throwaway certificate.
  NodeTls.setDefaultCACertificates([
    ...NodeTls.getCACertificates("default"),
    NodeFS.readFileSync(certPath, "utf8"),
  ]);

  // The server and CLI see no inherited T3CODE_* or VITE_* setting and never the real home directory.
  const home = NodePath.join(dir, "home");
  const project = NodePath.join(dir, "project");
  NodeFS.mkdirSync(home);
  NodeFS.mkdirSync(project);
  const hostEnv = yield* HostProcess.Environment;
  const cliEnv = {
    HOME: home,
    PATH: hostEnv.PATH ?? "",
    // A login zsh with no dotfiles waits on its first-run prompt.
    SHELL: "/bin/sh",
    T3CODE_RELAY_URL: publicOrigin,
    NODE_EXTRA_CA_CERTS: certPath,
  };
  const builtCli = flag("--cli");
  if (builtCli === undefined) {
    yield* Console.log("Building the server CLI (vp pack in apps/server)");
    const build = yield* capture("build the server CLI", "vp", ["pack"], {
      cwd: SERVER_DIR,
      env: Object.fromEntries(
        Object.entries(hostEnv).flatMap(([name, value]) =>
          value === undefined || /^(?:T3CODE_|VITE_)/u.test(name) ? [] : [[name, value]],
        ),
      ),
    });
    yield* expect("build the server CLI", build.code === 0, build.output.slice(-2_000));
  }
  const cliPath = NodePath.resolve(builtCli ?? NodePath.join(SERVER_DIR, "dist/bin.mjs"));
  const gs = Effect.fn("e2e.gs")(function* (
    baseDir: string,
    args: ReadonlyArray<string>,
    options: { readonly ownerToken?: string; readonly relayUrl?: string } = {},
  ) {
    const step = `gs ${args.join(" ")}`;
    const result = yield* capture(
      step,
      process.execPath,
      [cliPath, ...args, "--base-dir", baseDir],
      {
        cwd: project,
        env: {
          ...cliEnv,
          ...(options.ownerToken ? { GRADESPACE_CONNECT_OWNER_TOKEN: options.ownerToken } : {}),
          ...(options.relayUrl ? { T3CODE_RELAY_URL: options.relayUrl } : {}),
        },
      },
    );
    yield* Console.log(`$ ${step}  (exit ${result.code})\n${result.shown}`);
    yield* expect(
      step,
      [prepared.state.ownerToken, options.ownerToken].every(
        (token) => token === undefined || !result.output.includes(token),
      ),
      "the command printed the owner token",
    );
    return result;
  });
  const status = Effect.fn("e2e.status")(function* (baseDir: string) {
    const { stdout } = yield* gs(baseDir, ["connect", "status", "--json"]);
    return parseJson(stdout.slice(Math.max(0, stdout.search(/^\{/mu))));
  });

  /** Runs `gs serve` until the scope closes, and waits for lines in its log. */
  const serve = Effect.fn("e2e.serve")(function* (baseDir: string) {
    const port = yield* freePort("pick a port for the server");
    const chunks = yield* Queue.unbounded<string>();
    let log = "";
    const child = yield* Effect.acquireRelease(
      Effect.sync(() =>
        NodeChildProcess.spawn(
          process.execPath,
          [cliPath, "serve", "--base-dir", baseDir, "--port", String(port)],
          { cwd: project, env: cliEnv, stdio: ["ignore", "pipe", "pipe"] },
        ),
      ),
      (started) =>
        Effect.promise(
          () =>
            new Promise<void>((resolve) => {
              if (started.exitCode !== null) return resolve();
              started.once("exit", () => resolve());
              started.kill("SIGTERM");
            }),
        ),
    );
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk: Buffer) => {
        log += chunk.toString("utf8");
        Queue.offerUnsafe(chunks, "");
      });
    }
    child.once("exit", () => Queue.offerUnsafe(chunks, ""));
    yield* Console.log(`$ gs serve --port ${port}  (pid ${child.pid})`);
    const waitForLog = Effect.fn("e2e.waitForLog")(function* (step: string, message: string) {
      // A log line's details follow it, indented.
      const entry = () => {
        const lines = withoutNodeNoise(log).split("\n");
        const at = lines.findIndex((line) => line.includes(message));
        const details = lines.slice(at + 1).findIndex((line) => !/^[\s}]/u.test(line));
        return at === -1 ? null : lines.slice(at, details === -1 ? undefined : at + 1 + details);
      };
      yield* Effect.suspend(() => (entry() === null ? Queue.take(chunks) : Effect.void)).pipe(
        Effect.repeat({ until: () => entry() !== null || child.exitCode !== null }),
        Effect.timeoutOrElse({ duration: SERVER_WAIT, orElse: () => Effect.void }),
      );
      const found = entry();
      yield* expect(step, found !== null, `server log:\n${withoutNodeNoise(log).slice(-3_000)}`);
      yield* Console.log((found ?? []).join("\n"));
    });
    return { waitForLog };
  });

  const cfFile = flag("--cloudflare-env");
  yield* expect("--cloudflare-env given", cfFile !== undefined, USAGE);
  const cf = Object.fromEntries(
    NodeFS.readFileSync(cfFile!, "utf8")
      .split("\n")
      .flatMap((line) => {
        const at = line.indexOf("=");
        return at > 0 && !line.startsWith("#")
          ? [[line.slice(0, at).trim(), line.slice(at + 1).trim()]]
          : [];
      }),
  ) as Record<string, string>;
  const cfApi = (path: string, init?: RequestInit) =>
    promise(`cloudflare ${path.split("?")[0]}`, async () => {
      const answer = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${cf.RELAY_CLOUDFLARE_API_TOKEN}`,
          "content-type": "application/json",
        },
      });
      return (await answer.json()) as { success: boolean; result: Array<Record<string, unknown>> };
    });
  const testRecords = () =>
    cfApi(
      `/zones/${cf.RELAY_CLOUDFLARE_ZONE_ID}/dns_records?per_page=100&name.startswith=${PREFIX}-`,
    ).pipe(Effect.map((j) => j.result.filter((r) => String(r.name).startsWith(`${PREFIX}-`))));
  const liveTunnels = () =>
    cfApi(
      `/accounts/${cf.RELAY_CLOUDFLARE_ACCOUNT_ID}/cfd_tunnel?is_deleted=false&per_page=100`,
    ).pipe(Effect.map((j) => j.result.map((t) => ({ id: String(t.id), name: String(t.name) }))));
  const tunnelsBefore = new Set((yield* liveTunnels()).map((t) => t.id));
  yield* expect(
    "no gstest DNS records left from an earlier run",
    (yield* testRecords()).length === 0,
    "remove them first",
  );
  // Whatever happens, remove what this run created in Cloudflare.
  yield* Effect.addFinalizer(() =>
    Effect.gen(function* () {
      for (const record of yield* testRecords())
        yield* cfApi(`/zones/${cf.RELAY_CLOUDFLARE_ZONE_ID}/dns_records/${record.id}`, {
          method: "DELETE",
        });
      for (const tunnel of (yield* liveTunnels()).filter((t) => !tunnelsBefore.has(t.id)))
        yield* cfApi(
          `/accounts/${cf.RELAY_CLOUDFLARE_ACCOUNT_ID}/cfd_tunnel/${tunnel.id}?cascade=true`,
          { method: "DELETE" },
        );
      yield* Console.log("Cloudflare: removed anything this run left behind");
    }).pipe(Effect.orElseSucceed(() => undefined)),
  );
  NodeFS.appendFileSync(
    NodePath.join(dir, "relay.env"),
    [
      "RELAY_CLOUDFLARE_ACCOUNT_ID",
      "RELAY_CLOUDFLARE_API_TOKEN",
      "RELAY_CLOUDFLARE_ZONE_ID",
      "RELAY_MANAGED_ENDPOINT_BASE_DOMAIN",
    ]
      .map((name) => `${name}=${cf[name] ?? ""}\n`)
      .join("") + `RELAY_MANAGED_ENDPOINT_HOST_PREFIX=${PREFIX}\n`,
  );

  yield* startFakeApns(prepared);
  yield* startComposeStack(prepared);
  yield* startTlsProxy({ dir, port: proxyPort, relayPort });
  yield* expectRelayGuardsOwner(yield* makeRelayRequests(publicOrigin));
  const capabilities = yield* promise("read relay capabilities", async () =>
    (await fetch(`${publicOrigin}/v1/gradespace/capabilities`)).json(),
  );
  yield* expect(
    "the relay offers tunnels",
    field(capabilities, "managedEndpoints") === true,
    toJson(capabilities),
  );
  yield* Console.log(`ok  relay capabilities ${toJson(capabilities)}`);

  yield* Console.log("\n--- full link with the owner token ---");
  const baseDir = NodePath.join(dir, "base");
  const linked = yield* gs(baseDir, ["connect", "link"], { ownerToken: prepared.state.ownerToken });
  yield* expect("gs connect link (full)", linked.code === 0, linked.output);
  const settings = parseJson(
    NodeFS.readFileSync(NodePath.join(baseDir, "userdata/settings.json"), "utf8"),
  );
  yield* expect(
    "device approval turned on",
    field(settings, "requireConnectDeviceApproval") === true,
    toJson(settings),
  );
  yield* Console.log("ok  linked; device approval is on");
  yield* gs(baseDir, ["project", "add", project]);
  const server = yield* serve(baseDir);
  yield* server.waitForLog(
    "the server links on startup",
    "T3 Connect desired link reconciled on startup",
  );

  yield* Console.log("\n--- tunnel ---");
  // Like `gs connect link`, check right away. A lookup this early can leave a cached "not
  // found" on this Mac; the server must still report the tunnel reachable.
  let pending: ReadonlyArray<Record<string, unknown>> = [];
  for (let attempt = 0; attempt < 36 && pending.length === 0; attempt++) {
    pending = yield* testRecords();
    if (pending.length === 0) yield* Effect.sleep("1 second");
  }
  yield* expect(
    "the relay published a gstest DNS record",
    pending.length === 1,
    toJson(pending.map((r) => r.name)),
  );
  const early = yield* Effect.promise(() =>
    NodeDnsPromises.lookup(String(pending[0]!.name)).then(
      () => "resolved",
      (error: NodeJS.ErrnoException) => error.code ?? "failed",
    ),
  );
  yield* Console.log(`..  first local lookup: ${early}`);
  let reach: unknown = null;
  for (let attempt = 0; attempt < 36; attempt++) {
    const st = yield* status(baseDir);
    reach = field(st, "reachability");
    if (field(reach, "status") === "reachable") break;
    yield* Effect.sleep("5 seconds");
  }
  yield* expect(
    "the server reports its tunnel reachable",
    field(reach, "status") === "reachable",
    toJson(reach),
  );
  const records = yield* testRecords();
  yield* expect(
    "one gstest DNS record exists",
    records.length === 1,
    toJson(records.map((r) => r.name)),
  );
  const host = String(records[0]!.name);
  yield* expect(
    "address is gstest-<16 hex>",
    new RegExp(`^${PREFIX}-[0-9a-f]{16}\\.`).test(host),
    host,
  );
  const newTunnels = (yield* liveTunnels()).filter((t) => !tunnelsBefore.has(t.id));
  yield* expect("one new tunnel exists", newTunnels.length === 1, toJson(newTunnels));
  yield* Console.log(`ok  ${host} reachable (${toJson(reach)}), tunnel ${newTunnels[0]!.name}`);
  // Other devices cache a "not found" too, so ask the homelab only once public DNS has the name.
  let resolved = false;
  for (let attempt = 0; attempt < 36 && !resolved; attempt++) {
    const answer = yield* promise("resolve via public DNS", async () =>
      (
        await fetch(`https://cloudflare-dns.com/dns-query?name=${host}&type=A`, {
          headers: { accept: "application/dns-json" },
        })
      ).json(),
    );
    resolved = Array.isArray(field(answer, "Answer"));
    if (!resolved) yield* Effect.sleep("5 seconds");
  }
  yield* expect("public DNS resolves the address", resolved, host);
  const fromHomelab = yield* capture(
    "fetch the address from the homelab",
    "ssh",
    [
      "homelab",
      `curl -s -o /dev/null -w '%{http_code}' --max-time 20 https://${host}/.well-known/t3/environment`,
    ],
    {
      cwd: dir,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        SSH_AUTH_SOCK: process.env.SSH_AUTH_SOCK ?? "",
      },
    },
  );
  // The CLI build serves no web bundle, so / answers 503 from the server itself; the API proves the path.
  yield* expect(
    "the homelab reaches the computer through the tunnel",
    fromHomelab.stdout.trim() === "200",
    fromHomelab.output,
  );
  yield* Console.log(
    `ok  homelab (another network) got HTTP 200 from https://${host}/.well-known/t3/environment`,
  );
  const hold = Number(flag("--hold") ?? "0");
  if (hold > 0) {
    yield* Console.log(
      `HOLD  open https://${host}/.well-known/t3/environment on your phone (mobile data, Tailscale off) - ${hold} min`,
    );
    NodeFS.writeFileSync(
      NodePath.join(NodeOS.homedir(), ".config/gradespace-connect/live-test-host"),
      host,
    );
    yield* Effect.sleep(`${hold} minutes`);
  }

  yield* Console.log("\n--- unlink ---");
  const unlinked = yield* gs(baseDir, ["connect", "unlink"]);
  yield* expect("gs connect unlink", unlinked.code === 0, unlinked.output);
  let gone = false;
  for (let attempt = 0; attempt < 24 && !gone; attempt++) {
    const recordsLeft = yield* testRecords();
    const tunnelsLeft = (yield* liveTunnels()).filter((t) => !tunnelsBefore.has(t.id));
    gone = recordsLeft.length === 0 && tunnelsLeft.length === 0;
    if (!gone) yield* Effect.sleep("5 seconds");
  }
  yield* expect(
    "unlinking removed the tunnel and its DNS record",
    gone,
    "still in Cloudflare after 2 minutes",
  );
  yield* Console.log(
    "PASS  full link made a reachable gstest tunnel, and unlink removed it from Cloudflare",
  );
}).pipe(
  Effect.scoped,
  Effect.provide(Layer.merge(NodeCryptoLayer.layerSignature, FetchHttpClient.layer)),
);

if (import.meta.main) NodeRuntime.runMain(main);
