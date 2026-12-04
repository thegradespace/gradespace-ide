import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { KeyRoundIcon } from "lucide-react";

import { refusedEnvironmentsAtom } from "../../state/refusedEnvironments";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

/** Says plainly when a saved host stopped accepting this device, since its threads just vanish. */
export function SidebarRefusedEnvironmentPill() {
  const gt = useGT();
  const navigate = useNavigate();
  const refused = useAtomValue(refusedEnvironmentsAtom);
  const first = refused[0];
  if (first === undefined) return null;

  const title =
    refused.length === 1
      ? gt("Pair {host} again", { host: first.label })
      : gt("Pair {count} computers again", { count: refused.length });
  const description =
    refused.length === 1
      ? gt(
          "{host} no longer accepts this device, so its threads are hidden. Open Connections and pair it again with a new link from {host}.",
          { host: first.label },
        )
      : gt(
          "{hosts} no longer accept this device, so their threads are hidden. Open Connections and pair them again.",
          { hosts: refused.map((environment) => environment.label).join(", ") },
        );

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={description}
            className="flex min-h-7 w-full shrink-0 items-center gap-2 rounded-lg bg-warning/12 px-2 py-1.5 text-left text-2xs leading-4 font-medium text-warning transition-colors hover:bg-warning/18"
            onClick={() => void navigate({ to: "/settings/connections" })}
          >
            <KeyRoundIcon className="size-3.5 shrink-0" />
            <span className="min-w-0 wrap-break-word">{title}</span>
          </button>
        }
      />
      <TooltipPopup side="top">{description}</TooltipPopup>
    </Tooltip>
  );
}
