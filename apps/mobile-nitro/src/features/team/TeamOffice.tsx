import {
  teamContextLabel,
  teamCountLabel,
  type TeamMember,
  type TeamRoom,
  teamRoomsByNeed,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { themeColorWithAlpha } from "@t3tools/shared/mobileTheme";
import { msg } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { DottedLine, DressableBot, TeamAction, TeamStatus } from "./TeamParts.tsx";
import { useTeamNavigation, useTeamNote } from "./useTeam.ts";

const COLUMNS = 2;

/** A room for each computer and a desk for each agent. */
export function TeamOffice(props: {
  readonly rooms: ReadonlyArray<TeamRoom>;
  readonly nowMs: number;
}) {
  return (
    <View layout={{ gap: 12, paddingLeft: 12, paddingRight: 12 }}>
      {teamRoomsByNeed(props.rooms).map((room) => (
        <Room key={room.environmentId} room={room} nowMs={props.nowMs} />
      ))}
    </View>
  );
}

function Room(props: { readonly room: TeamRoom; readonly nowMs: number }) {
  const { room } = props;
  const m = useMessages();
  const theme = useTheme();
  const rows: Array<ReadonlyArray<TeamMember>> = [];
  for (let start = 0; start < room.members.length; start += COLUMNS) {
    rows.push(room.members.slice(start, start + COLUMNS));
  }
  return (
    <View
      layout={{ overflow: "hidden", paddingBottom: 12 }}
      style={{
        background: room.reachable ? themeColorWithAlpha(theme.input, 0.13) : theme.subtle,
        cornerRadius: 16,
      }}
    >
      <View
        layout={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 12,
          paddingBottom: 8,
        }}
      >
        <View
          layout={{ width: 10, height: 10 }}
          style={{ background: room.reachable ? theme.online : theme.iconSubtle, cornerRadius: 5 }}
        />
        <Text fontSize={14} fontWeight="bold" color={theme.foreground} layout={{ flexShrink: 1 }}>
          {room.label}
        </Text>
        <Text fontSize={14} color={theme.muted} layout={{ flexShrink: 1 }}>
          {!room.reachable
            ? m(msg("Can’t be reached from here"))
            : room.members.length === 0
              ? m(msg("Nobody is working here"))
              : m(teamCountLabel(room.members.length))}
        </Text>
      </View>
      <View layout={{ gap: 20 }}>
        {rows.map((row) => (
          <View
            key={row[0]!.key}
            layout={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 12,
              paddingLeft: 12,
              paddingRight: 12,
            }}
          >
            {row.map((member) => (
              <Desk key={member.key} member={member} nowMs={props.nowMs} />
            ))}
            {row.length < COLUMNS ? <View layout={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function Desk(props: { readonly member: TeamMember; readonly nowMs: number }) {
  const { member } = props;
  const m = useMessages();
  const theme = useTheme();
  const note = useTeamNote(member);
  const { openThread } = useTeamNavigation();
  const asking = member.mood === "ask";
  return (
    <View layout={{ flex: 1, alignItems: "center" }}>
      {member.helpingKey === null ? null : (
        // Leads to the agent it helps, who sits just before it.
        <View layout={{ position: "absolute", left: -12, bottom: 48, width: 18 }}>
          <DottedLine color={member.character.body} />
        </View>
      )}
      {note === null ? null : (
        <View
          layout={{
            maxWidth: "100%",
            marginBottom: 12,
            paddingLeft: 10,
            paddingRight: 10,
            paddingTop: 4,
            paddingBottom: 4,
            borderWidth: 1,
          }}
          style={{
            background: asking ? theme.warningBackground : theme.card,
            borderColor: asking ? theme.warningBorder : theme.border,
            cornerRadius: 8,
          }}
        >
          <Text
            fontSize={12}
            fontWeight="medium"
            color={asking ? theme.warningForeground : theme.foreground}
            numberOfLines={2}
            textAlign="center"
          >
            {note}
          </Text>
        </View>
      )}
      <View layout={{ marginBottom: -14 }}>
        <DressableBot member={member} width={80} legs={false} />
      </View>
      <View
        layout={{ height: 8, alignSelf: "stretch" }}
        style={{ background: theme.screen, cornerRadius: 3 }}
      >
        <View
          layout={{ height: 8 }}
          style={{ background: themeColorWithAlpha(theme.input, 0.45), cornerRadius: 3 }}
        />
      </View>
      <View
        layout={{
          alignSelf: "stretch",
          marginLeft: 6,
          marginRight: 6,
          paddingLeft: 12,
          paddingRight: 12,
          paddingTop: 8,
          paddingBottom: 10,
          gap: 8,
        }}
        style={{ background: theme.groupedCard, cornerRadius: 10 }}
      >
        <Pressable onPress={() => openThread(member)} layout={{ gap: 1 }}>
          <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text
              fontSize={14}
              fontWeight="bold"
              color={theme.foreground}
              numberOfLines={1}
              layout={{ flex: 1 }}
            >
              {member.character.name}
            </Text>
            <Text fontSize={12} color={theme.muted}>
              {teamTimeLabel(member, m, props.nowMs)}
            </Text>
          </View>
          <Text fontSize={12} color={theme.foreground} numberOfLines={1}>
            {member.title}
          </Text>
          <Text fontSize={12} color={theme.muted} numberOfLines={1}>
            {teamContextLabel(member, m)}
          </Text>
          <View layout={{ paddingTop: 6 }}>
            <TeamStatus member={member} />
          </View>
        </Pressable>
        <TeamAction member={member} />
      </View>
    </View>
  );
}
