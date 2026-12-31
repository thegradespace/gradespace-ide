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
  const chosen = useAtomValue(preferencesAtom, (preferences) => preferences.teamActivityDesign);
  const wardrobe = useTeamWardrobe();
  const { team } = useTeam();
  const design = shownTeamActivityDesign(chosen, wardrobe);
  const pictures = teamActivityPictureSet(design, wardrobe);
  const cast = JSON.stringify(teamActivityCast(team.members));
  const shownPictures = useRef(pictures);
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
  });
  useEffect(() => {
    if (!loaded) return;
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
    loaded,
    // The design, everyone's clothes and who is who, each as one value.
    `${design}:${pictures}:${cast}`,
  ]);
  return null;
}
