import { useAtomValue } from "@effect/atom-react";
import {
  buildTeam,
  isTeamView,
  type Team,
  type TeamView,
  type TeamWardrobe,
} from "@t3tools/client-runtime/team";

import { useNowMinute } from "../hooks/useNowMinute";
import { useClientSettings } from "../hooks/useSettings";
import { useProjects, useQuietThreadShells } from "../state/entities";
import { environmentSummaries } from "../state/presentation";

/** The team as the thread list knows it, with the minute it was worked out for. */
export function useTeam(): { readonly team: Team; readonly nowMs: number } {
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const computers = useAtomValue(environmentSummaries.environmentsAtom);
  const nowMs = Date.parse(`${useNowMinute()}:00Z`);
  const wardrobe = useTeamWardrobe();
  return { team: buildTeam({ threads, projects, computers, nowMs, wardrobe }), nowMs };
}

export function useTeamWardrobe(): TeamWardrobe {
  const teamOutfit = useClientSettings((settings) => settings.teamOutfit);
  const teamOwnOutfits = useClientSettings((settings) => settings.teamOwnOutfits);
  const teamLook = useClientSettings((settings) => settings.teamLook);
  return { teamLook, teamOutfit, teamOwnOutfits };
}

export function useTeamView(): TeamView {
  const view = useClientSettings((settings) => settings.teamView);
  return isTeamView(view) ? view : "office";
}
