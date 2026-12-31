import { useAtomValue } from "@effect/atom-react";
import {
  isDrawnTeamLook,
  TEAM_OUTFIT_LABELS,
  TEAM_OUTFITS,
  teamContextLabel,
  type TeamMember,
  type TeamMood,
  type TeamPortrait,
  type TeamOutfit,
  teamStatusLabel,
  teamTimeLabel,
} from "@t3tools/client-runtime/team";
import { teamBotSize, teamBotSvg } from "@t3tools/client-runtime/team-bot";
import { T, useGT, useMessages, Var } from "gt-react-native";
import { Pressable, View } from "react-native";
import Svg, { Line, SvgXml } from "react-native-svg";

import { SymbolView, type AppSymbolName } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { SheetScrollView } from "../../components/ui/SheetScrollView";
import { cn } from "../../lib/cn";
import { environmentThreadDetails } from "../../state/threads";
import { ChildApproval } from "../threads/ChildThreadApprovals";
import { useTeamNote, useTeamPreferences } from "./useTeam";

export interface TeamViewProps {
  readonly nowMs: number;
  readonly onShow: (member: TeamMember) => void;
  readonly onOpen: (member: TeamMember) => void;
}

/** One agent's character. Its name and status are always written beside it, so it is decoration. Plain text has none. */
export function TeamBot(props: {
  readonly member: TeamPortrait;
  readonly width: number;
  readonly legs?: boolean;
}) {
  const { look } = props.member;
  if (!isDrawnTeamLook(look)) return null;
  const input = {
    look,
    character: props.member.character,
    outfit: props.member.outfit,
    mood: props.member.mood,
    legs: props.legs ?? true,
  };
  const { width, height } = teamBotSize(input.legs);
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no">
      <SvgXml xml={teamBotSvg(input)} width={props.width} height={(props.width * height) / width} />
    </View>
  );
}

/** The character as a button to its own page, where it can change clothes. */
export function DressableBot(props: {
  readonly member: TeamMember;
  readonly width: number;
  readonly legs?: boolean;
  readonly onShow: (member: TeamMember) => void;
}) {
  const gt = useGT();
  const { onShow, ...bot } = props;
  if (!isDrawnTeamLook(props.member.look)) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gt`Change ${{ name: props.member.character.name }}’s clothes`}
      onPress={() => onShow(props.member)}
      className="active:opacity-70"
    >
      <TeamBot {...bot} />
    </Pressable>
  );
}

const MOOD_BADGE: Readonly<
  Record<
    TeamMood,
    {
      readonly icon: AppSymbolName;
      readonly box: string;
      readonly text: string;
      readonly tint: string;
    }
  >
> = {
  working: {
    icon: "ellipsis",
    box: "bg-adaptive-sky-500-a12-a16",
    text: "text-adaptive-sky-700-300",
    tint: "accent-adaptive-sky-700-300",
  },
  ask: {
    icon: "exclamationmark.circle",
    box: "bg-adaptive-amber-500-a12-a16",
    text: "text-adaptive-amber-700-300",
    tint: "accent-adaptive-amber-700-300",
  },
  waiting: {
    icon: "pause.fill",
    box: "bg-adaptive-zinc-500-a12-a16",
    text: "text-adaptive-zinc-600-300",
    tint: "accent-adaptive-zinc-600-300",
  },
  done: {
    icon: "checkmark",
    box: "bg-adaptive-emerald-500-a12-a16",
    text: "text-adaptive-emerald-700-300",
    tint: "accent-adaptive-emerald-700-300",
  },
  failed: {
    icon: "xmark",
    box: "bg-adaptive-rose-500-a12-a16",
    text: "text-adaptive-rose-700-300",
    tint: "accent-adaptive-rose-700-300",
  },
};

export function TeamStatus(props: { readonly member: TeamMember }) {
  const m = useMessages();
  const badge = MOOD_BADGE[props.member.mood];
  return (
    <View
      className={cn("flex-row items-center gap-1 self-start rounded-md px-1.5 py-0.5", badge.box)}
    >
      <SymbolView name={badge.icon} size={10} tintColorClassName={badge.tint} />
      <Text
        textRole="caption"
        numberOfLines={1}
        className={cn("shrink font-t3-medium", badge.text)}
      >
        {m(teamStatusLabel(props.member.status, props.member.mood))}
      </Text>
    </View>
  );
}

const MOOD_DOT: Readonly<Record<TeamMood, string>> = {
  working: "bg-adaptive-sky-600-400",
  ask: "bg-adaptive-amber-700-300",
  waiting: "bg-adaptive-zinc-500-400",
  done: "bg-adaptive-emerald-600-400",
  failed: "bg-adaptive-rose-600-400",
};

