import {
  isDrawnTeamLook,
  type Team,
  teamContextLabel,
  teamHeadline,
  type TeamMember,
  teamStatusLabel,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { useGT, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { DressableBot, TeamAction, TeamApprovals, TeamBot, TeamStatus } from "./TeamParts";
import type { TeamViewProps } from "./TeamSheet";
import { useTeamNote } from "./useTeam";

/** Whoever needs you stands at the front, with everyone else behind. */
export function TeamLineup(props: TeamViewProps & { readonly team: Team }) {
  const m = useMessages();
  const { lead, rest } = teamHeadline(props.team, m);
  const [front, ...others] = props.team.members;
  if (front === undefined) return null;
  return (
    <View className="px-4">
      <Text textRole="largeTitle" accessibilityRole="header" className="font-t3-bold">
        {lead} <Text className="text-foreground-muted">{rest}</Text>
      </Text>
      <Front {...props} member={front} />
      <View className="mt-4">
        {others.map((member) => (
          <Crew key={member.key} {...props} member={member} />
        ))}
      </View>
    </View>
  );
}

function Front(props: TeamViewProps & { readonly member: TeamMember }) {
  const { member } = props;
  const gt = useGT();
  const m = useMessages();
  const note = useTeamNote(member);
  const answers = member.mood === "ask";
  return (
    <View className="mt-4 items-center">
      <DressableBot member={member} width={160} onShow={props.onShow} />
      {isDrawnTeamLook(member.look) ? <View className="h-0.75 w-full bg-foreground" /> : null}
      <Text textRole="title" className="mt-3 font-t3-bold">
        {member.character.name}
      </Text>
      <Text textRole="footnote" className="text-center text-foreground-muted">
        {[teamContextLabel(member, m), member.computer, teamTimeLabel(member, m, props.nowMs)]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      <View className="mt-3 gap-2 self-stretch rounded-2xl bg-card p-4">
        <TeamStatus member={member} />
        <Text textRole="body" numberOfLines={2} className="font-t3-bold">
          {member.title}
        </Text>
        {member.status === "approval" ? (
          <View className="-mx-3.5">
            <TeamApprovals member={member} />
          </View>
        ) : (
          <>
            {note === null ? null : (
              <Text textRole="footnote" numberOfLines={3} className="text-foreground-muted">
                {note}
              </Text>
            )}
            <Button
              size="compact"
              tone={answers ? "primary" : "secondary"}
              label={
                answers ? gt({ context: "answer an agent's question" })`Answer` : gt`Open thread`
              }
              onPress={() => props.onOpen(member)}
            />
          </>
        )}
      </View>
    </View>
  );
}

function Crew(props: TeamViewProps & { readonly member: TeamMember }) {
  const { member } = props;
  const m = useMessages();
  const status = m(teamStatusLabel(member.status, member.mood));
  return (
    <View className="flex-row items-center gap-3 border-t border-border py-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${member.character.name}, ${status}, ${member.title}`}
        onPress={() => props.onOpen(member)}
        className="min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <TeamBot member={member} width={40} />
        <View className="min-w-0 flex-1">
          <Text textRole="footnote" numberOfLines={1} className="font-t3-bold">
            {member.character.name}
          </Text>
          <Text textRole="caption" numberOfLines={1}>
            {member.title}
          </Text>
          <Text textRole="caption" numberOfLines={1} className="text-foreground-muted">
            {teamContextLabel(member, m)}
          </Text>
        </View>
      </Pressable>
      <View className="items-end gap-1.5">
        <TeamStatus member={member} />
        <TeamAction member={member} onShow={props.onShow} onOpen={props.onOpen} />
      </View>
    </View>
  );
}
