import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts";

import { previewEnvironment } from "./preview";
import { useRemoteEnvironmentRuntime } from "./use-remote-environment-registry";

/** Whether this client may open a server browser tab on the environment, and it has one. */
export function useCanOpenServerBrowser(environmentId: EnvironmentId | null) {
  const permitted = useAtomValue(previewEnvironment.open.permissionAtom(environmentId));
  const runtime = useRemoteEnvironmentRuntime(environmentId);
  return permitted && runtime?.serverConfig?.environment.capabilities.serverBrowser === true;
}
