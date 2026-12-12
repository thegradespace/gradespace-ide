import {
  createCloudAccountService,
  createOwnerCredential,
  createOwnerRelayTunnels,
  ManagedRelay,
  type CloudAccountSource,
  type OwnerCredentialStatus,
} from "@t3tools/client-runtime/relay";
import {
  reportAtomCommandResult,
  runAtomCommand,
  settleAsyncResult,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { parseOwnerToken } from "@t3tools/shared/relayAuth";
import * as Effect from "effect/Effect";
import { useSyncExternalStore } from "react";

import { environmentCatalog } from "../connection/catalog";
import { runtime } from "../lib/runtime";
import { appAtomRegistry } from "../rpc/atomRegistry";
import {
  activateManagedRelayAuthentication,
  deactivateManagedRelayAuthentication,
} from "./managedRelaySession";
import {
  hasCloudPublicConfig,
  resolveCloudPublicConfig,
  resolveConnectAuthMode,
} from "./publicConfig";

const RELAY_TUNNELS_STORAGE_KEY = "gradespace.connect.relay-tunnels";

const bridge = () => (typeof window === "undefined" ? undefined : window.desktopBridge);

const credential = createOwnerCredential({
  read: async () => (await bridge()?.getConnectOwnerToken?.()) ?? null,
  write: async (token) => {
    const save = bridge()?.setConnectOwnerToken;
    if (!save) throw new Error("This app cannot keep a Gradespace Connect owner token.");
    await save(token);
  },
  remove: async () => {
    await bridge()?.removeConnectOwnerToken?.();
  },
});

interface OwnerAccountSource extends CloudAccountSource {
  readonly readToken: () => Promise<string | null>;
}

const ownerAccountSource: OwnerAccountSource = {
  addListener: credential.addListener,
  readToken: credential.readToken,
};

async function cleanUpOwnerAccount(): Promise<void> {
  const [removal, tokenReset] = await Promise.all([
    runAtomCommand(appAtomRegistry, environmentCatalog.removeRelayEnvironments, undefined, {
      reportFailure: false,
      reportDefect: false,
    }),
    settleAsyncResult(() =>
      runtime.runPromiseExit(
        ManagedRelay.ManagedRelayClient.pipe(Effect.flatMap((client) => client.resetTokenCache)),
      ),
    ),
  ]);
  reportAtomCommandResult(tokenReset, { label: "owner account cleanup" });
  if (removal._tag !== "Success") throw squashAtomCommandFailure(removal);
}

const ownerAccountService = createCloudAccountService<OwnerAccountSource>({
  deactivate: deactivateManagedRelayAuthentication,
  detach: deactivateManagedRelayAuthentication,
  cleanUp: cleanUpOwnerAccount,
  activate: ({ source, accountId }) =>
    activateManagedRelayAuthentication(accountId, source.readToken),
});

function readTunnelsAnswer(): string | null {
  try {
    return window.localStorage.getItem(RELAY_TUNNELS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeTunnelsAnswer(value: string): void {
  try {
    window.localStorage.setItem(RELAY_TUNNELS_STORAGE_KEY, value);
  } catch {
    // Only a startup hint: without it the first launch offline lists no computers.
  }
}

let started = false;
let tunnelsOffered = false;
const tunnelListeners = new Set<() => void>();

/**
 * Desktop builds without accounts: a pasted owner token lists this owner's computers and opens
 * them through their tunnels. Alerts stay on the phone, so a relay without tunnels needs nothing.
 */
export function startOwnerAccount(): void {
  const relayUrl = resolveCloudPublicConfig().relayUrl;
  if (started || relayUrl === null || resolveConnectAuthMode() !== "owner") return;
  started = true;
  void settlePromise(credential.load).then((result) =>
    reportAtomCommandResult(result, { label: "owner token load" }),
  );
  const tunnels = createOwnerRelayTunnels({
    relayUrl,
    fetch: (input, init) => globalThis.fetch(input, init),
    storage: {
      read: async () => readTunnelsAnswer(),
      write: async (value) => writeTunnelsAnswer(value),
    },
  });
  let detach: (() => void) | null = null;
  const sync = () => {
    if (tunnelsOffered !== tunnels.get()) {
      tunnelsOffered = tunnels.get();
      for (const listener of tunnelListeners) listener();
    }
    if (tunnels.get()) {
      detach ??= ownerAccountService.attach(ownerAccountSource);
    } else if (detach) {
      detach();
      detach = null;
    }
  };
  tunnels.subscribe(sync);
  void settlePromise(tunnels.load).then((result) => {
    sync();
    reportAtomCommandResult(result, { label: "owner relay tunnels check" });
  });
}

const subscribeOwnerCredential = (onChange: () => void) => credential.addListener(onChange);

export function useOwnerCredentialStatus(): OwnerCredentialStatus {
  return useSyncExternalStore(subscribeOwnerCredential, credential.getStatus, () => "loading");
}

const subscribeTunnels = (onChange: () => void) => {
  tunnelListeners.add(onChange);
  return () => {
    tunnelListeners.delete(onChange);
  };
};

/**
 * Whether this app can list the account's computers: a signed-in Clerk build, or an owner build
 * with a saved token on a relay that gives each computer its own tunnel.
 */
export function useConnectListAvailable(): boolean {
  const status = useOwnerCredentialStatus();
  const offered = useSyncExternalStore(
    subscribeTunnels,
    () => tunnelsOffered,
    () => false,
  );
  if (hasCloudPublicConfig()) return true;
  return resolveConnectAuthMode() === "owner" && status === "stored" && offered;
}

export type SaveOwnerTokenResult = "saved" | "invalid" | "rejected" | "unreachable";

const OWNER_TOKEN_CHECK_TIMEOUT_MS = 10_000;

/** Asks the relay before saving, so a mistyped token never looks connected. */
async function relayAcceptsOwnerToken(token: string): Promise<boolean | null> {
  const relayUrl = resolveCloudPublicConfig().relayUrl;
  if (relayUrl === null) return null;
  try {
    const response = await globalThis.fetch(`${relayUrl.replace(/\/$/u, "")}/v1/environments`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(OWNER_TOKEN_CHECK_TIMEOUT_MS),
    });
    if (response.status === 401 || response.status === 403) return false;
    return response.ok ? true : null;
  } catch {
    return null;
  }
}

export async function saveOwnerToken(input: string): Promise<SaveOwnerTokenResult> {
  const token = parseOwnerToken(input);
  if (token === null) return "invalid";
  const accepted = await relayAcceptsOwnerToken(token);
  if (accepted === false) return "rejected";
  if (accepted === null) return "unreachable";
  await credential.save(token);
  return "saved";
}

export const removeOwnerToken = (): Promise<void> => credential.remove();