/** The status as a small mark, for places that name it in words somewhere else. */
export function TeamStatusDot(props: { readonly mood: TeamMood }) {
  return (
    <View
      className={cn(
        "size-4.5 items-center justify-center rounded-full border-2 border-screen",
        MOOD_DOT[props.mood],
      )}
    >
      <SymbolView name={MOOD_BADGE[props.mood].icon} size={8} tintColorClassName="accent-screen" />
    </View>
  );
}

/** A dotted rule; React Native draws dotted borders only around a whole box. */
export function DottedLine(props: { readonly color: string }) {
  return (
    <Svg width="100%" height={5}>
      <Line
        x1={2.5}
        y1={2.5}
        x2="100%"
        y2={2.5}
        stroke={props.color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray="0.1 8"
      />
    </Svg>
  );
}

/** What you can do for an agent that needs you: look at its request, or go and answer it. */
export function TeamAction(props: {
  readonly member: TeamMember;
  readonly onShow: (member: TeamMember) => void;
  readonly onOpen: (member: TeamMember) => void;
}) {
  const gt = useGT();
  const { member } = props;
  if (member.mood !== "ask") return null;
  const name = member.character.name;
  return member.status === "approval" ? (
    <Button
      size="compact"
      tone="primary"
      label={gt({ context: "look at an agent's request" })`Review`}
      accessibilityLabel={gt`Review ${{ name }}’s request`}
      onPress={() => props.onShow(member)}
    />
  ) : (
    <Button
      size="compact"
      tone="primary"
      label={gt({ context: "answer an agent's question" })`Answer`}
      accessibilityLabel={gt`Answer ${{ name }}`}
      onPress={() => props.onOpen(member)}
    />
  );
}

export function OutfitPicker(props: {
  readonly selected: TeamOutfit | null;
  readonly onSelect: (outfit: TeamOutfit) => void;
}) {
  const m = useMessages();
  return (
    <SegmentedControl<string>
      role="button"
      options={TEAM_OUTFITS.map((value) => ({ value, label: m(TEAM_OUTFIT_LABELS[value]) }))}
      selected={props.selected ?? ""}
      onSelect={(value) => {
        const outfit = TEAM_OUTFITS.find((entry) => entry === value);
        if (outfit !== undefined) props.onSelect(outfit);
      }}
    />
  );
}

/** One agent up close, with its request answered in place. */
export function TeamMemberCard(props: {
  readonly member: TeamMember;
  readonly nowMs: number;
  readonly onOpen: (member: TeamMember) => void;
}) {
  const { member } = props;
  const gt = useGT();
  const m = useMessages();
  const note = useTeamNote(member);
  const { dress } = useTeamPreferences();
  const { name } = member.character;
  return (
    <SheetScrollView>
      <View className="items-center gap-1 px-5 pt-2">
        <TeamBot member={member} width={120} />
        <Text textRole="headline" className="mt-2 text-center font-t3-bold">
          {member.title}
        </Text>
        <Text textRole="footnote" className="text-center text-foreground-muted">
          {[teamContextLabel(member, m), member.computer, teamTimeLabel(member, m, props.nowMs)]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <View className="mt-1 items-center">
          <TeamStatus member={member} />
        </View>
        {member.status !== "approval" && note !== null ? (
          <Text textRole="body" className="mt-2 text-center text-foreground-muted">
            {note}
          </Text>
        ) : null}
      </View>
      {member.status === "approval" ? <TeamApprovals member={member} /> : null}
      <View className="mt-3 px-5">
        <Button
          fullWidth
          tone={member.mood === "ask" && member.status !== "approval" ? "primary" : "secondary"}
          label={
            member.mood === "ask" && member.status !== "approval"
              ? gt({ context: "answer an agent's question" })`Answer`
              : gt`Open thread`
          }
          onPress={() => props.onOpen(member)}
        />
      </View>
      {isDrawnTeamLook(member.look) ? (
        <View className="mt-6 gap-2 px-5">
          <Text textRole="footnote" className="px-2 font-t3-medium text-foreground-muted">
            <T>
              <Var>{name}</Var>’s clothes
            </T>
          </Text>
          <OutfitPicker selected={member.outfit} onSelect={(outfit) => dress(name, outfit)} />
        </View>
      ) : null}
    </SheetScrollView>
  );
}

/** The agent's open approvals. Reads the thread only while it is shown. */
export function TeamApprovals(props: { readonly member: TeamMember }) {
  const { ref, title } = props.member;
  const approvals =
    useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref))?.approvals ?? [];
  if (approvals.length === 0) {
    return (
      <Text textRole="footnote" className="px-5 py-3 text-center text-foreground-muted">
        <T>Loading the request…</T>
      </Text>
    );
  }
  return approvals.map((approval) => (
    <ChildApproval key={approval.requestId} entry={{ thread: ref, title, approval }} />
  ));
}
