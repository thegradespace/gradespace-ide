import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Base64 from "effect/encoding/Base64";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import * as ElectronSafeStorage from "../electron/ElectronSafeStorage.ts";
import * as DesktopEnvironment from "./DesktopEnvironment.ts";

export class DesktopConnectOwnerTokenStoreError extends Schema.TaggedError<DesktopConnectOwnerTokenStoreError>()(
  "DesktopConnectOwnerTokenStoreError",
  {
    operation: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Could not ${this.operation} the Gradespace Connect owner token.`;
  }
}

const OwnerTokenDocument = Schema.Struct({
  version: Schema.Literal(1),
  encryptedToken: Schema.String,
});
const OwnerTokenDocumentJson = Schema.fromJsonString(OwnerTokenDocument);
const decodeDocument = Schema.decodeUnknownEffect(OwnerTokenDocumentJson);
const encodeDocument = Schema.encodeEffect(OwnerTokenDocumentJson);

/**
 * The owner token of a relay without accounts. It opens every computer linked to that relay, so
 * it is kept only encrypted with the OS keychain and never handed to anything but this renderer.
 */
export class DesktopConnectOwnerTokenStore extends Context.Service<
  DesktopConnectOwnerTokenStore,
  {
    readonly get: Effect.Effect<Option.Option<string>, DesktopConnectOwnerTokenStoreError>;
    readonly set: (token: string) => Effect.Effect<void, DesktopConnectOwnerTokenStoreError>;
    readonly remove: Effect.Effect<void, DesktopConnectOwnerTokenStoreError>;
  }
>()("@t3tools/desktop/app/DesktopConnectOwnerTokenStore") {}

const fail = (operation: string) => (cause: unknown) =>
  new DesktopConnectOwnerTokenStoreError({ operation, cause });

/** @public */
export const make = Effect.gen(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const safeStorage = yield* ElectronSafeStorage.ElectronSafeStorage;
  const random = yield* SecureRandom.SecureRandom;
  const tokenPath = path.join(environment.stateDir, "connect-owner-token.json");

  const get: Effect.Effect<Option.Option<string>, DesktopConnectOwnerTokenStoreError> = Effect.gen(
    function* () {
      const exists = yield* fileSystem.exists(tokenPath).pipe(Effect.mapError(fail("read")));
      if (!exists) return Option.none<string>();
      const contents = yield* fileSystem
        .readFileString(tokenPath)
        .pipe(Effect.mapError(fail("read")));
      // An unreadable file (another machine's keychain, a broken write) means no token: the
      // person pastes it again rather than the app failing to start.
      return yield* decodeDocument(contents).pipe(
        Effect.flatMap((document) => Effect.fromResult(Base64.decode(document.encryptedToken))),
        Effect.flatMap((bytes) => safeStorage.decryptString(bytes)),
        Effect.option,
      );
    },
  ).pipe(Effect.withSpan("desktop.connectOwnerTokenStore.get"));

  const set = Effect.fn("desktop.connectOwnerTokenStore.set")(function* (token: string) {
    const available = yield* safeStorage.isEncryptionAvailable.pipe(
      Effect.mapError(fail("protect")),
    );
    if (!available) {
      return yield* new DesktopConnectOwnerTokenStoreError({
        operation: "protect",
        cause: "OS encryption is not available",
      });
    }
    const encryptedToken = Base64.encode(
      yield* safeStorage.encryptString(token).pipe(Effect.mapError(fail("protect"))),
    );
    const contents = yield* encodeDocument({ version: 1, encryptedToken }).pipe(
      Effect.mapError(fail("save")),
    );
    const suffix = (yield* random.uuidV4()).replace(/-/g, "");
    const tempPath = `${tokenPath}.${suffix}.tmp`;
    yield* fileSystem
      .makeDirectory(path.dirname(tokenPath), { recursive: true })
      .pipe(Effect.mapError(fail("save")));
    yield* fileSystem
      .writeFileString(tempPath, contents, { mode: 0o600 })
      .pipe(Effect.mapError(fail("save")));
    yield* fileSystem.rename(tempPath, tokenPath).pipe(
      Effect.mapError(fail("save")),
      Effect.tapError(() => fileSystem.remove(tempPath).pipe(Effect.ignore)),
    );
  });

  const remove = fileSystem
    .remove(tokenPath, { force: true })
    .pipe(
      Effect.mapError(fail("remove")),
      Effect.withSpan("desktop.connectOwnerTokenStore.remove"),
    );

  return DesktopConnectOwnerTokenStore.of({ get, set, remove });
});

export const layer = Layer.effect(DesktopConnectOwnerTokenStore, make);
