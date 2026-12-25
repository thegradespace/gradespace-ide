import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";

import { toastManager } from "~/components/ui/toast";
import { previewEnvironment } from "~/state/preview";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

/** Gives a server tab to the thread's agent. Null where the server or this connection cannot. */
export function useHandOverTab(environmentId: EnvironmentId) {
  const gt = useGT();
  const handOver = useAtomCommand(previewEnvironment.handOver, { reportFailure: false });
  const permitted = useAtomValue(previewEnvironment.handOver.permissionAtom(environmentId));
  const supported = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.previewHandOver === true,
  );
  if (!permitted || !supported) return null;
  return async (threadId: ScopedThreadRef["threadId"], tabId: string, confirm: boolean) => {
    const result = await handOver({ environmentId, input: { threadId, tabId } });
    if (result._tag === "Failure")
      toastManager.add({ type: "error", title: gt`Could not hand this tab to the agent` });
    // A streamed tab says who has control, and a toast would cover its Take control button.
    else if (confirm)
      toastManager.add({ type: "success", title: gt`The agent can use this tab now` });
  };
}
