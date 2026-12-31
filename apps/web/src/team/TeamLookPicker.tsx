import {
  isDrawnTeamLook,
  TEAM_LOOK_LABELS,
  TEAM_LOOK_NOTES,
  TEAM_LOOKS,
  type TeamLook,
  teamLookOf,
  teamLookSample,
} from "@t3tools/client-runtime/team";
import { useGT, useMessages } from "gt-react";
import { TextIcon } from "lucide-react";

import { Radio, RadioGroup } from "../components/ui/radio-group";
import { TeamBot } from "./TeamParts";

/** The sets of characters side by side, each shown as the same agent. */
export function TeamLookPicker(props: {
  readonly value: string;
  readonly onChange: (look: TeamLook) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <RadioGroup
      aria-label={gt`Team characters`}
      value={teamLookOf(props.value)}
      onValueChange={(value: unknown) => {
        const look = TEAM_LOOKS.find((entry) => entry === value);
        if (look !== undefined) props.onChange(look);
      }}
      className="mt-3 mb-2"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {TEAM_LOOKS.map((look) => (
          <label
            key={look}
            className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-data-checked:border-primary has-data-checked:bg-primary/8 sm:flex-col sm:items-stretch"
          >
            {isDrawnTeamLook(look) ? (
              <TeamBot member={teamLookSample(look)} className="w-16 sm:w-24 sm:self-center" />
            ) : (
              <span className="flex w-16 shrink-0 justify-center py-4 text-muted-foreground sm:w-auto sm:flex-1 sm:items-center">
                <TextIcon aria-hidden className="size-8" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 items-start gap-2 text-sm sm:flex-none">
              <Radio value={look} className="mt-0.5" />
              <span className="min-w-0">
                <span className="block font-medium">{m(TEAM_LOOK_LABELS[look])}</span>
                <span className="block text-xs text-muted-foreground">
                  {m(TEAM_LOOK_NOTES[look])}
                </span>
              </span>
            </span>
          </label>
        ))}
      </div>
    </RadioGroup>
  );
}
