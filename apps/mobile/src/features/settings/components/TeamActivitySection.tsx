import {
  shownTeamActivityDesign,
  TEAM_ACTIVITY_DESIGNS,
  TEAM_ACTIVITY_LABELS,
  type TeamActivityDesign,
} from "@t3tools/client-runtime/team-activity";
import {
  isDrawnTeamLook,
  TEAM_CHARACTERS,
  teamLookOf,
  teamOutfitOf,
  type TeamMood,
  type TeamPortrait,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { cn } from "../../../lib/cn";
import { TeamBot } from "../../team/TeamParts";
import { useTeamPreferences } from "../../team/useTeam";

/** How the lock screen shows the team, each choice as a small picture of itself. */
export function TeamActivitySection() {
  const m = useMessages();
  const { wardrobe, activityDesign, setActivityDesign } = useTeamPreferences();
  const drawn = isDrawnTeamLook(teamLookOf(wardrobe.teamLook));
  const current = shownTeamActivityDesign(activityDesign, wardrobe);
  const portrait = (index: number, mood: TeamMood): TeamPortrait => {
    const character = TEAM_CHARACTERS[index]!;
    const { teamLook } = wardrobe;
    const outfit = teamOutfitOf(wardrobe, character.name);
    return { look: teamLookOf(teamLook), character, outfit, mood };
  };
  return (
    <View className="gap-3">
      <Text className="px-2 text-sm font-t3-medium text-foreground-muted">
        <T>Lock screen</T>
      </Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-3">
        {TEAM_ACTIVITY_DESIGNS.map((design) => {
          const selected = design === current;
          const disabled = !drawn && design !== "text";
          return (
            <Pressable
              key={design}
              accessibilityLabel={m(TEAM_ACTIVITY_LABELS[design])}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              className={cn(
                "grow basis-[45%] gap-2 rounded-[24px] active:scale-[0.97]",
                // The selected border is 1pt thicker, so its padding is 1pt less and nothing shifts.
                selected
                  ? "border-2 border-primary bg-subtle p-[9px]"
                  : "border border-border bg-grouped-card p-2.5",
                disabled && "opacity-50",
              )}
              onPress={() => setActivityDesign(design)}
            >
              <View className="h-20 justify-end overflow-hidden rounded-2xl bg-subtle-strong">
                <Miniature design={design} portrait={portrait} />
              </View>
              <Text
                numberOfLines={1}
                className={cn(
                  "text-center text-sm",
                  selected ? "font-t3-bold text-foreground" : "text-foreground-muted",
                )}
              >
                {m(TEAM_ACTIVITY_LABELS[design])}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {drawn ? null : (
        <Text textRole="footnote" className="px-2 text-foreground-muted">
          <T>
            Team characters is set to Plain text, so the lock screen shows text too. Change it in
            Appearance.
          </T>
        </Text>
      )}
    </View>
  );
}

function Miniature(props: {
  readonly design: TeamActivityDesign;
  readonly portrait: (index: number, mood: TeamMood) => TeamPortrait;
}) {
  const { design, portrait } = props;
  switch (design) {
    case "speaker":
      return (
        <View className="flex-row items-end gap-1.5 px-2">
          <TeamBot member={portrait(3, "ask")} width={62} legs={false} />
          <View className="mb-5 flex-1 gap-1.5 rounded-lg bg-card p-2">
            <Line className="w-full" />
            <Line className="w-2/3" />
          </View>
        </View>
      );
    case "faces":
      return (
        <View className="flex-1 justify-center gap-1 px-2.5">
          {[0, 1].map((index) => (
            <View key={index} className="flex-row items-center gap-2">
              <TeamBot member={portrait(index, "working")} width={32} legs={false} />
              <Line className="flex-1" />
            </View>
          ))}
        </View>
      );
    case "edge":
      return (
        <View className="flex-row justify-center gap-0.5">
          <TeamBot member={portrait(3, "ask")} width={44} legs={false} />
          <TeamBot member={portrait(0, "working")} width={44} legs={false} />
          <TeamBot member={portrait(4, "done")} width={44} legs={false} />
        </View>
      );
    case "text":
      return (
        <View className="flex-1 justify-center gap-2.5 px-3.5">
          <Line className="w-full" />
          <Line className="w-full" />
          <Line className="w-2/3" />
        </View>
      );
  }
}

function Line(props: { readonly className: string }) {
  return (
    <View className={cn("h-1.5 rounded-full bg-foreground-muted opacity-60", props.className)} />
  );
}
