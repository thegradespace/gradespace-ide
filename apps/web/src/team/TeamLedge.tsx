import {
  isDrawnTeamLook,
  teamContextLabel,
  teamCountLabel,
  teamLedge,
  teamLookOf,
  type TeamMember,
  teamStatusLabel,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { Link } from "@tanstack/react-router";
import { T, useMessages } from "gt-react";

import { Button } from "../components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { useClientSettings } from "../hooks/useSettings";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { cn } from "../lib/utils";
import {
  TeamApprovals,
  TeamBot,
  TeamStatus,
  TeamStatusDot,
  useOpenTeamThread,
  useTeamNote,
} from "./TeamParts";
import { useTeam } from "./useTeam";

/** The team peeking over the composer, for people who turned it on from the Team screen. */
export function TeamLedge(props: { readonly threadRef: ScopedThreadRef | null }) {
  const enabled = useClientSettings((settings) => settings.teamLedge);
  const drawn = useClientSettings((settings) => isDrawnTeamLook(teamLookOf(settings.teamLook)));
  return enabled && drawn && props.threadRef !== null ? (
    <Ledge threadRef={props.threadRef} />
  ) : null;
}

function Ledge(props: { readonly threadRef: ScopedThreadRef }) {
  const m = useMessages();
  const { team, nowMs } = useTeam();
  const compact = useMediaQuery("max-sm");
  const { shown, hiddenCount } = teamLedge(team, props.threadRef, compact ? 5 : 8);
  if (shown.length === 0) return null;
  return (
    <div className="flex items-end gap-1 px-4">
      {shown.map((member) => (
        <Peeker key={member.key} member={member} nowMs={nowMs} />
      ))}
      <Link
        to="/team"
        className="ms-auto mb-1.5 shrink-0 rounded-sm text-end text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {hiddenCount > 0 ? `+${hiddenCount}` : m(teamCountLabel(team.members.length))}
      </Link>
    </div>
  );
}

function Peeker(props: { readonly member: TeamMember; readonly nowMs: number }) {
  const { member } = props;
  const m = useMessages();
  const note = useTeamNote(member);
  const open = useOpenTeamThread();
  const asking = member.mood === "ask";
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`${member.character.name}, ${m(teamStatusLabel(member.status, member.mood))}, ${member.title}`}
            className="relative flex shrink-0 cursor-pointer flex-col items-center rounded-t-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          />
        }
      >
        {/* Cut off at the composer's edge, which hides the body below it. */}
        <span className={cn("overflow-hidden px-1 pt-3", asking ? "h-16" : "h-11 sm:h-13")}>
          <TeamBot
            member={member}
            legs={false}
            className={asking ? "w-14 sm:w-16" : "w-10 sm:w-12"}
          />
        </span>
        <TeamStatusDot mood={member.mood} className="absolute top-1 right-0" />
      </PopoverTrigger>
      <PopoverPopup side="top">
        <div className="flex w-72 max-w-full flex-col items-start gap-2">
          <div className="flex w-full items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold">{member.character.name}</h3>
            <span className="text-xs text-muted-foreground">
              {teamTimeLabel(member, m, props.nowMs)}
            </span>
          </div>
          <p className="line-clamp-2 text-sm" dir="auto">
            {member.title}
          </p>
          <p className="text-xs text-muted-foreground" dir="auto">
            {[teamContextLabel(member, m), member.computer].filter(Boolean).join(" · ")}
          </p>
          <TeamStatus member={member} />
          {member.status === "approval" ? (
            <div className="w-full">
              <TeamApprovals member={member} />
            </div>
          ) : (
            <>
              {note === null ? null : (
                <p className="line-clamp-3 text-xs text-muted-foreground">{note}</p>
              )}
              <Button size="sm" variant="outline" onClick={() => open(member.ref)}>
                <T>Open thread</T>
              </Button>
            </>
          )}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
