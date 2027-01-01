import {
  isDrawnTeamLook,
  teamCountLabel,
  teamLedge,
  teamLookOf,
  type TeamMember,
  teamStatusLabel,
} from "@t3tools/client-runtime/team";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Sheet } from "../../components/ui/Sheet";
import { TeamBot, TeamMemberCard, TeamStatusDot } from "./TeamParts";
import { TeamSheet } from "./TeamSheet";
import { useOpenTeamThread, useTeam, useTeamPreferences } from "./useTeam";

const MAX_SHOWN = 5;

/** The team peeking over the composer, for people who turned it on from the Team screen. */
export function TeamLedge(props: { readonly threadRef: ScopedThreadRef | null }) {
  const { ledge, wardrobe } = useTeamPreferences();
  const shown = ledge && isDrawnTeamLook(teamLookOf(wardrobe.teamLook));
  return shown && props.threadRef !== null ? <Ledge threadRef={props.threadRef} /> : null;
}

function Ledge(props: { readonly threadRef: ScopedThreadRef }) {
  const m = useMessages();
  const gt = useGT();
  const { team, nowMs } = useTeam();
  const [teamOpen, setTeamOpen] = useState(false);
  const [picked, setPicked] = useState<TeamMember | null>(null);
  const { shown, hiddenCount } = teamLedge(team, props.threadRef, MAX_SHOWN);
  const count = m(teamCountLabel(team.members.length));
  return (
    <>
      {shown.length === 0 ? null : (
        <View className="flex-row items-end gap-1 px-4">
          {shown.map((member) => (
            <Peeker key={member.key} member={member} onPress={() => setPicked(member)} />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={gt`Open Team, ${{ count }}`}
            hitSlop={10}
            onPress={() => setTeamOpen(true)}
            className="ml-auto pb-1.5 active:opacity-70"
          >
            <Text textRole="caption" className="text-foreground-muted">
              {hiddenCount > 0 ? `+${hiddenCount}` : count}
            </Text>
          </Pressable>
        </View>
      )}
      {picked === null ? null : (
        <MemberSheet
          picked={picked}
          member={team.members.find((member) => member.key === picked.key)}
          nowMs={nowMs}
          onClose={() => setPicked(null)}
        />
      )}
      {teamOpen ? <TeamSheet onClose={() => setTeamOpen(false)} /> : null}
    </>
  );
}

/** Follows the agent's status while open, and closes when the agent leaves the team. */
function MemberSheet(props: {
  readonly picked: TeamMember;
  readonly member: TeamMember | undefined;
  readonly nowMs: number;
  readonly onClose: () => void;
}) {
  const openThread = useOpenTeamThread();
  const [leaving, setLeaving] = useState(false);
  // Its last look stays drawn while the sheet slides away.
  const member = props.member ?? props.picked;
  return (
    <Sheet
      title={member.character.name}
      open={!leaving && props.member !== undefined}
      onClose={() => {
        props.onClose();
        if (leaving) openThread(member.ref);
      }}
    >
      <TeamMemberCard member={member} nowMs={props.nowMs} onOpen={() => setLeaving(true)} />
    </Sheet>
  );
}

function Peeker(props: { readonly member: TeamMember; readonly onPress: () => void }) {
  const { member } = props;
  const m = useMessages();
  const asking = member.mood === "ask";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${member.character.name}, ${m(teamStatusLabel(member.status, member.mood))}, ${member.title}`}
      onPress={props.onPress}
      className="active:opacity-70"
    >
      {/* Cut off at the composer's edge, which hides the body below it. */}
      <View className="overflow-hidden px-1 pt-3" style={{ height: asking ? 64 : 46 }}>
        <TeamBot member={member} width={asking ? 56 : 40} legs={false} />
      </View>
      <View className="absolute top-1 right-0">
        <TeamStatusDot mood={member.mood} />
      </View>
    </Pressable>
  );
}
