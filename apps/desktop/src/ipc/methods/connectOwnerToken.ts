import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import * as DesktopConnectOwnerTokenStore from "../../app/DesktopConnectOwnerTokenStore.ts";
import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

export const getConnectOwnerToken = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.GET_CONNECT_OWNER_TOKEN_CHANNEL,
  payload: Schema.Void,
  result: Schema.NullOr(Schema.String),
  handler: Effect.fn("desktop.ipc.connectOwnerToken.get")(function* () {
    const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
    return Option.getOrNull(yield* store.get);
  }),
});

export const setConnectOwnerToken = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.SET_CONNECT_OWNER_TOKEN_CHANNEL,
  payload: Schema.String,
  result: Schema.Void,
  handler: Effect.fn("desktop.ipc.connectOwnerToken.set")(function* (token) {
    const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
    yield* store.set(token);
  }),
});

export const removeConnectOwnerToken = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.REMOVE_CONNECT_OWNER_TOKEN_CHANNEL,
  payload: Schema.Void,
  result: Schema.Void,
  handler: Effect.fn("desktop.ipc.connectOwnerToken.remove")(function* () {
    const store = yield* DesktopConnectOwnerTokenStore.DesktopConnectOwnerTokenStore;
    yield* store.remove;
  }),
});
