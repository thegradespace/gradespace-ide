import {
  isDrawnTeamLook,
  TEAM_WINDOW_COMPACT_MS,
  TEAM_WINDOW_MS,
  teamContextLabel,
  type TeamMember,
  teamTimeLabel,
  teamTrackEnd,
  teamTrackRows,
  teamTrackSpans,
} from "@t3tools/client-runtime/team";
import { formatCompactRelativeElapsed } from "@t3tools/client-runtime/relative-time";
import { T, useMessages } from "gt-react";

import { useMediaQuery } from "../hooks/useMediaQuery";
import { cn } from "../lib/utils";
import { TeamAction, TeamBot, TeamStatus, TeamStatusDot, TeamThreadLink } from "./TeamParts";

const percent = (share: number) => `${share * 100}%`;

/** One line per agent: its latest run, and any wait since. */
export function TeamTracks(props: {
  readonly members: ReadonlyArray<TeamMember>;
  readonly nowMs: number;
}) {
  const m = useMessages();
  const compact = useMediaQuery("max-md");
  const windowMs = compact ? TEAM_WINDOW_COMPACT_MS : TEAM_WINDOW_MS;
  const rows = teamTrackRows(props.members);
  const ticks = [3, 2, 1, 0].map((third) => ({
    at: 1 - third / 3,
    label: third === 0 ? null : formatCompactRelativeElapsed((windowMs / 3) * third, m),
  }));
  return (
    <div className="flex min-h-full flex-col">
      <div className="relative flex-1 [--team-row:5.75rem] md:[--team-row:4.75rem]">
        <div aria-hidden className="absolute inset-y-0 right-10 left-6 md:right-48 md:left-52">
          {ticks.map((tick) => (
            <div
              key={tick.at}
              style={{ left: percent(tick.at) }}
              className={cn(
                "absolute top-8 bottom-0 border-l",
                tick.label === null && "border-foreground",
              )}
            >
              <span className="absolute -top-6 -translate-x-1/2 text-xs whitespace-nowrap text-muted-foreground">
                {tick.label ?? <T context="the present, at the end of a timeline">Now</T>}
              </span>
            </div>
          ))}
        </div>
        <ul className="relative pt-9">
          {rows.map((member, index) => (
            <Track
              key={member.key}
              member={member}
              nowMs={props.nowMs}
              windowMs={windowMs}
              rowsBelowParent={
                member.helpingKey === null
                  ? 0
                  : index - rows.findIndex((row) => row.key === member.helpingKey)
              }
            />
          ))}
        </ul>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t px-5 py-2.5 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-6 rounded-full bg-info" />
          <T>Working</T>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-6 rounded-full bg-warning" />
          <T>Needs you</T>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="w-6 border-t-4 border-dotted border-muted-foreground" />
          <T>Waiting</T>
        </li>
      </ul>
    </div>
  );
}

function Track(props: {
  readonly member: TeamMember;
  readonly nowMs: number;
  readonly windowMs: number;
  readonly rowsBelowParent: number;
}) {
  const { member } = props;
  const m = useMessages();
  const spans = teamTrackSpans(member.segments, props.nowMs, props.windowMs);
  const drawn = isDrawnTeamLook(member.look);
  const start = spans[0]?.from ?? 0;
  const end = teamTrackEnd(member.segments, props.nowMs, props.windowMs);
  return (
    <li className="relative h-(--team-row) border-t border-border/60">
      <div className="absolute inset-x-4 top-1.5 flex min-w-0 items-baseline gap-2 pe-28 md:inset-x-auto md:top-1/2 md:left-5 md:w-40 md:-translate-y-1/2 md:flex-col md:items-stretch md:gap-0 md:pe-0">
        <h3 className="text-sm font-semibold">{member.character.name}</h3>
        <TeamThreadLink
          member={member}
          className="min-w-0 truncate text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <bdi>{member.title}</bdi>
        </TeamThreadLink>
        <p className="hidden truncate text-xs text-muted-foreground md:block" dir="auto">
          {teamContextLabel(member, m)}
        </p>
      </div>
      <div className="absolute inset-y-0 right-10 left-6 md:right-48 md:left-52">
        <div className="absolute inset-x-0 bottom-6 md:bottom-1/2">
          {props.rowsBelowParent > 0 && start > 0 ? (
            <span
              aria-hidden
              style={{
                left: `calc(${percent(start)} - 1.25rem)`,
                height: `calc(var(--team-row) * ${props.rowsBelowParent})`,
                borderColor: member.character.body,
              }}
              className="absolute bottom-0 w-5 rounded-bl-2xl border-b-3 border-l-3"
            />
          ) : null}
          {spans.map((span) => (
            <span
              key={span.kind}
              aria-hidden
              style={{
                left: percent(span.from),
                width: percent(span.to - span.from),
              }}
              className={cn(
                "absolute bottom-0 translate-y-1/2",
                span.kind === "wait"
                  ? "border-t-4 border-dotted border-muted-foreground"
                  : "h-3 rounded-full",
                span.kind === "run" && "bg-info",
                span.kind === "ask" && "bg-warning",
              )}
            />
          ))}
          <span
            style={{ left: percent(end) }}
            className={cn(
              "absolute bottom-0 -translate-x-1/2",
              drawn ? "translate-y-[42%]" : "translate-y-1/2",
            )}
          >
            {drawn ? (
              <TeamBot member={member} legs={false} className="w-9 md:w-12" />
            ) : (
              <TeamStatusDot mood={member.mood} />
            )}
          </span>
        </div>
      </div>
      <div className="absolute top-1.5 right-3 flex items-center gap-2 md:top-1/2 md:right-5 md:w-36 md:-translate-y-1/2 md:flex-wrap md:justify-end md:gap-1.5">
        <span className="hidden text-xs text-muted-foreground md:inline">
          {teamTimeLabel(member, m, props.nowMs)}
        </span>
        {member.mood === "ask" ? null : (
          // The Now line runs behind this on a phone.
          <span className="flex rounded-sm bg-background">
            <TeamStatus member={member} />
          </span>
        )}
        <TeamAction member={member} />
      </div>
    </li>
  );
}
