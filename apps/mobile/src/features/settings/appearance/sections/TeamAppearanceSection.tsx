import {
  isDrawnTeamLook,
  TEAM_LOOK_LABELS,
  TEAM_LOOK_NOTES,
  TEAM_LOOKS,
  teamLookOf,
  teamLookSample,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../../../components/ui/AppSymbol";
import { AppText as Text } from "../../../../components/ui/AppText";
import { cn } from "../../../../lib/cn";
import { TeamBot } from "../../../team/TeamParts";
import { useTeamPreferences } from "../../../team/useTeam";

export function TeamAppearanceSection() {
  const m = useMessages();
  const { wardrobe, setLook } = useTeamPreferences();
  const current = teamLookOf(wardrobe.teamLook);
  return (
    <View className="gap-3">
      <Text className="px-2 text-sm font-t3-medium text-foreground-muted">
        <T>Team characters</T>
      </Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-3">
        {TEAM_LOOKS.map((look) => {
          const selected = look === current;
          return (
            <Pressable
              key={look}
              accessibilityLabel={m(TEAM_LOOK_LABELS[look])}
              accessibilityHint={m(TEAM_LOOK_NOTES[look])}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              className={cn(
                "grow basis-[45%] items-center justify-end gap-2 rounded-[24px] active:scale-[0.97]",
                // The selected border is 1pt thicker, so its padding is 1pt less and nothing shifts.
                selected
                  ? "border-2 border-primary bg-subtle px-[3px] py-[11px]"
                  : "border border-border bg-grouped-card px-1 py-3",
              )}
              onPress={() => setLook(look)}
            >
              {isDrawnTeamLook(look) ? (
                <TeamBot member={teamLookSample(look)} width={72} />
              ) : (
                <View className="flex-1 items-center justify-center">
                  <SymbolView
                    name="text.alignleft"
                    size={32}
                    tintColorClassName="accent-foreground-muted"
                  />
                </View>
              )}
              <Text
                numberOfLines={1}
                className={cn(
                  "text-sm",
                  selected ? "font-t3-bold text-foreground" : "text-foreground-muted",
                )}
              >
                {m(TEAM_LOOK_LABELS[look])}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
