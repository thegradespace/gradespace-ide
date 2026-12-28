import { describe, expect, it } from "vite-plus/test";

import { type CloudAccountSource, createCloudAccountService } from "./cloudAccountService.ts";
import {
  createOwnerCredential,
  createOwnerRelayTunnels,
  OWNER_ACCOUNT_ID,
} from "./ownerCredential.ts";

type Emit = (
  user: { readonly id: string } | null | undefined,
  clientId?: string,
  signedInSessions?: ReadonlyArray<unknown>,
) => void;

function makeSource() {
  let listener: Parameters<CloudAccountSource["addListener"]>[0] | null = null;
  const source: CloudAccountSource = {
    addListener: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
  };
  const emit: Emit = (user, clientId = "client_1", signedInSessions = []) =>
    listener?.({ user, client: { id: clientId, signedInSessions } });
  return { source, emit, isSubscribed: () => listener !== null };
}

function makeService() {
  const log: string[] = [];
  const activated: Array<PromiseWithResolvers<void>> = [];
  const cleanedUp: Array<PromiseWithResolvers<void>> = [];
  const gates = new Map<
    string,
    { readonly started: PromiseWithResolvers<void>; readonly release: PromiseWithResolvers<void> }
  >();
  const service = createCloudAccountService<CloudAccountSource>({
    deactivate: () => log.push("deactivate"),
    detach: () => log.push("detach"),
    onSignOutTransition: () => log.push("signOutTransition"),
    cleanUp: async ({ accountId, wasActive }) => {
      log.push(`cleanUp:${accountId}:${wasActive}`);
      cleanedUp.shift()?.resolve();
    },
    prepare: async ({ accountId }) => {
      log.push(`prepare:${accountId}`);
      const gate = gates.get(accountId);
      gate?.started.resolve();
      await gate?.release.promise;
    },
    activate: ({ accountId, isAccountTransition }) => {
      log.push(`activate:${accountId}:${isAccountTransition}`);
      activated.shift()?.resolve();
    },
  });
  const nextActivation = () => {
    const deferred = Promise.withResolvers<void>();
    activated.push(deferred);
    return deferred.promise;
  };
  const nextCleanUp = () => {
    const deferred = Promise.withResolvers<void>();
    cleanedUp.push(deferred);
    return deferred.promise;
  };
  const gate = (accountId: string) => {
    const deferred = {
      started: Promise.withResolvers<void>(),
      release: Promise.withResolvers<void>(),
    };
    gates.set(accountId, deferred);
    return deferred;
  };
  return { service, log, nextActivation, nextCleanUp, gate };
}

