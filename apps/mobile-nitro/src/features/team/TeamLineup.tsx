import {
  isDrawnTeamLook,
  type Team,
  teamContextLabel,
  teamHeadline,
  type TeamMember,
} from "@t3tools/client-runtime/team";
import { msg } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { Button } from "../../ui/Button.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { TeamApprovals } from "./TeamApprovals.tsx";
import { DressableBot, TeamAction, TeamBot, teamDetailLine, TeamStatus } from "./TeamParts.tsx";
import { useTeamNavigation, useTeamNote } from "./useTeam.ts";

/** Whoever needs you stands at the front, with everyone else behind. */
export function TeamLineup(props: { readonly team: Team; readonly nowMs: number }) {
  const m = useMessages();
  const theme = useTheme();
  const { lead, rest } = teamHeadline(props.team, m);
  const [front, ...others] = props.team.members;
  if (front === undefined) return null;
  return (
    <View layout={{ paddingLeft: 16, paddingRight: 16, gap: 16 }}>
      <View>
        <Text fontSize={26} fontWeight="bold" color={theme.foreground}>
          {lead}
        </Text>
        {rest === "" ? null : (
          <Text fontSize={26} fontWeight="bold" color={theme.muted}>
            {rest}
          </Text>
        )}
      </View>
      <Front member={front} nowMs={props.nowMs} />
      <View>
        {others.map((member) => (
          <Crew key={member.key} member={member} />
        ))}
      </View>
    </View>
  );
}

function Front(props: { readonly member: TeamMember; readonly nowMs: number }) {
  const { member } = props;
  const m = useMessages();
  const theme = useTheme();
  const note = useTeamNote(member);
  const { openThread } = useTeamNavigation();
  const answers = member.mood === "ask";
  return (
    <View layout={{ alignItems: "center" }}>
      <DressableBot member={member} width={160} />
      {isDrawnTeamLook(member.look) ? (
        <View
          layout={{ height: 3, alignSelf: "stretch" }}
          style={{ background: theme.foreground }}
        />
      ) : null}
      <Text fontSize={21} fontWeight="bold" color={theme.foreground} layout={{ marginTop: 12 }}>
        {member.character.name}
      </Text>
      <Text fontSize={14} color={theme.muted} textAlign="center">
        {teamDetailLine(member, m, props.nowMs)}
      </Text>
      <View
        layout={{
          alignSelf: "stretch",
          gap: 8,
          marginTop: 12,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 16,
          paddingBottom: 16,
        }}
        style={{ background: theme.groupedCard, cornerRadius: 16 }}
      >
        <TeamStatus member={member} />
        <Text fontSize={16} fontWeight="bold" color={theme.foreground} numberOfLines={2}>
          {member.title}
        </Text>
        {member.status === "approval" ? (
          <TeamApprovals member={member} />
        ) : (
          <>
            {note === null ? null : (
              <Text fontSize={14} color={theme.muted} numberOfLines={3}>
                {note}
              </Text>
            )}
            <Button
              compact
              tone={answers ? "primary" : "secondary"}
              label={
                answers
                  ? m(msg({ context: "answer an agent's question" })`Answer`)
                  : m(msg("Open thread"))
              }
              onPress={() => openThread(member)}
            />
          </>
        )}
      </View>
    </View>
  );
}

function Crew(props: { readonly member: TeamMember }) {
  const { member } = props;
  const m = useMessages();
  const theme = useTheme();
  const { openThread } = useTeamNavigation();
  return (
    <View>
      <View layout={{ height: 1 }} style={{ background: theme.border }} />
      <View
        layout={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingTop: 8,
          paddingBottom: 8,
        }}
      >
        <Pressable
          onPress={() => openThread(member)}
          layout={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <TeamBot member={member} width={40} />
          <View layout={{ flex: 1 }}>
            <Text fontSize={14} fontWeight="bold" color={theme.foreground} numberOfLines={1}>
              {member.character.name}
            </Text>
            <Text fontSize={12} color={theme.foreground} numberOfLines={1}>
              {member.title}
            </Text>
            <Text fontSize={12} color={theme.muted} numberOfLines={1}>
              {teamContextLabel(member, m)}
            </Text>
          </View>
        </Pressable>
        <View layout={{ alignItems: "flex-end", gap: 6 }}>
          <TeamStatus member={member} />
          <TeamAction member={member} />
        </View>
      </View>
    </View>
  );
}
