import {
  teamContextLabel,
  teamCountLabel,
  type TeamMember,
  type TeamRoom,
  teamRoomsByNeed,
  teamStatusLabel,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { DottedLine, DressableBot, TeamAction, TeamStatus } from "./TeamParts";
import type { TeamViewProps } from "./TeamSheet";
import { useTeamNote } from "./useTeam";

const DESK_MIN_WIDTH = 150;
const DESK_GAP = 12;
const ROOM_PADDING = 12;

/** A room for each computer and a desk for each agent. */
export function TeamOffice(props: TeamViewProps & { readonly rooms: ReadonlyArray<TeamRoom> }) {
  return (
    <View className="gap-3 px-3">
      {teamRoomsByNeed(props.rooms).map((room) => (
        <Room key={room.environmentId} {...props} room={room} />
      ))}
    </View>
  );
}

function Room(props: TeamViewProps & { readonly room: TeamRoom }) {
  const { room } = props;
  const m = useMessages();
  const [width, setWidth] = useState(0);
  const inner = width - ROOM_PADDING * 2;
  const columns = Math.max(1, Math.floor((inner + DESK_GAP) / (DESK_MIN_WIDTH + DESK_GAP)));
  const deskWidth = (inner - DESK_GAP * (columns - 1)) / columns;
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      className={cn(
        "overflow-hidden rounded-2xl",
        room.reachable ? "bg-adaptive-indigo-500-a12-a16" : "bg-subtle",
      )}
    >
      <View className="flex-row flex-wrap items-center gap-x-2 px-4 pt-3 pb-2">
        <View
          className={cn(
            "size-2.5 rounded-full",
            room.reachable
              ? "bg-adaptive-emerald-600-400"
              : "border-2 border-adaptive-zinc-500-400",
          )}
        />
        <Text textRole="footnote" accessibilityRole="header" className="shrink font-t3-bold">
          {room.label}
        </Text>
        <Text textRole="footnote" className="shrink text-foreground-muted">
          {!room.reachable ? (
            <T>Can’t be reached from here</T>
          ) : room.members.length === 0 ? (
            <T>Nobody is working here</T>
          ) : (
            m(teamCountLabel(room.members.length))
          )}
        </Text>
      </View>
      {room.members.length > 0 && deskWidth > 0 ? (
        <View
          className="flex-row flex-wrap items-end"
          style={{ gap: DESK_GAP, rowGap: 20, padding: ROOM_PADDING, paddingTop: 4 }}
        >
          {room.members.map((member) => (
            <Desk key={member.key} {...props} member={member} width={deskWidth} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Desk(props: TeamViewProps & { readonly member: TeamMember; readonly width: number }) {
  const { member } = props;
  const m = useMessages();
  const note = useTeamNote(member);
  const status = m(teamStatusLabel(member.status, member.mood));
  return (
    <View className="items-center" style={{ width: props.width }}>
      {member.helpingKey === null ? null : (
        // Leads to the agent it helps, who sits just before it.
        <View className="absolute" style={{ left: -DESK_GAP, bottom: 48, width: DESK_GAP + 6 }}>
          <DottedLine color={member.character.body} />
        </View>
      )}
      {note === null ? null : (
        <View
          className={cn(
            "mb-3 max-w-full rounded-lg border px-2.5 py-1",
            member.mood === "ask" ? "border-warning-border bg-warning" : "border-border bg-card",
          )}
        >
          <Text
            textRole="caption"
            numberOfLines={2}
            className={cn(
              "text-center font-t3-medium",
              member.mood === "ask" && "text-warning-foreground",
            )}
          >
            {note}
          </Text>
        </View>
      )}
      <View style={{ marginBottom: -14 }}>
        <DressableBot member={member} width={80} legs={false} onShow={props.onShow} />
      </View>
      <View className="h-2 w-full rounded-sm bg-screen">
        <View className="h-2 rounded-sm bg-adaptive-indigo-600-300 opacity-40" />
      </View>
      <View className="mx-1.5 self-stretch rounded-b-xl bg-card px-3 pt-2 pb-2.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${member.character.name}, ${status}, ${member.title}`}
          onPress={() => props.onOpen(member)}
          className="active:opacity-70"
        >
          <View className="flex-row items-baseline justify-between gap-2">
            <Text textRole="footnote" numberOfLines={1} className="shrink font-t3-bold">
              {member.character.name}
            </Text>
            <Text textRole="caption" className="text-foreground-muted">
              {teamTimeLabel(member, m, props.nowMs)}
            </Text>
          </View>
          <Text textRole="caption" numberOfLines={1}>
            {member.title}
          </Text>
          <Text textRole="caption" numberOfLines={1} className="text-foreground-muted">
            {teamContextLabel(member, m)}
          </Text>
          <View className="mt-2">
            <TeamStatus member={member} />
          </View>
        </Pressable>
        {member.mood === "ask" ? (
          <View className="mt-2">
            <TeamAction member={member} onShow={props.onShow} onOpen={props.onOpen} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
