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
import type { M } from "gt-i18n";
import { msg } from "gt-i18n";
import { Image, Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { Button } from "../../ui/Button.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { svgImageLoaderFor } from "../../ui/RemoteImage.tsx";
import { type Theme, useTheme } from "../../ui/theme.ts";
import { themeColorWithAlpha } from "@t3tools/shared/mobileTheme";
import { useTeamNavigation } from "./useTeam.ts";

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
  const size = { width: props.width, height: (props.width * height) / width };
  return (
    <Image
      image={svgImageLoaderFor(
        `data:image/svg+xml,${encodeURIComponent(teamBotSvg(input))}`,
        // The longest side in pixels on a 3x screen, in two sizes so characters share a drawing.
        props.width > 90 ? 720 : 360,
      )}
      resizeMode="contain"
      layout={size}
    />
  );
}

/** The character as a button to its own page, where it can change clothes. */
export function DressableBot(props: {
  readonly member: TeamMember;
  readonly width: number;
  readonly legs?: boolean;
}) {
  const m = useMessages();
  const { openMember } = useTeamNavigation();
  if (!isDrawnTeamLook(props.member.look)) return null;
  return (
    <Pressable
      accessibilityTitle={m(msg`Change ${{ name: props.member.character.name }}’s clothes`)}
      onPress={() => openMember(props.member)}
    >
      <TeamBot {...props} />
    </Pressable>
  );
}

export function OutfitPicker(props: {
  readonly title: string;
  readonly selected: TeamOutfit | undefined;
  readonly onSelect: (outfit: TeamOutfit) => void;
}) {
  const m = useMessages();
  const theme = useTheme();
  return (
    <View layout={{ gap: 8 }}>
      <Text fontSize={14} fontWeight="medium" color={theme.muted} layout={{ paddingLeft: 8 }}>
        {props.title}
      </Text>
      <SegmentedControl
        options={TEAM_OUTFITS.map((value) => ({ value, label: m(TEAM_OUTFIT_LABELS[value]) }))}
        selected={props.selected}
        onSelect={props.onSelect}
      />
    </View>
  );
}

const MOOD_ICON: Readonly<Record<TeamMood, string>> = {
  working: "ellipsis",
  ask: "exclamationmark.circle",
  waiting: "pause.fill",
  done: "checkmark",
  failed: "xmark",
};

export function teamMoodColor(theme: Theme, mood: TeamMood): string {
  switch (mood) {
    case "working":
      return theme.working;
    case "ask":
      return theme.warning;
    case "waiting":
      return theme.muted;
    case "done":
      return theme.done;
    case "failed":
      return theme.closed;
  }
}

export function TeamStatus(props: { readonly member: TeamMember }) {
  const m = useMessages();
  const theme = useTheme();
  const color = teamMoodColor(theme, props.member.mood);
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        paddingLeft: 6,
        paddingRight: 6,
        paddingTop: 2,
        paddingBottom: 2,
      }}
      style={{ background: themeColorWithAlpha(color, 0.14), cornerRadius: 6 }}
    >
      <Icon name={MOOD_ICON[props.member.mood]} size={10} color={color} />
      <Text fontSize={12} fontWeight="medium" color={color} numberOfLines={1}>
        {m(teamStatusLabel(props.member.status, props.member.mood))}
      </Text>
    </View>
  );
}

/** The status as a small mark, for places that name it in words somewhere else. */
export function TeamStatusDot(props: { readonly mood: TeamMood }) {
  const theme = useTheme();
  return (
    <View
      layout={{
        width: 18,
        height: 18,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
      }}
      style={{
        background: teamMoodColor(theme, props.mood),
        borderColor: theme.screen,
        cornerRadius: 9,
      }}
    >
      <Icon name={MOOD_ICON[props.mood]} size={8} color={theme.screen} />
    </View>
  );
}

const DOTS = Array.from({ length: 48 }, (_, index) => index);

/** A dotted rule that fills its parent; the renderer has no dotted borders. */
export function DottedLine(props: { readonly color: string }) {
  return (
    <View layout={{ flexDirection: "row", gap: 4, height: 4, overflow: "hidden" }}>
      {DOTS.map((dot) => (
        <View
          key={dot}
          layout={{ width: 4, height: 4, flexShrink: 0 }}
          style={{ background: props.color, cornerRadius: 2 }}
        />
      ))}
    </View>
  );
}

/** What you can do for an agent that needs you: look at its request, or go and answer it. */
export function TeamAction(props: { readonly member: TeamMember }) {
  const m = useMessages();
  const { openThread, openMember } = useTeamNavigation();
  const { member } = props;
  if (member.mood !== "ask") return null;
  return member.status === "approval" ? (
    <Button
      compact
      tone="primary"
      label={m(msg({ context: "look at an agent's request" })`Review`)}
      onPress={() => openMember(member)}
    />
  ) : (
    <Button
      compact
      tone="primary"
      label={m(msg({ context: "answer an agent's question" })`Answer`)}
      onPress={() => openThread(member)}
    />
  );
}

export function teamDetailLine(member: TeamMember, resolve: M, nowMs: number): string {
  return [teamContextLabel(member, resolve), member.computer, teamTimeLabel(member, resolve, nowMs)]
    .filter(Boolean)
    .join(" · ");
}
