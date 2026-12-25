import { useAtomValue } from "@effect/atom-react";

import { previewEnvironment } from "./preview";
import { useRemoteEnvironmentRuntime } from "./use-remote-environment-registry";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

/** Whether this client may open a server browser tab on the environment, and it has one. */
export function useCanOpenServerBrowser(environmentId: EnvironmentId | null) {
  const permitted = useAtomValue(previewEnvironment.open.permissionAtom(environmentId));
  const runtime = useRemoteEnvironmentRuntime(environmentId);
  return permitted && runtime?.serverConfig?.environment.capabilities.serverBrowser === true;
}

/** Whether this client may give a server browser tab to the thread's agent. */
export function useCanHandOverBrowserTab(environmentId: EnvironmentId | null) {
  const permitted = useAtomValue(previewEnvironment.handOver.permissionAtom(environmentId));
  const runtime = useRemoteEnvironmentRuntime(environmentId);
  return permitted && runtime?.serverConfig?.environment.capabilities.previewHandOver === true;
}
