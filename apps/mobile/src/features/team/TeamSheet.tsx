import {
  isDrawnTeamLook,
  TEAM_VIEW_LABELS,
  TEAM_VIEWS,
  type TeamMember,
  teamLookOf,
  teamOutfitOf,
} from "@t3tools/client-runtime/team";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { ListSection } from "../../components/ui/ListSection";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Sheet } from "../../components/ui/Sheet";
import { SheetScrollView } from "../../components/ui/SheetScrollView";
import { TeamLineup } from "./TeamLineup";
import { TeamOffice } from "./TeamOffice";
import { OutfitPicker, TeamMemberCard } from "./TeamParts";
import { TeamTracks } from "./TeamTracks";
import { useOpenTeamThread, useTeam, useTeamPreferences } from "./useTeam";

export interface TeamViewProps {
  readonly nowMs: number;
  readonly onShow: (member: TeamMember) => void;
  readonly onOpen: (member: TeamMember) => void;
}

/** Every agent at work, waiting on you or just finished, on every connected computer. */
export function TeamSheet(props: { readonly onClose: () => void }) {
  const gt = useGT();
  const m = useMessages();
  const { team, nowMs } = useTeam();
  const { view, ledge, wardrobe, setView, setLedge, dressEveryone } = useTeamPreferences();
  // Nothing is marked while some wear their own, so any choice dresses everyone alike again.
  const everyoneWears =
    Object.keys(wardrobe.teamOwnOutfits).length === 0 ? teamOutfitOf(wardrobe, "") : null;
  const openThread = useOpenTeamThread();
  const [leavingTo, setLeavingTo] = useState<ScopedThreadRef | null>(null);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const shown = team.members.find((member) => member.key === shownKey);
  const actions: TeamViewProps = {
    nowMs,
    onShow: (member) => setShownKey(member.key),
    onOpen: (member) => setLeavingTo(member.ref),
  };
  return (
    <Sheet
      title={gt`Team`}
      fullHeight
      open={leavingTo === null}
      onClose={() => {
        props.onClose();
        // iOS drops a page pushed while the sheet is still leaving.
        if (leavingTo !== null) openThread(leavingTo);
      }}
      pages={
        shown === undefined
          ? []
          : [
              {
                key: shown.key,
                title: shown.character.name,
                onBack: () => setShownKey(null),
                children: <TeamMemberCard member={shown} nowMs={nowMs} onOpen={actions.onOpen} />,
              },
            ]
      }
    >
      <SheetScrollView>
        <View className="px-4 pt-1 pb-4">
          <SegmentedControl
            options={TEAM_VIEWS.map((value) => ({ value, label: m(TEAM_VIEW_LABELS[value]) }))}
            selected={view}
            onSelect={setView}
          />
        </View>
        {team.members.length === 0 && (view !== "office" || team.rooms.length === 0) ? (
          <Text textRole="footnote" className="px-6 py-12 text-center text-foreground-muted">
            <T>Nobody is working right now. Agents appear here when you start a thread.</T>
          </Text>
        ) : view === "lineup" ? (
          <TeamLineup {...actions} team={team} />
        ) : view === "tracks" ? (
          <TeamTracks {...actions} members={team.members} />
        ) : (
          <TeamOffice {...actions} rooms={team.rooms} />
        )}
        {isDrawnTeamLook(teamLookOf(wardrobe.teamLook)) ? (
          <View className="gap-5 px-4 pt-5">
            <View className="gap-2">
              <Text textRole="footnote" className="px-2 font-t3-medium text-foreground-muted">
                <T>Everyone’s clothes</T>
              </Text>
              <OutfitPicker selected={everyoneWears} onSelect={dressEveryone} />
            </View>
            <ListSection>
              <ListToggleRow
                label={gt({ context: "a way to show the team of agents" })`On the ledge`}
                description={gt`Also show the team above the message box in threads`}
                value={ledge}
                onValueChange={setLedge}
              />
            </ListSection>
          </View>
        ) : null}
      </SheetScrollView>
    </Sheet>
  );
}
