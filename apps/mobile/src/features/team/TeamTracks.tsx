import { formatCompactRelativeElapsed } from "@t3tools/client-runtime/relative-time";
import {
  isDrawnTeamLook,
  TEAM_WINDOW_COMPACT_MS,
  type TeamMember,
  teamStatusLabel,
  teamTrackEnd,
  teamTrackRows,
  teamTrackSpans,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { DottedLine, TeamAction, TeamBot, TeamStatus, TeamStatusDot } from "./TeamParts";
import type { TeamViewProps } from "./TeamSheet";

const ROW_HEIGHT = 104;
/** From a row's bottom edge to the middle of its track. */
const TRACK_BOTTOM = 26;
const BOT_WIDTH = 36;
const DOT_SIZE = 18;
const LANE = { left: 24, right: 40 } as const;

const percent = (share: number) => `${share * 100}%` as const;

/** One line per agent: its latest run, and any wait since. */
export function TeamTracks(props: TeamViewProps & { readonly members: ReadonlyArray<TeamMember> }) {
  const m = useMessages();
  const rows = teamTrackRows(props.members);
  const ticks = [3, 2, 1, 0].map((third) => ({
    at: 1 - third / 3,
    label:
      third === 0 ? null : formatCompactRelativeElapsed((TEAM_WINDOW_COMPACT_MS / 3) * third, m),
  }));
  return (
    <View>
      <View className="pt-8">
        <View pointerEvents="none" className="absolute inset-y-0" style={LANE}>
          {ticks.map((tick) => (
            <View key={tick.at} className="absolute inset-y-0" style={{ left: percent(tick.at) }}>
              <Text
                textRole="caption"
                numberOfLines={1}
                className="absolute w-16 text-center text-foreground-muted"
                style={{ left: -32 }}
              >
                {tick.label ?? <T context="the present, at the end of a timeline">Now</T>}
              </Text>
              <View
                className={cn(
                  "absolute bottom-0 w-px",
                  tick.label === null ? "bg-foreground" : "bg-border",
                )}
                style={{ top: 22 }}
              />
            </View>
          ))}
        </View>
        {rows.map((member, index) => (
          <Track
            key={member.key}
            {...props}
            member={member}
            rowsBelowParent={
              member.helpingKey === null
                ? 0
                : index - rows.findIndex((row) => row.key === member.helpingKey)
            }
          />
        ))}
      </View>
      <View className="flex-row flex-wrap items-center gap-x-5 gap-y-1 border-t border-border px-5 py-3">
        <LegendItem label={<T>Working</T>}>
          <View className="h-2 w-6 rounded-full bg-adaptive-sky-600-400" />
        </LegendItem>
        <LegendItem label={<T>Needs you</T>}>
          <View className="h-2 w-6 rounded-full bg-adaptive-amber-700-300" />
        </LegendItem>
        <LegendItem label={<T>Waiting</T>}>
          <View className="w-6">
            <DottedLine color="#8E8E93" />
          </View>
        </LegendItem>
      </View>
    </View>
  );
}

function LegendItem(props: {
  readonly label: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-2">
      {props.children}
      <Text textRole="caption" className="text-foreground-muted">
        {props.label}
      </Text>
    </View>
  );
}

function Track(
  props: TeamViewProps & { readonly member: TeamMember; readonly rowsBelowParent: number },
) {
  const { member } = props;
  const m = useMessages();
  const spans = teamTrackSpans(member.segments, props.nowMs, TEAM_WINDOW_COMPACT_MS);
  const drawn = isDrawnTeamLook(member.look);
  const start = spans[0]?.from ?? 0;
  const end = teamTrackEnd(member.segments, props.nowMs, TEAM_WINDOW_COMPACT_MS);
  const status = m(teamStatusLabel(member.status, member.mood));
  const { body } = member.character;
  return (
    <View className="border-t border-border-subtle" style={{ height: ROW_HEIGHT }}>
      <View pointerEvents="none" className="absolute inset-y-0" style={LANE}>
        {props.rowsBelowParent > 0 && start > 0 ? (
          <View
            className="absolute rounded-bl-2xl"
            style={{
              left: percent(start),
              marginLeft: -20,
              width: 20,
              bottom: TRACK_BOTTOM - 1.5,
              height: ROW_HEIGHT * props.rowsBelowParent,
              borderColor: body,
              borderLeftWidth: 3,
              borderBottomWidth: 3,
            }}
          />
        ) : null}
        {spans.map((span) => (
          <View
            key={span.kind}
            className={cn(
              "absolute",
              span.kind !== "wait" && "h-3 rounded-full",
              span.kind === "run" && "bg-adaptive-sky-600-400",
              span.kind === "ask" && "bg-adaptive-amber-700-300",
            )}
            style={{
              left: percent(span.from),
              width: percent(span.to - span.from),
              bottom: TRACK_BOTTOM - (span.kind === "wait" ? 2.5 : 6),
            }}
          >
            {span.kind === "wait" ? <DottedLine color="#8E8E93" /> : null}
          </View>
        ))}
        <View
          className="absolute"
          style={{
            left: percent(end),
            marginLeft: -(drawn ? BOT_WIDTH : DOT_SIZE) / 2,
            bottom: TRACK_BOTTOM - (drawn ? 16 : DOT_SIZE / 2),
          }}
        >
          {drawn ? (
            <TeamBot member={member} width={BOT_WIDTH} legs={false} />
          ) : (
            <TeamStatusDot mood={member.mood} />
          )}
        </View>
      </View>
      <View className="flex-row items-start gap-2 px-4 pt-1.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${member.character.name}, ${status}, ${member.title}`}
          hitSlop={8}
          onPress={() => props.onOpen(member)}
          className="min-w-0 flex-1 flex-row items-baseline gap-2 active:opacity-70"
        >
          <Text textRole="footnote" className="font-t3-bold">
            {member.character.name}
          </Text>
          <Text textRole="caption" numberOfLines={1} className="min-w-0 flex-1">
            {member.title}
          </Text>
        </Pressable>
        {member.mood === "ask" ? (
          <TeamAction member={member} onShow={props.onShow} onOpen={props.onOpen} />
        ) : (
          // The Now line runs behind this.
          <View className="rounded-md bg-sheet-solid">
            <TeamStatus member={member} />
          </View>
        )}
      </View>
    </View>
  );
}
