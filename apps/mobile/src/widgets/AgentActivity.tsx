import { HStack, Image, Link, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import type { TeamActivityConfig } from "@t3tools/client-runtime/team-activity";
import type { ComponentProps, ReactElement } from "react";
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  activityBackgroundTint,
  background,
  buttonStyle,
  clipShape,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  minimumScaleFactor,
  opacity,
  padding,
  resizable,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import type { LiveActivityComponent, LiveActivityLayout } from "expo-widgets";

type LiveActivityEnvironment = Parameters<LiveActivityComponent<AgentActivityProps>>[1];

export type AgentActivityPhase =
  | "starting"
  | "running"
  | "waiting_for_approval"
  | "waiting_for_input"
  | "completed"
  | "failed"
  | "stale";

export interface AgentActivityRowProps {
  readonly environmentId: string;
  readonly threadId: string;
  readonly projectTitle: string;
  readonly threadTitle: string;
  readonly modelTitle: string;
  readonly phase: AgentActivityPhase;
  readonly status: string;
  readonly updatedAt: string;
  readonly deepLink: string;
}

/**
 * Copy for the widget extension, which runs without the app's catalogs. Count-keyed tables hold
 * one string per count. Live Activities updated by push have none and fall back to English.
 */
export interface AgentActivityText {
  readonly outOfDate: string;
  readonly failed: string;
  readonly done: string;
  readonly workFailed: string;
  readonly workCompleted: string;
  readonly statusOutOfDate: string;
  readonly approval: string;
  readonly input: string;
  readonly noActiveAgents: string;
  readonly activeAgents: Readonly<Record<string, string>>;
  readonly active: Readonly<Record<string, string>>;
  readonly needAttention: Readonly<Record<string, string>>;
  readonly needYou: Readonly<Record<string, string>>;
}

export interface AgentActivityProps {
  readonly text?: AgentActivityText;
  /** Built into the layout on the phone, because pushes know nothing about it. */
  readonly team?: TeamActivityConfig;
  readonly title: string;
  readonly subtitle: string;
  readonly activeCount: number;
  readonly updatedAt: string;
  readonly activities: ReadonlyArray<AgentActivityRowProps>;
}

// Widget serialization excludes module helpers; use only imported view/modifier factories.
function AgentActivity(
  props: AgentActivityProps,
  environment: LiveActivityEnvironment,
): LiveActivityLayout {
  "widget";

  const text = props.text;
  // Hierarchical foregrounds inherit system tint and vibrancy.
  type Foreground = Parameters<typeof foregroundStyle>[0];
  const primaryForeground = { type: "hierarchical", style: "primary" } as const;
  const secondaryForeground = { type: "hierarchical", style: "secondary" } as const;
  const monochrome =
    environment.widgetRenderingMode === "accented" || environment.widgetRenderingMode === "vibrant";

  // iPhone uses dark Live Activity material, macOS light; choose the web palette variant by color scheme.
  const isLightScheme = environment.colorScheme === "light";
  const phaseTint = (phase: AgentActivityPhase | undefined): Foreground => {
    if (environment.isLuminanceReduced) {
      return secondaryForeground;
    }
    if (monochrome) {
      return primaryForeground;
    }
    switch (phase) {
      case "waiting_for_approval":
        return isLightScheme ? "#d97706" : "#fcd34d";
      case "waiting_for_input":
        return isLightScheme ? "#4f46e5" : "#a5b4fc";
      case "failed":
        return isLightScheme ? "#dc2626" : "#fca5a5";
      case "completed":
        return isLightScheme ? "#059669" : "#6ee7b7";
      case "stale":
        return secondaryForeground;
      case "starting":
      case "running":
      default:
        return isLightScheme ? "#0284c7" : "#7dd3fc";
    }
  };

  const phasePriority = (phase: AgentActivityPhase): number => {
    if (phase === "waiting_for_approval" || phase === "waiting_for_input") return 0;
    if (phase === "failed") return 1;
    if (phase === "running" || phase === "starting") return 2;
    return 3;
  };
  // Mark in-flight rows stale after expiry so they cannot claim agents still work.
  const activities: ReadonlyArray<AgentActivityRowProps> = environment.isStale
    ? props.activities.map((row) =>
        row.phase === "completed" || row.phase === "failed"
          ? row
          : { ...row, phase: "stale", status: text?.outOfDate ?? "Out of date" },
      )
    : props.activities;
  const ordered = [...activities].sort((a, b) => phasePriority(a.phase) - phasePriority(b.phase));
  const row0 = ordered[0];

  const attentionRows = activities.filter(
    (row) => row.phase === "waiting_for_approval" || row.phase === "waiting_for_input",
  );
  const attentionRow = attentionRows[0];
  const failedRow = activities.find((row) => row.phase === "failed");
  const heroRow = attentionRow ?? failedRow ?? row0;
  const tint = phaseTint(heroRow?.phase);
  const headerTint = attentionRow
    ? phaseTint(attentionRow.phase)
    : failedRow
      ? phaseTint(failedRow.phase)
      : tint;

  const allDone = props.activeCount === 0;
  const doneLabel = failedRow ? (text?.failed ?? "Failed") : (text?.done ?? "Done");
  const outcomeLabel = failedRow
    ? (text?.workFailed ?? "Agent work failed")
    : (text?.workCompleted ?? "Agent work completed");

  const agentWord = props.activeCount === 1 ? "agent" : "agents";
  const agentsLabel = allDone
    ? outcomeLabel
    : environment.isStale
      ? (text?.statusOutOfDate ?? "Agent status out of date")
      : (text?.activeAgents[String(props.activeCount)] ??
        `${props.activeCount} active ${agentWord}`);
  const attentionSuffix =
    attentionRows.length > 0
      ? (text?.needAttention[String(attentionRows.length)] ??
        `${attentionRows.length} need${attentionRows.length === 1 ? "s" : ""} attention`)
      : "";
  const activeLabel = allDone
    ? doneLabel
    : environment.isStale
      ? (text?.outOfDate ?? "Out of date")
      : (text?.active[String(props.activeCount)] ?? `${props.activeCount} active`);
  const showCompactGlyph = !attentionRow && !failedRow && !allDone && !environment.isStale;
  const summary = attentionSuffix || activeLabel;

  const team = props.team;
  const design = team?.design ?? "text";
  const drawn = team !== undefined && design !== "text" && ordered.length > 0;
  // The app's own choice where it knows the thread; otherwise the same sum the app does.
  const shown = ordered.slice(0, 5);
  const taken: number[] = [];
  const characters = new Map<string, number>();
  if (drawn) {
    const rowKey = (row: AgentActivityRowProps) => `${row.environmentId}:${row.threadId}`;
    for (const row of shown) {
      const known = team.cast[rowKey(row)];
      if (known === undefined) continue;
      characters.set(rowKey(row), known);
      taken.push(known);
    }
    for (const row of shown) {
      const key = rowKey(row);
      if (characters.has(key)) continue;
      let hash = 2166136261;
      for (let index = 0; index < key.length; index += 1) {
        hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
      }
      let character = (hash >>> 0) % team.characters;
      while (taken.includes(character)) character = (character + 1) % team.characters;
      characters.set(key, character);
      taken.push(character);
    }
  }
  const moodOf = (phase: AgentActivityPhase): string => {
    switch (phase) {
      case "waiting_for_approval":
      case "waiting_for_input":
        return "ask";
      case "completed":
        return "done";
      case "failed":
        return "failed";
      case "stale":
        return "waiting";
      default:
        return "working";
    }
  };

  // Widget taps target the containing app, so its production scheme is safe in every build.
  const rowDeepLink = (row: AgentActivityRowProps | undefined): string | null =>
    row && row.deepLink.startsWith("/") && !row.deepLink.startsWith("//")
      ? `gradespace://${row.deepLink.slice(1)}`
      : null;
  const deepLink = rowDeepLink(attentionRow ?? row0);
  const linkModifiers = deepLink ? [widgetURL(deepLink)] : [];

  type SFName = NonNullable<ComponentProps<typeof Image>["systemName"]>;
  const phaseSymbol = (phase: AgentActivityPhase): SFName => {
    switch (phase) {
      case "waiting_for_approval":
        return "exclamationmark.circle.fill";
      case "waiting_for_input":
        return "questionmark.circle.fill";
      case "failed":
        return "xmark.octagon.fill";
      case "completed":
        return "checkmark.circle.fill";
      case "starting":
        return "circle.dotted";
      case "stale":
        return "clock.arrow.circlepath";
      case "running":
      default:
        // Matches the thread list's Working indicator.
        return "circle.dashed";
    }
  };

  // SF Symbols, like the logo, ignore frame/foregroundStyle applied directly to
  // the image; size + tint them through a container the resizable symbol fills.
  const renderGlyph = (
    systemName: SFName,
    size: number,
    color: Foreground,
    modifiers: typeof linkModifiers = [],
  ) => (
    <HStack
      modifiers={[frame({ width: size, height: size }), foregroundStyle(color), ...modifiers]}
    >
      <Image systemName={systemName} modifiers={[resizable()]} />
    </HStack>
  );

  // The words beside a character say the same, so VoiceOver skips it.
  const renderCharacter = (row: AgentActivityRowProps, kind: "head" | "bust", width: number) => {
    const character = characters.get(`${row.environmentId}:${row.threadId}`);
    const height = kind === "head" ? (width * 72) / 82 : width;
    return (
      <HStack modifiers={[frame({ width, height }), accessibilityHidden()]}>
        <Image
          uiImage={`${team?.pictures}/${kind}-${character}-${moodOf(row.phase)}.png`}
          modifiers={[resizable()]}
        />
      </HStack>
    );
  };
  const renderBadged = (row: AgentActivityRowProps, kind: "head" | "bust", width: number) => (
    <ZStack
      alignment="topTrailing"
      modifiers={[
        accessibilityElement("ignore"),
        accessibilityLabel(`${row.threadTitle}, ${row.status}`),
      ]}
    >
      {renderCharacter(row, kind, width)}
      {renderGlyph(phaseSymbol(row.phase), kind === "head" ? 11 : 15, phaseTint(row.phase))}
    </ZStack>
  );
  const renderLinked = (row: AgentActivityRowProps, content: ReactElement) => {
    const destination = rowDeepLink(row);
    return destination ? (
      <Link destination={destination} modifiers={[buttonStyle("plain")]}>
        {content}
      </Link>
    ) : (
      content
    );
  };

  /** Whoever matters most, saying where it stands, with everyone else beside it. */
  const renderSpeaker = (row: AgentActivityRowProps, width: number) => {
    const others = shown.filter((other) => other !== row);
    const only = others.length === 1 ? others[0] : undefined;
    return (
      <HStack spacing={10} alignment="bottom">
        {renderCharacter(row, "bust", width)}
        <VStack alignment="leading" spacing={8} modifiers={[padding({ bottom: 12 })]}>
          {renderLinked(
            row,
            <HStack
              modifiers={[
                padding({ horizontal: 12, vertical: 8 }),
                background(isLightScheme ? "#00000014" : "#FFFFFF24"),
                clipShape("roundedRectangle", 14),
              ]}
            >
              <VStack alignment="leading" spacing={1}>
                <Text
                  modifiers={[
                    font({ weight: "semibold", size: 15 }),
                    foregroundStyle(primaryForeground),
                    lineLimit(2),
                  ]}
                >
                  {row.threadTitle}
                </Text>
                <Text
                  modifiers={[
                    font({ weight: "semibold", size: 12 }),
                    foregroundStyle(phaseTint(row.phase)),
                    lineLimit(1),
                  ]}
                >
                  {row.status}
                </Text>
              </VStack>
              <Spacer minLength={0} />
            </HStack>,
          )}
          {others.length > 0 ? (
            <HStack spacing={6} alignment="center">
              {others.map((other) => renderLinked(other, renderBadged(other, "head", 28)))}
              <Text
                modifiers={[
                  font({ size: 11 }),
                  foregroundStyle(primaryForeground),
                  opacity(0.75),
                  lineLimit(1),
                ]}
              >
                {only ? `${only.threadTitle}, ${only.status}` : agentsLabel}
              </Text>
              <Spacer minLength={0} />
            </HStack>
          ) : null}
        </VStack>
      </HStack>
    );
  };

  /** Everyone along the bottom edge, under what the one that matters most is doing. */
  const renderEdge = (row: AgentActivityRowProps, width: number) => (
    <VStack alignment="center" spacing={6}>
      <HStack spacing={6} alignment="center">
        <Spacer minLength={0} />
        <Text
          modifiers={[
            font({ weight: "semibold", size: 13 }),
            foregroundStyle(primaryForeground),
            lineLimit(1),
          ]}
        >
          {row.threadTitle}
        </Text>
        <Text
          modifiers={[
            font({ weight: "semibold", size: 13 }),
            foregroundStyle(phaseTint(row.phase)),
            layoutPriority(1),
          ]}
        >
          {row.status}
        </Text>
        <Spacer minLength={0} />
      </HStack>
      <HStack spacing={5} alignment="bottom">
        {shown.map((other) => renderLinked(other, renderBadged(other, "bust", width)))}
      </HStack>
    </VStack>
  );

  const renderCompactRowContent = (row: AgentActivityRowProps) => (
    <HStack spacing={7} alignment="center">
      {drawn && design === "faces" ? renderCharacter(row, "head", 30) : null}
      <Text
        modifiers={[
          font({ weight: "semibold", size: 13 }),
          foregroundStyle(primaryForeground),
          lineLimit(1),
        ]}
      >
        {row.threadTitle}
      </Text>
      {/* Bare texts share shrinkage proportionally; project frames or layoutPriority would prevent balanced truncation. */}
      <Text modifiers={[font({ size: 11 }), foregroundStyle(secondaryForeground), lineLimit(1)]}>
        {row.projectTitle}
      </Text>
      <Spacer minLength={8} />
      <Text
        modifiers={[
          font({ weight: "semibold", size: 11 }),
          foregroundStyle(phaseTint(row.phase)),
          layoutPriority(1),
        ]}
      >
        {row.status}
      </Text>
    </HStack>
  );

  // widgetURL covers the whole card, so each row links to its own thread.
  const renderCompactRow = (row: AgentActivityRowProps) =>
    renderLinked(row, renderCompactRowContent(row));

  // Image views only honor `resizable` directly (frame/foregroundStyle are
  // dropped), so we size it via a container frame the resizable image fills and
  // tint it through the container's foreground style, which the template image
  // inherits.
  const renderLogo = (height: number, color: Foreground, modifiers: typeof linkModifiers = []) => (
    <HStack
      modifiers={[frame({ width: height * 1.5, height }), foregroundStyle(color), ...modifiers]}
    >
      <Image assetName="T3Mark" modifiers={[resizable()]} />
    </HStack>
  );

  const bannerModifiers = [
    // A clear tint reveals iOS 26's glass material; older hosts keep the standard surface.
    activityBackgroundTint(environment.isLiquidGlassAvailable ? "clear" : null),
    ...(deepLink ? [widgetURL(deepLink)] : []),
  ];
  // iOS cuts the card off at 160 points: three rows with faces fit, five without.
  const rowsShown = drawn && design === "faces" ? 3 : 5;
  const header = (
    <ZStack>
      <HStack spacing={0} alignment="center">
        {renderLogo(13, primaryForeground)}
        <Spacer minLength={0} />
        {ordered.length > rowsShown ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(secondaryForeground)]}>
            {`+${ordered.length - rowsShown}`}
          </Text>
        ) : null}
      </HStack>
      <HStack spacing={6} alignment="center">
        <Spacer minLength={0} />
        <Text
          modifiers={[
            font({ weight: "semibold", size: 13 }),
            foregroundStyle(allDone ? headerTint : primaryForeground),
            lineLimit(1),
          ]}
        >
          {agentsLabel}
        </Text>
        {attentionSuffix ? (
          <Text modifiers={[font({ size: 13 }), foregroundStyle(secondaryForeground)]}>·</Text>
        ) : null}
        {attentionSuffix ? (
          <Text
            modifiers={[
              font({ weight: "semibold", size: 13 }),
              foregroundStyle(headerTint),
              lineLimit(1),
            ]}
          >
            {attentionSuffix}
          </Text>
        ) : null}
        <Spacer minLength={0} />
      </HStack>
    </ZStack>
  );

  return {
    banner:
      drawn && heroRow && design === "speaker" ? (
        <VStack
          alignment="leading"
          modifiers={[padding({ top: 12, leading: 8, trailing: 14 }), ...bannerModifiers]}
        >
          {renderSpeaker(heroRow, 112)}
        </VStack>
      ) : drawn && heroRow && design === "edge" ? (
        <VStack spacing={6} modifiers={[padding({ top: 14, horizontal: 14 }), ...bannerModifiers]}>
          {header}
          {renderEdge(heroRow, shown.length > 3 ? 62 : 80)}
        </VStack>
      ) : (
        <VStack
          alignment="leading"
          spacing={6}
          modifiers={[padding({ all: 14 }), ...bannerModifiers]}
        >
          {header}
          {ordered.slice(0, rowsShown).map(renderCompactRow)}
        </VStack>
      ),
    bannerSmall: (
      <VStack alignment="leading" spacing={5} modifiers={[padding({ all: 10 })]}>
        <HStack spacing={7} alignment="center">
          {renderLogo(14, primaryForeground)}
          <Text
            modifiers={[
              font({ weight: "bold", size: 13 }),
              foregroundStyle(headerTint),
              lineLimit(1),
            ]}
          >
            {attentionRows.length > 0 ? summary : activeLabel}
          </Text>
          <Spacer minLength={6} />
        </HStack>
        {row0 ? (
          <HStack spacing={7} alignment="center">
            {drawn ? renderCharacter(row0, "head", 24) : null}
            <Text
              modifiers={[
                font({ weight: "semibold", size: 12 }),
                foregroundStyle(primaryForeground),
                lineLimit(1),
              ]}
            >
              {row0.threadTitle}
            </Text>
            <Spacer minLength={6} />
            <Text modifiers={[font({ size: 11 }), foregroundStyle(phaseTint(row0.phase))]}>
              {row0.status}
            </Text>
          </HStack>
        ) : null}
      </VStack>
    ),
    compactLeading:
      drawn && heroRow ? (
        <HStack spacing={-3} modifiers={linkModifiers}>
          {renderCharacter(heroRow, "head", 26)}
          {design === "edge" && shown.length > 1
            ? renderCharacter(
                shown.find((row) => row !== heroRow)!,
                "head",
                26,
              )
            : null}
        </HStack>
      ) : (
        renderLogo(14, tint, linkModifiers)
      ),
    // While agents are only working, stay quiet: the thread list's Working
    // glyph marks the activity without a count. Labels appear only for
    // attention or outcomes.
    compactTrailing: showCompactGlyph ? (
      <HStack
        modifiers={[
          accessibilityElement("ignore"),
          accessibilityLabel(agentsLabel),
          ...linkModifiers,
        ]}
      >
        {renderGlyph(phaseSymbol(heroRow?.phase ?? "running"), 14, tint)}
      </HStack>
    ) : (
      <Text
        modifiers={[
          font({ weight: "semibold", size: 11 }),
          foregroundStyle(tint),
          lineLimit(1),
          minimumScaleFactor(0.5),
          ...linkModifiers,
        ]}
      >
        {attentionRow
          ? attentionRow.phase === "waiting_for_approval"
            ? // oxlint-disable-next-line t3code/no-untranslated-copy -- fallback for a Live Activity without translated text
              (text?.approval ?? "Approval")
            : // oxlint-disable-next-line t3code/no-untranslated-copy -- fallback for a Live Activity without translated text
              (text?.input ?? "Input")
          : failedRow
            ? // oxlint-disable-next-line t3code/no-untranslated-copy -- fallback for a Live Activity without translated text
              (text?.failed ?? "Failed")
            : activeLabel}
      </Text>
    ),
    minimal: heroRow ? (
      drawn ? (
        <HStack modifiers={linkModifiers}>{renderCharacter(heroRow, "head", 22)}</HStack>
      ) : (
        renderGlyph(phaseSymbol(heroRow.phase), 13, phaseTint(heroRow.phase), linkModifiers)
      )
    ) : (
      renderLogo(11, tint, linkModifiers)
    ),
    expandedLeading: (
      <HStack spacing={5} alignment="center" modifiers={[padding({ leading: 4, vertical: 4 })]}>
        {renderLogo(15, tint)}
        <Text modifiers={[font({ weight: "bold", size: 13 }), foregroundStyle(tint)]}>
          {allDone || environment.isStale ? activeLabel : `${props.activeCount}`}
        </Text>
      </HStack>
    ),
    expandedCenter: null,
    expandedTrailing: null,
    expandedBottom: (
      <VStack
        alignment="leading"
        spacing={5}
        modifiers={
          deepLink
            ? [padding({ vertical: 2, horizontal: 8 }), widgetURL(deepLink)]
            : [padding({ vertical: 2, horizontal: 8 })]
        }
      >
        {drawn && heroRow && design === "speaker"
          ? renderSpeaker(heroRow, 84)
          : drawn && heroRow && design === "edge"
            ? renderEdge(heroRow, 58)
            : ordered.slice(0, 3).map(renderCompactRow)}
      </VStack>
    ),
  };
}

/** The build turns the function into source text, which the widget extension runs. */
export default AgentActivity as LiveActivityComponent<AgentActivityProps>;
