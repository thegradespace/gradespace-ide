import { formatCompactRelativeElapsed } from "@t3tools/client-runtime/relative-time";
import {
  isDrawnTeamLook,
  TEAM_WINDOW_COMPACT_MS,
  type TeamMember,
  teamTrackEnd,
  teamTrackRows,
  teamTrackSpans,
} from "@t3tools/client-runtime/team";
import { msg } from "gt-i18n";
import type { ReactNode } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { DottedLine, TeamAction, TeamBot, TeamStatus, TeamStatusDot } from "./TeamParts.tsx";
import { useTeamNavigation } from "./useTeam.ts";

const ROW_HEIGHT = 104;
/** From a row's bottom edge to the middle of its track. */
const TRACK_BOTTOM = 26;
const BOT_WIDTH = 36;
const DOT_SIZE = 18;
const LANE = { position: "absolute", top: 0, bottom: 0, left: 24, right: 40 } as const;

const percent = (share: number) => `${share * 100}%` as const;

/** One line per agent: its latest run, and any wait since. */
export function TeamTracks(props: {
  readonly members: ReadonlyArray<TeamMember>;
  readonly nowMs: number;
}) {
  const m = useMessages();
  const theme = useTheme();
  const rows = teamTrackRows(props.members);
  const ticks = [3, 2, 1, 0].map((third) => ({
    at: 1 - third / 3,
    label:
      third === 0 ? null : formatCompactRelativeElapsed((TEAM_WINDOW_COMPACT_MS / 3) * third, m),
  }));
  return (
    <View>
      <View layout={{ paddingTop: 32 }}>
        <View layout={LANE}>
          {ticks.map((tick) => (
            <View
              key={tick.at}
              layout={{ position: "absolute", top: 0, bottom: 0, left: percent(tick.at), width: 1 }}
            >
              <Text
                fontSize={12}
                color={theme.muted}
                numberOfLines={1}
                textAlign="center"
                layout={{ position: "absolute", top: 0, left: -32, width: 64 }}
              >
                {tick.label ?? m(msg({ context: "the present, at the end of a timeline" })`Now`)}
              </Text>
              <View
                layout={{ position: "absolute", top: 22, bottom: 0, left: 0, width: 1 }}
                style={{ background: tick.label === null ? theme.foreground : theme.border }}
              />
            </View>
          ))}
        </View>
        {rows.map((member, index) => (
          <Track
            key={member.key}
            member={member}
            nowMs={props.nowMs}
            rowsBelowParent={
              member.helpingKey === null
                ? 0
                : index - rows.findIndex((row) => row.key === member.helpingKey)
            }
          />
        ))}
      </View>
      <View layout={{ height: 1 }} style={{ background: theme.border }} />
      <View
        layout={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 20,
          paddingLeft: 20,
          paddingRight: 20,
          paddingTop: 12,
        }}
      >
        <LegendItem label={m(msg("Working"))}>
          <View
            layout={{ width: 24, height: 8 }}
            style={{ background: theme.working, cornerRadius: 4 }}
          />
        </LegendItem>
        <LegendItem label={m(msg("Needs you"))}>
          <View
            layout={{ width: 24, height: 8 }}
            style={{ background: theme.warning, cornerRadius: 4 }}
          />
        </LegendItem>
        <LegendItem label={m(msg("Waiting"))}>
          <View layout={{ width: 24 }}>
            <DottedLine color={theme.muted} />
          </View>
        </LegendItem>
      </View>
    </View>
  );
}

function LegendItem(props: { readonly label: string; readonly children: ReactNode }) {
  const theme = useTheme();
  return (
    <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {props.children}
      <Text fontSize={12} color={theme.muted}>
        {props.label}
      </Text>
    </View>
  );
}

function Track(props: {
  readonly member: TeamMember;
  readonly nowMs: number;
  readonly rowsBelowParent: number;
}) {
  const { member } = props;
  const theme = useTheme();
  const { openThread } = useTeamNavigation();
  const spans = teamTrackSpans(member.segments, props.nowMs, TEAM_WINDOW_COMPACT_MS);
  const drawn = isDrawnTeamLook(member.look);
  const start = spans[0]?.from ?? 0;
  const end = teamTrackEnd(member.segments, props.nowMs, TEAM_WINDOW_COMPACT_MS);
  const { body } = member.character;
  return (
    <View layout={{ height: ROW_HEIGHT }}>
      <View
        layout={{ position: "absolute", top: 0, left: 0, right: 0, height: 1 }}
        style={{ background: theme.borderSubtle }}
      />
      <View layout={LANE}>
        {props.rowsBelowParent > 0 && start > 0 ? (
          // The branch down from the agent it helps, as two bars that meet.
          <View
            layout={{
              position: "absolute",
              left: percent(start),
              marginLeft: -20,
              width: 20,
              bottom: TRACK_BOTTOM - 1.5,
              height: ROW_HEIGHT * props.rowsBelowParent,
            }}
          >
            <View
              layout={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3 }}
              style={{ background: body, cornerRadius: 1.5 }}
            />
            <View
              layout={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3 }}
              style={{ background: body, cornerRadius: 1.5 }}
            />
          </View>
        ) : null}
        {spans.map((span) => (
          <View
            key={span.kind}
            layout={{
              position: "absolute",
              left: percent(span.from),
              width: percent(span.to - span.from),
              bottom: TRACK_BOTTOM - (span.kind === "wait" ? 2 : 6),
              height: span.kind === "wait" ? 4 : 12,
            }}
            {...(span.kind === "wait"
              ? {}
              : {
                  style: {
                    background: span.kind === "ask" ? theme.warning : theme.working,
                    cornerRadius: 6,
                  },
                })}
          >
            {span.kind === "wait" ? <DottedLine color={theme.muted} /> : null}
          </View>
        ))}
        <View
          layout={{
            position: "absolute",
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
      <View
        layout={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 8,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 6,
        }}
      >
        <Pressable
          onPress={() => openThread(member)}
          layout={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <Text fontSize={14} fontWeight="bold" color={theme.foreground}>
            {member.character.name}
          </Text>
          <Text fontSize={12} color={theme.foreground} numberOfLines={1} layout={{ flex: 1 }}>
            {member.title}
          </Text>
        </Pressable>
        {member.mood === "ask" ? (
          <TeamAction member={member} />
        ) : (
          // The Now line runs behind this.
          <View style={{ background: theme.screen, cornerRadius: 6 }}>
            <TeamStatus member={member} />
          </View>
        )}
      </View>
    </View>
  );
}
