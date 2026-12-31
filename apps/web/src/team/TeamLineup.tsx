import {
  isDrawnTeamLook,
  type Team,
  teamContextLabel,
  teamHeadline,
  type TeamMember,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { T, useMessages } from "gt-react";

import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import {
  TeamAction,
  TeamApprovals,
  TeamBot,
  TeamDressableBot,
  TeamStatus,
  TeamThreadLink,
  useOpenTeamThread,
  useTeamNote,
} from "./TeamParts";

/** Whoever needs you stands at the front, with everyone else behind. */
export function TeamLineup(props: { readonly team: Team; readonly nowMs: number }) {
  const m = useMessages();
  const { lead, rest } = teamHeadline(props.team, m);
  const [front, ...others] = props.team.members;
  if (front === undefined) return null;
  return (
    <div className="flex min-h-full flex-col px-4 pt-6 pb-6 @3xl:px-8 @3xl:pt-8">
      <h2 className="text-3xl leading-tight font-bold tracking-tight text-balance @3xl:text-4xl">
        {lead} <span className="text-muted-foreground">{rest}</span>
      </h2>
      <div className="mt-6 flex flex-1 flex-col gap-x-6 @3xl:flex-row @3xl:items-start">
        <Front member={front} nowMs={props.nowMs} />
        <ul className="mt-4 @3xl:mt-0 @3xl:grid @3xl:flex-1 @3xl:grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] @3xl:gap-y-6">
          {others.map((member) => (
            <Crew key={member.key} member={member} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function Front(props: { readonly member: TeamMember; readonly nowMs: number }) {
  const { member } = props;
  const m = useMessages();
  const note = useTeamNote(member);
  const drawn = isDrawnTeamLook(member.look);
  return (
    <article
      className={cn(
        "flex min-w-0 flex-col @3xl:sticky @3xl:top-6 @3xl:shrink-0",
        // With nobody standing there, the name heads its card.
        drawn ? "@3xl:w-[36rem]" : "@3xl:w-80 @3xl:flex-col-reverse @3xl:justify-end @3xl:gap-3",
      )}
    >
      <div className="flex flex-col items-center @3xl:flex-row @3xl:items-start">
        <TeamDressableBot member={member} className="w-40 @3xl:w-60" />
        <div
          className={cn(
            "hidden w-80 min-w-0 rounded-xl border bg-card p-4 @3xl:block",
            drawn && "mb-10 shadow-lg",
          )}
        >
          <FrontCard member={member} note={note} />
        </div>
      </div>
      <div
        className={cn("text-center @3xl:text-start", drawn && "border-t-3 border-foreground pt-3")}
      >
        <h3 className="text-xl font-semibold tracking-tight">{member.character.name}</h3>
        <p className="text-sm text-muted-foreground" dir="auto">
          {[teamContextLabel(member, m), member.computer, teamTimeLabel(member, m, props.nowMs)]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="mt-3 rounded-xl border bg-card p-4 @3xl:hidden">
        <FrontCard member={member} note={note} />
      </div>
    </article>
  );
}

function FrontCard(props: { readonly member: TeamMember; readonly note: string | null }) {
  const { member, note } = props;
  const open = useOpenTeamThread();
  return (
    <div className="flex flex-col items-start gap-2">
      <TeamStatus member={member} />
      <p className="line-clamp-2 max-w-full text-base font-semibold" dir="auto">
        {member.title}
      </p>
      {member.status === "approval" ? (
        <div className="w-full">
          <TeamApprovals member={member} />
        </div>
      ) : (
        <>
          {note === null ? null : (
            <p className="line-clamp-3 max-w-full text-sm text-muted-foreground">{note}</p>
          )}
          <Button
            size="sm"
            variant={member.mood === "ask" ? "default" : "outline"}
            onClick={() => open(member.ref)}
          >
            {member.mood === "ask" ? (
              <T context="answer an agent's question">Answer</T>
            ) : (
              <T>Open thread</T>
            )}
          </Button>
        </>
      )}
    </div>
  );
}

/** A row on a phone; on wider screens a character on the same ground line as its neighbours. */
function Crew(props: { readonly member: TeamMember }) {
  const { member } = props;
  const m = useMessages();
  return (
    <li className="relative flex min-w-0 items-center gap-3 border-t py-2 @3xl:flex-col @3xl:gap-0 @3xl:border-0 @3xl:py-0">
      <TeamBot member={member} className="w-10 @3xl:w-20" />
      <div className="min-w-0 flex-1 @3xl:flex @3xl:w-full @3xl:flex-col @3xl:items-center @3xl:border-t-3 @3xl:border-foreground @3xl:px-1 @3xl:pt-3">
        <h3 className="text-sm font-semibold">{member.character.name}</h3>
        <TeamThreadLink
          member={member}
          className="block max-w-full truncate text-xs outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          <bdi>{member.title}</bdi>
        </TeamThreadLink>
        <p className="max-w-full truncate text-xs text-muted-foreground" dir="auto">
          {teamContextLabel(member, m)}
        </p>
        <div className="mt-1.5 hidden @3xl:block">
          <TeamStatus member={member} />
        </div>
      </div>
      <div className="relative z-1 flex shrink-0 flex-col items-end gap-1.5 @3xl:mt-1.5 @3xl:min-h-7">
        <span className="@3xl:hidden">
          <TeamStatus member={member} />
        </span>
        <TeamAction member={member} />
      </div>
    </li>
  );
}
