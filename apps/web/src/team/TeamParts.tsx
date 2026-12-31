import { useAtomValue } from "@effect/atom-react";
import { teamStatusLabel, type TeamMember, type TeamMood } from "@t3tools/client-runtime/team";
import { drawTeamBot } from "@t3tools/client-runtime/team-bot";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useMessages } from "gt-react";
import { CheckIcon, CircleAlertIcon, LoaderIcon, PauseIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ChildApproval } from "../components/chat/ChildThreadApprovals";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { cn } from "../lib/utils";
import { environmentThreadDetails } from "../state/threads";
import { buildThreadRouteParams } from "../threadRoutes";

/** One agent's character. Its name and status are always written beside it, so it is decoration. */
export function TeamBot(props: {
  readonly member: TeamMember;
  readonly legs?: boolean;
  readonly className?: string;
}) {
  const { viewBox, content } = drawTeamBot({
    character: props.member.character,
    mood: props.member.mood,
    legs: props.legs ?? true,
  });
  return (
    <svg
      aria-hidden
      viewBox={viewBox}
      className={cn(
        "block shrink-0 overflow-visible",
        props.member.mood === "working" && "motion-safe:animate-team-nod",
        props.className,
      )}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
}

const MOOD_BADGE = {
  working: { variant: "info", Icon: LoaderIcon },
  ask: { variant: "warning", Icon: CircleAlertIcon },
  waiting: { variant: "outline", Icon: PauseIcon },
  done: { variant: "success", Icon: CheckIcon },
  failed: { variant: "error", Icon: XIcon },
} as const satisfies Record<TeamMood, unknown>;

export function TeamStatus(props: { readonly member: TeamMember }) {
  const m = useMessages();
  const { variant, Icon } = MOOD_BADGE[props.member.mood];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {m(teamStatusLabel(props.member.status, props.member.mood))}
    </Badge>
  );
}

const MOOD_DOT: Readonly<Record<TeamMood, string>> = {
  working: "bg-info text-white",
  ask: "bg-warning text-white",
  waiting: "bg-muted-foreground text-background",
  done: "bg-success text-white",
  failed: "bg-destructive text-white",
};

/** The status as a small mark, for places that name it in words somewhere else. */
export function TeamStatusDot(props: { readonly mood: TeamMood; readonly className?: string }) {
  const { Icon } = MOOD_BADGE[props.mood];
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4.5 items-center justify-center rounded-full ring-2 ring-background",
        MOOD_DOT[props.mood],
        props.className,
      )}
    >
      <Icon className="size-2.5" strokeWidth={3} />
    </span>
  );
}

/** What the agent says: only things its thread states, never a guess at its current step. */
export function useTeamNote(member: TeamMember): string | null {
  const m = useMessages();
  return member.error ?? (member.note === null ? null : m(member.note));
}

export function TeamThreadLink(props: {
  readonly member: TeamMember;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <Link
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(props.member.ref)}
      className={props.className}
    >
      {props.children}
    </Link>
  );
}

/** The agent's open approvals, answered in place. Reads the thread only while it is shown. */
export function TeamApprovals(props: { readonly member: TeamMember }) {
  const navigate = useNavigate();
  const { ref, title } = props.member;
  const approvals =
    useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref))?.approvals ?? [];
  if (approvals.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <T>Loading the request…</T>
      </p>
    );
  }
  return approvals.map((approval) => (
    <ChildApproval
      key={approval.requestId}
      entry={{ thread: ref, title, approval }}
      onOpenThread={() =>
        void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) })
      }
    />
  ));
}

export function useOpenTeamThread() {
  const navigate = useNavigate();
  return (ref: ScopedThreadRef) =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
}

/** What you can do for an agent that needs you: answer an approval here, or open its thread. */
export function TeamAction(props: { readonly member: TeamMember }) {
  const open = useOpenTeamThread();
  const { member } = props;
  if (member.mood !== "ask") return null;
  if (member.status !== "approval") {
    return (
      <Button size="sm" onClick={() => open(member.ref)}>
        <T context="answer an agent's question">Answer</T>
      </Button>
    );
  }
  return (
    <Popover>
      <PopoverTrigger render={<Button size="sm" />}>
        <T context="look at an agent's request">Review</T>
      </PopoverTrigger>
      <PopoverPopup align="end">
        <div className="w-80 max-w-full">
          <TeamApprovals member={member} />
        </div>
      </PopoverPopup>
    </Popover>
  );
}