describe("createCloudAccountService", () => {
  it("activates once per account however often Clerk emits", async () => {
    const { service, log, nextActivation } = makeService();
    const { source, emit } = makeSource();
    service.attach(source);

    emit(undefined);
    expect(service.getState()).toEqual({ _tag: "Unobserved" });
    const activation = nextActivation();
    emit({ id: "a" });
    emit({ id: "a" });
    expect(service.getState()).toEqual({ _tag: "Activating", accountId: "a" });
    await activation;

    expect(service.getState()).toEqual({ _tag: "Active", accountId: "a" });
    expect(log).toEqual(["prepare:a", "activate:a:false"]);
  });

  it("drops credentials synchronously and cleans up before activating the next account", async () => {
    const { service, log, nextActivation } = makeService();
    const { source, emit } = makeSource();
    service.attach(source);
    const first = nextActivation();
    emit({ id: "a" });
    await first;
    log.length = 0;

    const second = nextActivation();
    emit({ id: "b" });
    expect(log).toEqual(["deactivate"]);
    await second;

    expect(log).toEqual(["deactivate", "cleanUp:a:true", "prepare:b", "activate:b:true"]);
  });

  it("cleans up on sign-out, including a signed-out first observation", async () => {
    const { service, log, nextActivation, nextCleanUp } = makeService();
    const { source, emit } = makeSource();
    service.attach(source);

    const initialCleanUp = nextCleanUp();
    emit(null);
    await initialCleanUp;
    expect(log).toEqual(["deactivate", "cleanUp:null:false"]);

    const activation = nextActivation();
    emit({ id: "a" });
    await activation;
    log.length = 0;

    const cleanUp = nextCleanUp();
    emit(null);
    await cleanUp;
    expect(service.getState()).toEqual({ _tag: "SignedOut" });
    expect(log).toEqual(["signOutTransition", "deactivate", "cleanUp:a:true"]);
  });

  it("waits for Clerk's API to confirm a signed-out launch before cleaning up", async () => {
    const { service, log, nextActivation, nextCleanUp } = makeService();
    const { source, emit } = makeSource();
    service.attach(source);

    // Offline: an id-less client, the placeholder built from the session cookie,
    // or the placeholder Expo's empty resource cache loads.
    emit(null, "");
    emit(null, "client_init");
    emit(null, "client_DUMMY_ID");
    // Back online: the real client, before its session is selected.
    emit(null, "client_1", [{}]);
    expect(service.getState()).toEqual({ _tag: "Unobserved" });
    expect(log).toEqual([]);

    const cleanUp = nextCleanUp();
    emit(null);
    await cleanUp;
    expect(log).toEqual(["deactivate", "cleanUp:null:false"]);

    const activation = nextActivation();
    emit({ id: "a" });
    await activation;
    log.length = 0;
    const signOut = nextCleanUp();
    emit(null, "client_init");
    await signOut;
    expect(log).toEqual(["signOutTransition", "deactivate", "cleanUp:a:true"]);
  });

  it("never activates an account that signed out while it was activating", async () => {
    const { service, log, nextCleanUp, gate } = makeService();
    const { source, emit } = makeSource();
    service.attach(source);
    const prepared = gate("a");
    emit({ id: "a" });
    await prepared.started.promise;
    const cleanUp = nextCleanUp();
    emit(null);
    prepared.release.resolve();
    await cleanUp;

    expect(service.getState()).toEqual({ _tag: "SignedOut" });
    expect(log).toEqual(["prepare:a", "signOutTransition", "deactivate", "cleanUp:a:false"]);
  });

  it("retries a rejected activation on the next emission for the same account", async () => {
    const log: string[] = [];
    const failed = Promise.withResolvers<void>();
    const activated = Promise.withResolvers<void>();
    let attempts = 0;
    const service = createCloudAccountService<CloudAccountSource>({
      deactivate: () => log.push("deactivate"),
      detach: () => log.push("detach"),
      cleanUp: async ({ accountId, wasActive }) => {
        log.push(`cleanUp:${accountId}:${wasActive}`);
      },
      prepare: async ({ accountId }) => {
        attempts += 1;
        log.push(`prepare:${accountId}`);
        if (attempts === 1) {
          // Queued before the rejection, so the service's catch runs before
          // the test's `await failed.promise` continuation.
          queueMicrotask(failed.resolve);
          throw new Error("restore failed");
        }
      },
      activate: ({ accountId, isAccountTransition }) => {
        log.push(`activate:${accountId}:${isAccountTransition}`);
        activated.resolve();
      },
    });
    const { source, emit } = makeSource();
    service.attach(source);
    emit(null);
    emit({ id: "a" });
    await failed.promise;
    expect(service.getState()).toMatchObject({ _tag: "Failed", accountId: "a" });

    emit({ id: "a" });
    await activated.promise;

    expect(service.getState()).toEqual({ _tag: "Active", accountId: "a" });
    expect(log).toEqual([
      "deactivate",
      "cleanUp:null:false",
      "prepare:a",
      "prepare:a",
      "activate:a:true",
    ]);
  });

  it("releases credentials and stops observing when detached", async () => {
    const { service, log, nextActivation } = makeService();
    const { source, emit, isSubscribed } = makeSource();
    const detach = service.attach(source);
    const activation = nextActivation();
    emit({ id: "a" });
    await activation;

    detach();
    expect(isSubscribed()).toBe(false);
    expect(service.getState()).toEqual({ _tag: "Unobserved" });
    expect(log).toEqual(["prepare:a", "activate:a:false", "detach"]);
  });
});

