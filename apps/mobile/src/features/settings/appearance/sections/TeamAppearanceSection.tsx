import {
  TEAM_LOOK_LABELS,
  TEAM_LOOK_NOTES,
  TEAM_LOOKS,
  teamLookOf,
  teamLookSample,
} from "@t3tools/client-runtime/team";
import { useGT, useMessages } from "gt-react-native";

import { ListChoiceRow } from "../../../../components/ui/ListChoiceRow";
import { TeamBot } from "../../../team/TeamParts";
import { useTeamPreferences } from "../../../team/useTeam";
import { SettingsSection } from "../../components/SettingsSection";

export function TeamAppearanceSection() {
  const gt = useGT();
  const m = useMessages();
  const { wardrobe, setLook } = useTeamPreferences();
  const selected = teamLookOf(wardrobe.teamLook);
  return (
    <SettingsSection title={gt`Team characters`}>
      {TEAM_LOOKS.map((look, index) => (
        <ListChoiceRow
          key={look}
          leading={<TeamBot member={teamLookSample(look)} width={48} legs={false} />}
          label={m(TEAM_LOOK_LABELS[look])}
          description={m(TEAM_LOOK_NOTES[look])}
          selected={selected === look}
          separated={index > 0}
          onPress={() => setLook(look)}
        />
      ))}
    </SettingsSection>
  );
}
