import { useAtomValue } from "@effect/atom-react";
import { buildTeam, isTeamView, type Team, type TeamView } from "@t3tools/client-runtime/team";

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
  return { team: buildTeam({ threads, projects, computers, nowMs }), nowMs };
}

export function useTeamView(): TeamView {
  const view = useClientSettings((settings) => settings.teamView);
  return isTeamView(view) ? view : "office";
}
