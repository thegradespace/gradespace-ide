import { useAtomValue } from "@effect/atom-react";
import {
  isDrawnTeamLook,
  teamCountLabel,
  teamLedge,
  teamLookOf,
  type TeamMember,
  teamStatusLabel,
} from "@t3tools/client-runtime/team";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { msg } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { preferencesAtom } from "../../state/preferences.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { TeamBot, TeamStatusDot } from "./TeamParts.tsx";
import { useTeam, useTeamNavigation } from "./useTeam.ts";

const MAX_SHOWN = 5;

/** The team peeking over the composer, for people who turned it on from the Team screen. */
export function TeamLedge(props: { readonly threadRef: ScopedThreadRef }) {
  const enabled = useAtomValue(
    preferencesAtom,
    (preferences) => preferences.teamLedge && isDrawnTeamLook(teamLookOf(preferences.teamLook)),
  );
  return enabled ? <Ledge threadRef={props.threadRef} /> : null;
}

function Ledge(props: { readonly threadRef: ScopedThreadRef }) {
  const m = useMessages();
  const theme = useTheme();
  const { team } = useTeam();
  const { openTeam } = useTeamNavigation();
  const { shown, hiddenCount } = teamLedge(team, props.threadRef, MAX_SHOWN);
  const count = m(teamCountLabel(team.members.length));
  if (shown.length === 0) return null;
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 4,
        paddingLeft: 12,
        paddingRight: 12,
      }}
    >
      {shown.map((member) => (
        <Peeker key={member.key} member={member} />
      ))}
      <View layout={{ flex: 1 }} />
      <Pressable
        accessibilityTitle={m(msg`Open Team, ${{ count }}`)}
        onPress={openTeam}
        layout={{ paddingTop: 12, paddingBottom: 6 }}
      >
        <Text fontSize={12} color={theme.muted}>
          {hiddenCount > 0 ? `+${hiddenCount}` : count}
        </Text>
      </Pressable>
    </View>
  );
}

function Peeker(props: { readonly member: TeamMember }) {
  const { member } = props;
  const m = useMessages();
  const { openMember } = useTeamNavigation();
  const asking = member.mood === "ask";
  return (
    <Pressable
      accessibilityTitle={`${member.character.name}, ${m(teamStatusLabel(member.status, member.mood))}, ${member.title}`}
      onPress={() => openMember(member)}
    >
      {/* Cut off at the composer's edge, which hides the body below it. */}
      <View
        layout={{
          height: asking ? 64 : 46,
          overflow: "hidden",
          paddingLeft: 4,
          paddingRight: 4,
          paddingTop: 12,
        }}
      >
        <TeamBot member={member} width={asking ? 56 : 40} legs={false} />
      </View>
      <View layout={{ position: "absolute", top: 4, right: 0 }}>
        <TeamStatusDot mood={member.mood} />
      </View>
    </Pressable>
  );
}
