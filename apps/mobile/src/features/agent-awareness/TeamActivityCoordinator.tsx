import {
  shownTeamActivityDesign,
  teamActivityCast,
  teamActivityPictureSet,
} from "@t3tools/client-runtime/team-activity";
import { TEAM_CHARACTERS } from "@t3tools/client-runtime/team";
import { useEffect, useEffectEvent } from "react";

import { useTeam, useTeamPreferences } from "../team/useTeam";
import { applyTeamActivityConfig } from "./agentLiveActivity";
import { repaintAgentLiveActivities } from "./remoteRegistration";
import {
  drawTeamActivityPictures,
  readTeamActivityConfig,
  removeOldTeamActivityPictures,
  saveTeamActivityConfig,
} from "./teamActivityPictures";

// Past launch, and past the burst of threads arriving with it.
const SETTLE_MS = 2_000;

/** Hands the lock screen its design, its pictures and who is who, for pushes to use later. */
export function TeamActivityCoordinator() {
  const { isReady, liveActivities } = useTeamPreferences();
  return isReady && liveActivities ? <Coordinator /> : null;
}

function Coordinator() {
  const { wardrobe, activityDesign } = useTeamPreferences();
  const { team } = useTeam();
  const design = shownTeamActivityDesign(activityDesign, wardrobe);
  const pictureSet = `${design}:${teamActivityPictureSet(design, wardrobe)}`;
  const cast = JSON.stringify(teamActivityCast(team.members));
  const publish = useEffectEvent(async (isCurrent: () => boolean) => {
    const pictures = await drawTeamActivityPictures(design, wardrobe, isCurrent);
    if (pictures === null || !isCurrent()) return;
    const config = {
      design,
      pictures,
      cast: teamActivityCast(team.members),
      characters: TEAM_CHARACTERS.length,
    };
    const previous = readTeamActivityConfig();
    saveTeamActivityConfig(config);
    applyTeamActivityConfig(config);
    if (previous?.design === design && previous.pictures === pictures) return;
    repaintAgentLiveActivities();
    removeOldTeamActivityPictures(pictures);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the choices to the widget extension, which can't read the app's state
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      publish(() => current).catch((error: unknown) => {
        console.warn("Could not update the lock screen team", error);
      });
    }, SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the design and everyone's clothes, as one value
    pictureSet,
    cast,
  ]);
  return null;
}
