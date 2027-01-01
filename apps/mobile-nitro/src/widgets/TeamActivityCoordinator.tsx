import { useAtomValue } from "@effect/atom-react";
import { TEAM_CHARACTERS } from "@t3tools/client-runtime/team";
import {
  shownTeamActivityDesign,
  teamActivityCast,
  type TeamActivityConfig,
  teamActivityPictures,
  teamActivityPictureSet,
} from "@t3tools/client-runtime/team-activity";
import { useEffect, useEffectEvent, useRef } from "react";

import { useTeam, useTeamWardrobe } from "../features/team/useTeam.ts";
import { t3Platform } from "../platform/native.ts";
import { preferencesAtom, preferencesLoadedAtom } from "../state/preferences.ts";
import { drawTeamActivityPictures } from "../ui/uikit.ts";

// Past launch, and past the burst of threads arriving with it.
const SETTLE_MS = 2_000;

/** Hands the lock screen its design, its pictures and who is who, for pushes to use later. */
export function TeamActivityCoordinator() {
  const loaded = useAtomValue(preferencesLoadedAtom);
  const enabled = useAtomValue(preferencesAtom, (preferences) => preferences.liveActivitiesEnabled);
  return loaded && enabled ? <Coordinator /> : null;
}

function Coordinator() {
  const chosen = useAtomValue(preferencesAtom, (preferences) => preferences.teamActivityDesign);
  const wardrobe = useTeamWardrobe();
  const { team } = useTeam();
  const design = shownTeamActivityDesign(chosen, wardrobe);
  const pictures = teamActivityPictureSet(design, wardrobe);
  const cast = JSON.stringify(teamActivityCast(team.members));
  const shownPictures = useRef(pictures);
  const lastRun = useRef(Promise.resolve());
  const publish = useEffectEvent(async (isCurrent: () => boolean) => {
    if (design !== "text") {
      const drawings = teamActivityPictures(design, wardrobe);
      await drawTeamActivityPictures(pictures, shownPictures.current, drawings);
      if (!isCurrent()) return;
      shownPictures.current = pictures;
    }
    const config: TeamActivityConfig = {
      design,
      pictures,
      cast: teamActivityCast(team.members),
      characters: TEAM_CHARACTERS.length,
    };
    t3Platform().setWidgetSnapshot("TeamActivity", JSON.stringify(config), []);
    // Plain text needs no pictures, so none are kept once the card has stopped using them.
    if (design === "text") await drawTeamActivityPictures("", "", []);
  });
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      // One at a time: each run deletes the folders it doesn't know, even one being drawn.
      lastRun.current = lastRun.current
        .then(() => (current ? publish(() => current) : undefined))
        .catch((error: unknown) => {
          console.warn("Could not update the lock screen team", error);
        });
    }, SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [
    // The design, everyone's clothes and who is who, each as one value.
    `${design}:${pictures}:${cast}`,
  ]);
  return null;
}
