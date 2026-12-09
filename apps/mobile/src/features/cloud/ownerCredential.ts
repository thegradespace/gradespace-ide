import {
  createOwnerCredential,
  createOwnerRelayTunnels,
  type OwnerCredentialStatus,
} from "@t3tools/client-runtime/relay";
import { parseOwnerToken } from "@t3tools/shared/relayAuth";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import { runtime } from "../../lib/runtime";
import { unregisterAgentAwarenessDeviceForCurrentUser } from "../agent-awareness/remoteRegistration";
import type { RelayAccountSource } from "./cloudAccountService";

const OWNER_TOKEN_STORAGE_KEY = "gradespace.connect.owner-token";
// iOS can start the app in the background while the phone is locked; the token must load then.
const OWNER_TOKEN_STORAGE_OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

const credential = createOwnerCredential({
  read: () => SecureStore.getItemAsync(OWNER_TOKEN_STORAGE_KEY, OWNER_TOKEN_STORAGE_OPTIONS),
  write: (token) =>
    SecureStore.setItemAsync(OWNER_TOKEN_STORAGE_KEY, token, OWNER_TOKEN_STORAGE_OPTIONS),
  remove: () => SecureStore.deleteItemAsync(OWNER_TOKEN_STORAGE_KEY, OWNER_TOKEN_STORAGE_OPTIONS),
});

export const ownerAccountSource: RelayAccountSource = {
  addListener: credential.addListener,
  readToken: credential.readToken,
  managedRelay: false,
};

/** The same owner, with the relay's list of computers and connections through their tunnels. */
export const ownerTunnelAccountSource: RelayAccountSource = {
  ...ownerAccountSource,
  managedRelay: true,
};

export const loadOwnerCredential = credential.load;

const OWNER_RELAY_TUNNELS_STORAGE_KEY = "gradespace.connect.relay-tunnels";

let relayTunnels: ReturnType<typeof createOwnerRelayTunnels> | null = null;

/** Owner builds only: whether the relay offers tunnels, starting from the last answer saved here. */
export function ownerRelayTunnels(relayUrl: string) {
  relayTunnels ??= createOwnerRelayTunnels({
    relayUrl,
    fetch: (input, init) => globalThis.fetch(input, init),
    storage: {
      read: () => SecureStore.getItemAsync(OWNER_RELAY_TUNNELS_STORAGE_KEY),
      write: (value) => SecureStore.setItemAsync(OWNER_RELAY_TUNNELS_STORAGE_KEY, value),
    },
  });
  return relayTunnels;
}

const subscribeRelayTunnels = (onChange: () => void) =>
  relayTunnels?.subscribe(onChange) ?? (() => undefined);
const readRelayTunnels = () => relayTunnels?.get() ?? false;

export function useOwnerRelayTunnels(): boolean {
  return useSyncExternalStore(subscribeRelayTunnels, readRelayTunnels, () => false);
}

const subscribeOwnerCredential = (onChange: () => void) => credential.addListener(onChange);

export function useOwnerCredentialStatus(): OwnerCredentialStatus {
  return useSyncExternalStore(
    subscribeOwnerCredential,
    credential.getStatus,
    () => "loading" as const,
  );
}

/** False when the text cannot be an owner token, so nothing was saved. */
export async function saveOwnerToken(input: string): Promise<boolean> {
  const token = parseOwnerToken(input);
  if (token === null) return false;
  await credential.save(token);
  return true;
}

/** Tells the relay to forget this device while the token still works, then drops the token. */
export async function removeOwnerToken(): Promise<void> {
  const token = await credential.readToken();
  if (token !== null) {
    await runtime.runPromiseExit(unregisterAgentAwarenessDeviceForCurrentUser(async () => token));
  }
  await credential.remove();
}
