import {
  dressTeam,
  isDrawnTeamLook,
  isTeamOutfit,
  isTeamView,
  teamLookOf,
  TEAM_OUTFIT_LABELS,
  TEAM_OUTFITS,
  TEAM_VIEW_LABELS,
  TEAM_VIEW_NOTES,
  TEAM_VIEWS,
  teamCountLabel,
  type TeamView,
} from "@t3tools/client-runtime/team";
import { T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon } from "lucide-react";

import { AppRouteModal, AppRouteModalClose } from "../components/AppRouteModal";
import { Button } from "../components/ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../components/ui/menu";
import { ScrollArea } from "../components/ui/scroll-area";
import { updateClientSettings, useClientSettings } from "../hooks/useSettings";
import { TeamLineup } from "./TeamLineup";
import { TeamOffice } from "./TeamOffice";
import { TeamTracks } from "./TeamTracks";
import { useTeam, useTeamView, useTeamWardrobe } from "./useTeam";

/** Every agent at work, waiting on you or just finished, on every connected computer. */
export function TeamPage() {
  const gt = useGT();
  const m = useMessages();
  const view = useTeamView();
  const { team, nowMs } = useTeam();
  return (
    <AppRouteModal label={gt`Team`}>
      <header className="flex min-h-12 shrink-0 items-center gap-3 border-b ps-5 pe-2">
        <h1 className="text-sm font-medium text-foreground">
          <T>Team</T>
        </h1>
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {team.members.length === 0 ? null : m(teamCountLabel(team.members.length))}
        </span>
        <TeamViewMenu view={view} />
        <AppRouteModalClose />
      </header>
      <div className="@container min-h-0 flex-1">
        <ScrollArea>
          {team.members.length === 0 && (view !== "office" || team.rooms.length === 0) ? (
            <p className="px-5 py-16 text-center text-sm text-muted-foreground">
              <T>Nobody is working right now. Agents appear here when you start a thread.</T>
            </p>
          ) : view === "lineup" ? (
            <TeamLineup team={team} nowMs={nowMs} />
          ) : view === "tracks" ? (
            <TeamTracks members={team.members} nowMs={nowMs} />
          ) : (
            <TeamOffice rooms={team.rooms} nowMs={nowMs} />
          )}
        </ScrollArea>
      </div>
    </AppRouteModal>
  );
}

function TeamViewMenu(props: { readonly view: TeamView }) {
  const m = useMessages();
  const ledge = useClientSettings((settings) => settings.teamLedge);
  const { teamLook, teamOutfit, teamOwnOutfits } = useTeamWardrobe();
  // Nothing is marked while some wear their own, so any choice dresses everyone alike again.
  const everyoneWears = Object.keys(teamOwnOutfits).length === 0 ? teamOutfit : null;
  return (
    <Menu>
      <MenuTrigger render={<Button size="sm" variant="outline" />}>
        {m(TEAM_VIEW_LABELS[props.view])}
        <ChevronDownIcon aria-hidden />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuRadioGroup
          value={props.view}
          onValueChange={(value: unknown) => {
            if (isTeamView(value)) void updateClientSettings({ teamView: value });
          }}
        >
          {TEAM_VIEWS.map((view) => (
            <MenuRadioItem key={view} value={view} closeOnClick>
              <span className="block">{m(TEAM_VIEW_LABELS[view])}</span>
              <span className="block text-xs text-muted-foreground">
                {m(TEAM_VIEW_NOTES[view])}
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        {isDrawnTeamLook(teamLookOf(teamLook)) ? (
          <>
            <MenuSeparator />
            <MenuGroup>
              <MenuGroupLabel>
                <T>Everyone’s clothes</T>
              </MenuGroupLabel>
              <MenuRadioGroup
                value={everyoneWears}
                onValueChange={(outfit: unknown) => {
                  if (isTeamOutfit(outfit)) void updateClientSettings(dressTeam(outfit));
                }}
              >
                {TEAM_OUTFITS.map((outfit) => (
                  <MenuRadioItem key={outfit} value={outfit} closeOnClick>
                    {m(TEAM_OUTFIT_LABELS[outfit])}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuGroup>
            <MenuSeparator />
            <MenuCheckboxItem
              variant="switch"
              checked={ledge}
              onCheckedChange={(checked) => void updateClientSettings({ teamLedge: checked })}
            >
              <span className="block">
                <T context="a way to show the team of agents">On the ledge</T>
              </span>
              <span className="block text-xs text-muted-foreground">
                <T>Also show the team above the message box in threads</T>
              </span>
            </MenuCheckboxItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
