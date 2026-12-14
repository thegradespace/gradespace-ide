import { CheckIcon, RouteIcon } from "lucide-react";
import { T } from "gt-react";

/** The Auto choice above the model list: on, off, or not set up yet. */
export function AutoModelPickerRow({
  chosen,
  configured,
  onChange,
}: {
  readonly chosen: boolean;
  readonly configured: boolean;
  readonly onChange: (enabled: boolean) => void;
}) {
  const active = chosen && configured;
  return (
    <div className="border-b border-border/70 px-2 py-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        disabled={!configured}
        data-auto-model-row
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent"
        onClick={() => onChange(!active)}
      >
        <RouteIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm">
            <T context="model picker choice that selects a model automatically">Auto</T>
          </span>
          <span className="block text-xs text-muted-foreground">
            {configured ? (
              <T>Picks a model for each message</T>
            ) : (
              <T>Choose its models in Settings → Threads</T>
            )}
          </span>
        </span>
        {active ? <CheckIcon className="size-4 shrink-0" /> : null}
      </button>
    </div>
  );
}
