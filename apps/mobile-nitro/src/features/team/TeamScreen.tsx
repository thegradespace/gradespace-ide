import { useAtomValue } from "@effect/atom-react";
import {
  dressTeam,
  dressTeamMember,
  isDrawnTeamLook,
  TEAM_VIEW_LABELS,
  TEAM_VIEWS,
  teamLookOf,
  teamOutfitOf,
} from "@t3tools/client-runtime/team";
import { msg } from "gt-i18n";
import { useRoute } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { preferencesAtom, savePreferences } from "../../state/preferences.ts";
import { Button } from "../../ui/Button.tsx";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { NavigationBar } from "../../ui/NavigationBar.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { useListBottomPadding } from "../../ui/bottomInsets.ts";
import { useTheme } from "../../ui/theme.ts";
import { ToggleRow } from "../settings/controls.tsx";
import { TeamApprovals } from "./TeamApprovals.tsx";
import { TeamLineup } from "./TeamLineup.tsx";
import { TeamOffice } from "./TeamOffice.tsx";
import { OutfitPicker, TeamBot, teamDetailLine, TeamStatus } from "./TeamParts.tsx";
import { TeamTracks } from "./TeamTracks.tsx";
import {
  useTeam,
  useTeamNavigation,
  useTeamNote,
  useTeamView,
  useTeamWardrobe,
} from "./useTeam.ts";

/** Every agent at work, waiting on you or just finished, on every connected computer. */
export function TeamScreen() {
  const m = useMessages();
  const theme = useTheme();
  const view = useTeamView();
  const ledge = useAtomValue(preferencesAtom, (preferences) => preferences.teamLedge);
  const { team, nowMs } = useTeam();
  const wardrobe = useTeamWardrobe();
  const paddingBottom = useListBottomPadding(28);
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <NavigationBar title={{ text: m(msg("Team")) }} />
      <ScrollPage gap={16} paddingTop={12} paddingBottom={paddingBottom}>
        <View layout={{ paddingLeft: 16, paddingRight: 16 }}>
          <SegmentedControl
            options={TEAM_VIEWS.map((value) => ({ value, label: m(TEAM_VIEW_LABELS[value]) }))}
            selected={view}
            onSelect={(teamView) => void savePreferences({ teamView })}
          />
        </View>
        {team.members.length === 0 && (view !== "office" || team.rooms.length === 0) ? (
          <Text
            fontSize={14}
            color={theme.muted}
            textAlign="center"
            layout={{ paddingLeft: 24, paddingRight: 24, paddingTop: 48, paddingBottom: 48 }}
          >
            {m(msg("Nobody is working right now. Agents appear here when you start a thread."))}
          </Text>
        ) : view === "lineup" ? (
          <TeamLineup team={team} nowMs={nowMs} />
        ) : view === "tracks" ? (
          <TeamTracks members={team.members} nowMs={nowMs} />
        ) : (
          <TeamOffice rooms={team.rooms} nowMs={nowMs} />
        )}
        {isDrawnTeamLook(teamLookOf(wardrobe.teamLook)) ? (
          <View layout={{ gap: 20, paddingLeft: 16, paddingRight: 16 }}>
            <OutfitPicker
              title={m(msg("Everyone’s clothes"))}
              // Nothing is marked while some wear their own, so any choice dresses everyone alike.
              selected={
                Object.keys(wardrobe.teamOwnOutfits).length === 0
                  ? teamOutfitOf(wardrobe, "")
                  : undefined
              }
              onSelect={(outfit) => void savePreferences(dressTeam(outfit))}
            />
            <GroupedSection>
              <ToggleRow
                title={m(msg({ context: "a way to show the team of agents" })`On the ledge`)}
                description={m(msg("Also show the team above the message box in threads"))}
                value={ledge}
                onChange={(teamLedge) => void savePreferences({ teamLedge })}
              />
            </GroupedSection>
          </View>
        ) : null}
      </ScrollPage>
    </View>
  );
}

/** One agent up close, with its request answered in place. */
export function TeamMemberScreen() {
  const { environmentId, threadId, title } = useRoute().params as DetailRoutes["TeamMember"];
  const m = useMessages();
  const theme = useTheme();
  const { team } = useTeam();
  const paddingBottom = useListBottomPadding(28);
  const member = team.members.find(
    (entry) => entry.ref.environmentId === environmentId && entry.ref.threadId === threadId,
  );
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <NavigationBar title={{ text: title }} />
      <ScrollPage gap={16} paddingTop={16} paddingBottom={paddingBottom} paddingHorizontal={16}>
        {member === undefined ? (
          <Text fontSize={14} color={theme.muted} textAlign="center">
            {m(msg`${{ name: title }} has finished here.`)}
          </Text>
        ) : (
          <MemberDetails member={member} />
        )}
      </ScrollPage>
    </View>
  );
}

function MemberDetails(props: {
  readonly member: ReturnType<typeof useTeam>["team"]["members"][number];
}) {
  const { member } = props;
  const m = useMessages();
  const theme = useTheme();
  const { nowMs } = useTeam();
  const note = useTeamNote(member);
  const { openThread } = useTeamNavigation();
  const answers = member.mood === "ask" && member.status !== "approval";
  const wardrobe = useTeamWardrobe();
  const { name } = member.character;
  return (
    <View layout={{ gap: 16 }}>
      <View layout={{ alignItems: "center", gap: 6 }}>
        <TeamBot member={member} width={120} />
        <Text fontSize={18} fontWeight="bold" color={theme.foreground} textAlign="center">
          {member.title}
        </Text>
        <Text fontSize={14} color={theme.muted} textAlign="center">
          {teamDetailLine(member, m, nowMs)}
        </Text>
        <View layout={{ alignItems: "center" }}>
          <TeamStatus member={member} />
        </View>
        {note === null || member.status === "approval" ? null : (
          <Text fontSize={16} color={theme.muted} textAlign="center">
            {note}
          </Text>
        )}
      </View>
      {member.status === "approval" ? <TeamApprovals member={member} /> : null}
      <Button
        fullWidth
        tone={answers ? "primary" : "secondary"}
        label={
          answers
            ? m(msg({ context: "answer an agent's question" })`Answer`)
            : m(msg("Open thread"))
        }
        onPress={() => openThread(member)}
      />
      {isDrawnTeamLook(member.look) ? (
        <OutfitPicker
          title={m(msg`${{ name }}’s clothes`)}
          selected={member.outfit}
          onSelect={(outfit) => void savePreferences(dressTeamMember(wardrobe, name, outfit))}
        />
      ) : null}
    </View>
  );
}
