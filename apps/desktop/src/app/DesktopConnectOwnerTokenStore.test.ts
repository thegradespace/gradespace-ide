import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as ElectronSafeStorage from "../electron/ElectronSafeStorage.ts";
import * as DesktopConfig from "./DesktopConfig.ts";
import * as DesktopConnectOwnerTokenStore from "./DesktopConnectOwnerTokenStore.ts";
import * as DesktopEnvironment from "./DesktopEnvironment.ts";

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();
const PREFIX = "encrypted:";

function layerFor(baseDir: string, encryptionAvailable: boolean) {
  const layerEnvironment = DesktopEnvironment.layer({
    dirname: "/repo/apps/desktop/src",
    homeDirectory: baseDir,
    platform: "darwin",
    processArch: "arm64",
    appVersion: "1.2.3",
    appPath: "/repo",
    isPackaged: true,
    resourcesPath: "/missing/resources",
    runningUnderArm64Translation: false,
  }).pipe(
    Layer.provide(
      Layer.mergeAll(NodeServices.layer, DesktopConfig.layerTest({ T3CODE_HOME: baseDir })),
    ),
  );
  const layerSafeStorage = Layer.succeed(ElectronSafeStorage.ElectronSafeStorage, {
    isEncryptionAvailable: Effect.succeed(encryptionAvailable),
    encryptString: (value) => Effect.succeed(textEncoder.encode(`${PREFIX}${value}`)),
    decryptString: (value) => {
      const decoded = textDecoder.decode(value);
      return decoded.startsWith(PREFIX)
        ? Effect.succeed(decoded.slice(PREFIX.length))
        : Effect.fail(
            new ElectronSafeStorage.ElectronSafeStorageDecryptError({ cause: "wrong key" }),
          );
    },
    selectedStorageBackend: Effect.succeedNone,
  } satisfies ElectronSafeStorage.ElectronSafeStorage["Service"]);
  return DesktopConnectOwnerTokenStore.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(layerEnvironment, layerSafeStorage, NodeServices.layer, NodeCrypto.layer),
    ),
  );
}

const withStore = <A, E, R>(
  effect: (
    baseDir: string,
  ) => Effect.Effect<A, E, R | DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore>,
  encryptionAvailable = true,
) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const baseDir = yield* fileSystem.makeTempDirectoryScoped({
      prefix: "t3-desktop-owner-token-test-",
    });
    return yield* effect(baseDir).pipe(Effect.provide(layerFor(baseDir, encryptionAvailable)));
  }).pipe(Effect.provide(NodeServices.layer));

const findTokenFile = (baseDir: string) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files = yield* fileSystem.readDirectory(baseDir, { recursive: true });
    const match = files.find((file) => file.endsWith("connect-owner-token.json"));
    return match === undefined ? null : path.join(baseDir, match);
  });

describe("DesktopConnectOwnerTokenStore", () => {
  it.effect("keeps the token only encrypted, reads it back and removes it", () =>
    withStore((baseDir) =>
      Effect.gen(function* () {
        const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
        const fileSystem = yield* FileSystem.FileSystem;
        assert.isTrue(Option.isNone(yield* store.get));

        yield* store.set("owner-secret-token");
        assert.deepStrictEqual(yield* store.get, Option.some("owner-secret-token"));
        const tokenFile = yield* findTokenFile(baseDir);
        assert.isNotNull(tokenFile);
        const contents = yield* fileSystem.readFileString(tokenFile ?? "");
        assert.notInclude(contents, "owner-secret-token");

        yield* store.remove;
        assert.isTrue(Option.isNone(yield* store.get));
        yield* store.remove;
      }),
    ),
  );

  it.effect("treats a token it cannot decrypt as missing", () =>
    withStore((baseDir) =>
      Effect.gen(function* () {
        const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
        const fileSystem = yield* FileSystem.FileSystem;
        yield* store.set("owner-secret-token");
        const tokenFile = (yield* findTokenFile(baseDir)) ?? "";
        yield* fileSystem.writeFileString(
          tokenFile,
          JSON.stringify({ version: 1, encryptedToken: btoa("other-key:owner-secret-token") }),
        );
        assert.isTrue(Option.isNone(yield* store.get));
      }),
    ),
  );

  it.effect("refuses to save when the OS cannot encrypt", () =>
    withStore(
      () =>
        Effect.gen(function* () {
          const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
          const failure = yield* Effect.flip(store.set("owner-secret-token"));
          assert.strictEqual(failure._tag, "DesktopConnectOwnerTokenStoreError");
          assert.isTrue(Option.isNone(yield* store.get));
        }),
      false,
    ),
  );
});
