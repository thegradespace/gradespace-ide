import {
  isDrawnTeamLook,
  teamContextLabel,
  teamCountLabel,
  type TeamMember,
  type TeamRoom,
  teamRoomsByNeed,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react";
import type { CSSProperties } from "react";

import { cn } from "../lib/utils";
import { TeamAction, TeamDressableBot, TeamStatus, TeamThreadLink, useTeamNote } from "./TeamParts";

/** A room for each computer and a desk for each agent. */
export function TeamOffice(props: {
  readonly rooms: ReadonlyArray<TeamRoom>;
  readonly nowMs: number;
}) {
  const byNeed = teamRoomsByNeed(props.rooms);
  return (
    <div className="flex min-h-full flex-wrap content-stretch gap-3 p-3">
      {props.rooms.map((room) => (
        <Room
          key={room.environmentId}
          room={room}
          nowMs={props.nowMs}
          narrowOrder={byNeed.indexOf(room)}
        />
      ))}
    </div>
  );
}

function Room(props: {
  readonly room: TeamRoom;
  readonly nowMs: number;
  /** One room fits across a phone, so there the one that needs you comes first. */
  readonly narrowOrder: number;
}) {
  const { room } = props;
  const m = useMessages();
  // Characters stand on the room's floor; without them the desks start at the top.
  const drawn = room.members.every((member) => isDrawnTeamLook(member.look));
  const seats = Math.max(1, room.members.length);
  return (
    <section
      aria-label={room.label}
      style={
        {
          "--team-order": props.narrowOrder,
          "--team-seats": seats,
          "--team-room": `${Math.min(seats, 4) * 13}rem`,
        } as CSSProperties
      }
      className={cn(
        "relative order-(--team-order) flex min-w-0 basis-full flex-col overflow-hidden rounded-xl border @2xl:order-none @2xl:grow-(--team-seats) @2xl:basis-(--team-room)",
        room.reachable ? "bg-primary/8 dark:bg-primary/12" : "bg-muted/60",
      )}
    >
      {room.reachable && drawn ? (
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-7 bg-primary/12 dark:bg-primary/18"
        />
      ) : null}
      <header className="relative flex flex-wrap items-center gap-2 px-4 pt-3 pb-2 text-sm">
        <span
          aria-hidden
          className={cn(
            "size-2.5 rounded-full",
            room.reachable
              ? "bg-success ring-3 ring-success/20"
              : "border-2 border-muted-foreground",
          )}
        />
        <h2 className="font-semibold">
          <bdi>{room.label}</bdi>
        </h2>
        <span className="text-muted-foreground">
          {!room.reachable ? (
            <T>Can’t be reached from here</T>
          ) : room.members.length === 0 ? (
            <T>Nobody is working here</T>
          ) : (
            m(teamCountLabel(room.members.length))
          )}
        </span>
      </header>
      {room.members.length > 0 ? (
        <div
          className={cn(
            "relative grid flex-1 grid-cols-2 items-end justify-center gap-x-3 gap-y-5 px-3 pt-2 pb-3 @2xl:flex @2xl:flex-wrap @2xl:gap-x-4 @2xl:px-4",
            drawn ? "content-end" : "content-start",
          )}
        >
          {room.members.map((member) => (
            <Desk key={member.key} member={member} nowMs={props.nowMs} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Desk(props: { readonly member: TeamMember; readonly nowMs: number }) {
  const { member } = props;
  const m = useMessages();
  const note = useTeamNote(member);
  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col items-center @2xl:max-w-56 @2xl:grow @2xl:basis-44",
        // A dotted lead to the agent it helps, who sits just before it.
        member.helpingKey !== null &&
          "before:absolute before:-left-4 before:bottom-14 before:w-5 before:border-t-3 before:border-dotted before:border-primary @2xl:before:-left-5 @2xl:before:w-6",
      )}
    >
      {note === null ? null : (
        <p
          className={cn(
            "relative mb-3 line-clamp-2 max-w-full rounded-lg border bg-card px-2.5 py-1 text-center text-xs font-medium",
            member.mood === "ask" && "border-warning/60 bg-warning/10",
          )}
        >
          {note}
        </p>
      )}
      <TeamDressableBot member={member} legs={false} className="w-24 @2xl:w-32" />
      <div aria-hidden className="z-1 w-full overflow-hidden rounded-sm bg-background">
        <div className="h-2 bg-primary/25 dark:bg-primary/45" />
      </div>
      <div className="relative z-1 mx-1.5 w-[calc(100%-0.75rem)] rounded-b-lg border border-t-0 bg-card px-3 pt-2 pb-2.5 has-[a:hover]:border-foreground/25">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{member.character.name}</h3>
          <span className="shrink-0 text-xs text-muted-foreground">
            {teamTimeLabel(member, m, props.nowMs)}
          </span>
        </div>
        <TeamThreadLink
          member={member}
          className="block truncate text-xs outline-none after:absolute after:inset-0 after:rounded-b-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          <bdi>{member.title}</bdi>
        </TeamThreadLink>
        <p className="min-h-4 truncate text-xs text-muted-foreground" dir="auto">
          {teamContextLabel(member, m)}
        </p>
        <div className="mt-2 flex min-h-7 flex-wrap items-center justify-between gap-1.5">
          <TeamStatus member={member} />
          <div className="relative z-1 empty:hidden">
            <TeamAction member={member} />
          </div>
        </div>
      </div>
    </article>
  );
}
