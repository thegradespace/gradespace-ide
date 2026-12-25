import { useAtomValue } from "@effect/atom-react";
import { AuthRelayReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentCloudLinkStateResult } from "@t3tools/contracts/environmentHttp";
import { type CloudLinkTarget, createCloudLinkStateAtom } from "@t3tools/client-runtime/cloud-link";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import * as Cause from "effect/Cause";
import { useGT, useMessages } from "gt-react";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { connectionAtomRuntime } from "../connection/runtime";
import { usePrimaryEnvironmentId } from "../state/environments";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readEnvironmentScope, useEnvironmentScope } from "../state/session";
import { hasCloudPublicConfig } from "./publicConfig";

export const cloudLinkStateAtom = createCloudLinkStateAtom(connectionAtomRuntime);

const EMPTY_CLOUD_LINK_STATE_ATOM = Atom.make(
  AsyncResult.success<EnvironmentCloudLinkStateResult | null>(null),
).pipe(Atom.keepAlive, Atom.withLabel("cloud-link:null"));

export function refreshCloudLinkState(target: CloudLinkTarget | null): void {
  if (target && readEnvironmentScope(target.environmentId, AuthRelayReadScope)) {
    appAtomRegistry.refresh(cloudLinkStateAtom(target.environmentId));
  }
}

export function readCachedCloudLinkState(target: CloudLinkTarget) {
  if (!readEnvironmentScope(target.environmentId, AuthRelayReadScope)) return null;
  const result = appAtomRegistry.get(cloudLinkStateAtom(target.environmentId));
  return result._tag === "Success" ? result.value : null;
}

export function useCloudLinkState(environmentId: EnvironmentId | null) {
  const gt = useGT();
  const resolve = useMessages();
  const canReadRelay = useEnvironmentScope(environmentId, AuthRelayReadScope);
  const target: CloudLinkTarget | null = environmentId === null ? null : { environmentId };
  const atom: Atom.Atom<AsyncResult.AsyncResult<EnvironmentCloudLinkStateResult | null, unknown>> =
    environmentId !== null && hasCloudPublicConfig() && canReadRelay
      ? cloudLinkStateAtom(environmentId)
      : EMPTY_CLOUD_LINK_STATE_ATOM;
  const result = useAtomValue(atom);
  const refresh = () => {
    refreshCloudLinkState(target);
  };
  let error: string | null = null;
  if (result._tag === "Failure") {
    const cause = Cause.squash(result.cause);
    error =
      (cause instanceof Error ? thrownErrorMessage(cause, resolve) : null) ??
      gt`Could not read Gradespace Connect link state.`;
  }

  return {
    data: result._tag === "Failure" ? null : AsyncResult.getOrElse(result, () => null),
    error,
    isPending: result.waiting,
    refresh,
    target,
  };
}

/**
 * The server's own view of its link, for builds without relay config. A Gradespace owner-mode
 * server links itself with `gs connect link`, and this page still shows its tunnel and controls.
 */
export function useServerCloudLinkState(environmentId: EnvironmentId) {
  const canReadRelay = useEnvironmentScope(environmentId, AuthRelayReadScope);
  const atom: Atom.Atom<AsyncResult.AsyncResult<EnvironmentCloudLinkStateResult | null, unknown>> =
    canReadRelay ? cloudLinkStateAtom(environmentId) : EMPTY_CLOUD_LINK_STATE_ATOM;
  const result = useAtomValue(atom);
  return result._tag === "Success" ? result.value : null;
}

export function usePrimaryCloudLinkState() {
  return useCloudLinkState(usePrimaryEnvironmentId());
}
