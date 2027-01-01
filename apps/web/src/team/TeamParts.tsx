import { useAtomValue } from "@effect/atom-react";
import {
  dressTeamMember,
  isDrawnTeamLook,
  isTeamOutfit,
  TEAM_OUTFIT_LABELS,
  TEAM_OUTFITS,
  teamStatusLabel,
  type TeamMember,
  type TeamMood,
  type TeamPortrait,
} from "@t3tools/client-runtime/team";
import { drawTeamBot } from "@t3tools/client-runtime/team-bot";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import { CheckIcon, CircleAlertIcon, LoaderIcon, PauseIcon, XIcon } from "lucide-react";
import { type ReactNode, useId } from "react";

import { ChildApproval } from "../components/chat/ChildThreadApprovals";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "../components/ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { updateClientSettings } from "../hooks/useSettings";
import { cn } from "../lib/utils";
import { environmentThreadDetails } from "../state/threads";
import { buildThreadRouteParams } from "../threadRoutes";
import { useTeamWardrobe } from "./useTeam";

/** One agent's character. Its name and status are always written beside it, so it is decoration. Plain text has none. */
export function TeamBot(props: {
  readonly member: TeamPortrait;
  readonly legs?: boolean;
  readonly className?: string;
}) {
  const id = useId();
  const { look } = props.member;
  if (!isDrawnTeamLook(look)) return null;
  const { viewBox, content } = drawTeamBot({
    id,
    look,
    character: props.member.character,
    outfit: props.member.outfit,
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

/** The character as a button that opens its wardrobe. */
export function TeamDressableBot(props: {
  readonly member: TeamMember;
  readonly legs?: boolean;
  readonly className?: string;
}) {
  const gt = useGT();
  const m = useMessages();
  const wardrobe = useTeamWardrobe();
  const { name } = props.member.character;
  if (!isDrawnTeamLook(props.member.look)) return null;
  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            aria-label={gt`Change ${{ name }}’s clothes`}
            className={cn(
              "block shrink-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              props.className,
            )}
          />
        }
      >
        <TeamBot
          member={props.member}
          className="w-full"
          {...(props.legs === undefined ? {} : { legs: props.legs })}
        />
      </MenuTrigger>
      <MenuPopup>
        <MenuGroup>
          <MenuGroupLabel>
            <T>
              <Var>{name}</Var>’s clothes
            </T>
          </MenuGroupLabel>
          <MenuRadioGroup
            value={props.member.outfit}
            onValueChange={(outfit: unknown) => {
              if (isTeamOutfit(outfit)) {
                void updateClientSettings(dressTeamMember(wardrobe, name, outfit));
              }
            }}
          >
            {TEAM_OUTFITS.map((outfit) => (
              <MenuRadioItem key={outfit} value={outfit} closeOnClick>
                {m(TEAM_OUTFIT_LABELS[outfit])}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>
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

/** Opens the agent's thread; the way to answer whatever can't be answered where it is shown. */
export function TeamOpenButton(props: { readonly member: TeamMember }) {
  const open = useOpenTeamThread();
  const { member } = props;
  const answers = member.mood === "ask" && member.status !== "approval";
  return (
    <Button size="sm" variant={answers ? "default" : "outline"} onClick={() => open(member.ref)}>
      {answers ? <T context="answer an agent's question">Answer</T> : <T>Open thread</T>}
    </Button>
  );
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