describe("createOwnerCredential", () => {
  function makeStorage(initial: string | null) {
    const state = { token: initial, failReads: 0 };
    const credential = createOwnerCredential({
      read: async () => {
        if (state.failReads > 0) {
          state.failReads -= 1;
          throw new Error("Keychain locked.");
        }
        return state.token;
      },
      write: async (token) => {
        state.token = token;
      },
      remove: async () => {
        state.token = null;
      },
    });
    return { state, credential };
  }

  it("signs the owner in from a stored or saved token and out when it is removed", async () => {
    const { service, log, nextActivation, nextCleanUp } = makeService();
    const { state, credential } = makeStorage("stored-token");
    service.attach(credential);
    expect(credential.getStatus()).toBe("loading");
    expect(service.getState()).toEqual({ _tag: "Unobserved" });

    const loaded = nextActivation();
    await credential.load();
    await loaded;
    expect(service.getState()).toEqual({ _tag: "Active", accountId: OWNER_ACCOUNT_ID });
    expect(await credential.readToken()).toBe("stored-token");

    const removed = nextCleanUp();
    await credential.remove();
    await removed;
    expect(state.token).toBeNull();
    expect(credential.getStatus()).toBe("missing");
    expect(await credential.readToken()).toBeNull();

    const saved = nextActivation();
    await credential.save("pasted-token");
    await saved;
    expect(credential.getStatus()).toBe("stored");
    expect(await credential.readToken()).toBe("pasted-token");
    expect(log).toEqual([
      "prepare:owner",
      "activate:owner:false",
      "signOutTransition",
      "deactivate",
      "cleanUp:owner:true",
      "prepare:owner",
      "activate:owner:true",
    ]);
  });

  it("stays unobserved when storage cannot be read, then loads on the next try", async () => {
    const { service, log, nextActivation } = makeService();
    const { state, credential } = makeStorage("stored-token");
    state.failReads = 1;
    service.attach(credential);

    await expect(credential.load()).rejects.toThrow("Keychain locked.");
    expect(credential.getStatus()).toBe("loading");
    expect(service.getState()).toEqual({ _tag: "Unobserved" });
    expect(log).toEqual([]);

    const loaded = nextActivation();
    await credential.load();
    await loaded;
    expect(service.getState()).toEqual({ _tag: "Active", accountId: OWNER_ACCOUNT_ID });
  });
});

describe("createOwnerRelayTunnels", () => {
  const relayUrl = "https://relay.example.test/";
  const run = async (input: {
    readonly saved: string | null;
    readonly relay: { readonly status: number; readonly body?: unknown } | "unreachable";
  }) => {
    const asked: Array<string> = [];
    const written: Array<string> = [];
    const tunnels = createOwnerRelayTunnels({
      relayUrl,
      fetch: async (url) => {
        asked.push(String(url));
        if (input.relay === "unreachable") throw new TypeError("Network request failed");
        return Response.json(input.relay.body ?? {}, { status: input.relay.status });
      },
      storage: {
        read: async () => input.saved,
        write: async (value) => void written.push(value),
      },
    });
    const offered = await tunnels.load();
    return { offered, current: tunnels.get(), asked, written };
  };

  it.each([
    {
      label: "says yes",
      saved: null,
      relay: { status: 200, body: { managedEndpoints: true } },
      offered: true,
      written: ["1"],
    },
    {
      label: "says no",
      saved: "1",
      relay: { status: 200, body: { managedEndpoints: false } },
      offered: false,
      written: ["0"],
    },
    {
      label: "is an older relay without the route",
      saved: "1",
      relay: { status: 404 },
      offered: false,
      written: ["0"],
    },
    {
      label: "answers with something else",
      saved: null,
      relay: { status: 200, body: { managedEndpoints: "yes" } },
      offered: false,
      written: ["0"],
    },
    {
      label: "cannot be reached, keeping the saved yes",
      saved: "1",
      relay: "unreachable",
      offered: true,
      written: [],
    },
    {
      label: "cannot be reached, with nothing saved",
      saved: null,
      relay: "unreachable",
      offered: false,
      written: [],
    },
    {
      label: "fails, keeping the saved yes",
      saved: "1",
      relay: { status: 502 },
      offered: true,
      written: [],
    },
  ] as const)(
    "lists computers through the relay only when it offers tunnels: relay $label",
    async (input) => {
      const result = await run(input);
      expect(result.asked).toEqual(["https://relay.example.test/v1/gradespace/capabilities"]);
      expect(result.offered).toBe(input.offered);
      expect(result.current).toBe(input.offered);
      expect(result.written).toEqual(input.written);
    },
  );
});
