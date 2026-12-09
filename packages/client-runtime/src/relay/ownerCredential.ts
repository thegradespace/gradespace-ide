import { RELAY_CAPABILITIES_PATH, relayOffersManagedEndpoints } from "@t3tools/shared/relayAuth";

import type { CloudAccountSource } from "./cloudAccountService.ts";

/** Names the owner account on this device only; the relay keys its data by its own owner ID. */
export const OWNER_ACCOUNT_ID = "owner";

export interface OwnerCredentialStorage {
  readonly read: () => Promise<string | null>;
  readonly write: (token: string) => Promise<void>;
  readonly remove: () => Promise<void>;
}

export type OwnerCredentialStatus = "loading" | "missing" | "stored";

/**
 * The owner token of a relay that runs without Clerk, as an account source: a stored token is
 * a signed-in owner. The status is "loading" until storage has been read.
 */
export interface OwnerCredential extends CloudAccountSource {
  readonly load: () => Promise<void>;
  readonly readToken: () => Promise<string | null>;
  readonly save: (token: string) => Promise<void>;
  readonly remove: () => Promise<void>;
  readonly getStatus: () => OwnerCredentialStatus;
}

export function createOwnerCredential(storage: OwnerCredentialStorage): OwnerCredential {
  let token: string | null | undefined;
  let loading: Promise<void> | null = null;
  const listeners = new Set<Parameters<CloudAccountSource["addListener"]>[0]>();

  const resources = () => ({
    user: token === undefined ? undefined : token === null ? null : { id: OWNER_ACCOUNT_ID },
  });
  const set = (next: string | null) => {
    token = next;
    for (const listener of listeners) listener(resources());
  };

  return {
    addListener(listener) {
      listeners.add(listener);
      listener(resources());
      return () => {
        listeners.delete(listener);
      };
    },
    load() {
      // A failed read is not a missing token: reporting one would drop this device's registration.
      loading ??= storage.read().then(
        (stored) => {
          if (token === undefined) set(stored);
        },
        (error: unknown) => {
          loading = null;
          throw error;
        },
      );
      return loading;
    },
    readToken: async () => token ?? null,
    save: async (next) => {
      await storage.write(next);
      set(next);
    },
    remove: async () => {
      await storage.remove();
      set(null);
    },
    getStatus: () => (token === undefined ? "loading" : token === null ? "missing" : "stored"),
  };
}

export interface OwnerRelayTunnelsStorage {
  readonly read: () => Promise<string | null>;
  readonly write: (value: string) => Promise<void>;
}

export interface OwnerRelayTunnels {
  readonly get: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  /** Settles with the answer in use: the relay's, or the saved one when the relay cannot say. */
  readonly load: () => Promise<boolean>;
}

const CAPABILITIES_TIMEOUT_MS = 10_000;

/**
 * Whether an owner relay gives each linked computer its own tunnel, so this device can list
 * and reach them through it. Starts from the last answer saved here, so a launch without a
 * network keeps remote access, then asks the relay once.
 */
export function createOwnerRelayTunnels(input: {
  readonly relayUrl: string;
  readonly fetch: typeof globalThis.fetch;
  readonly storage: OwnerRelayTunnelsStorage;
}): OwnerRelayTunnels {
  let offered = false;
  let loading: Promise<boolean> | null = null;
  const listeners = new Set<() => void>();
  const set = (next: boolean) => {
    if (next === offered) return;
    offered = next;
    for (const listener of listeners) listener();
  };
  const ask = async (): Promise<boolean | null> => {
    try {
      const response = await input.fetch(
        `${input.relayUrl.replace(/\/$/u, "")}${RELAY_CAPABILITIES_PATH}`,
        { signal: AbortSignal.timeout(CAPABILITIES_TIMEOUT_MS) },
      );
      // An older relay has no such route: it offers alerts only.
      if (response.status === 404) return false;
      return response.ok ? relayOffersManagedEndpoints(await response.json()) : null;
    } catch {
      return null;
    }
  };
  return {
    get: () => offered,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load() {
      loading ??= (async () => {
        set((await input.storage.read().catch(() => null)) === "1");
        const answer = await ask();
        if (answer !== null) {
          set(answer);
          await input.storage.write(answer ? "1" : "0").catch(() => undefined);
        }
        return offered;
      })();
      return loading;
    },
  };
}
