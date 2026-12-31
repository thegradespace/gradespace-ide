import { useAtomValue } from "@effect/atom-react";
import { minuteTick } from "@t3tools/client-runtime/clock";
import {
  buildTeam,
  isTeamView,
  type Team,
  type TeamMember,
  type TeamView,
  type TeamWardrobe,
} from "@t3tools/client-runtime/team";
import { type StackNavigationProp, useNavigation } from "nitro-ui-navigation";
import { useSyncExternalStore } from "react";

import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { preferencesAtom } from "../../state/preferences.ts";
import { environmentSummariesAtom } from "../../state/threadList.ts";
import { environmentProjects, environmentThreadShells } from "../../state/threads.ts";

/** The team as the thread list knows it, with the minute it was worked out for. */
export function useTeam(): { readonly team: Team; readonly nowMs: number } {
  const threads = useAtomValue(environmentThreadShells.quietThreadShellsAtom);
  const projects = useAtomValue(environmentProjects.projectsAtom);
  const computers = useAtomValue(environmentSummariesAtom);
  const minute = useSyncExternalStore(minuteTick.subscribe, minuteTick.getSnapshot);
  // The snapshot is UTC without its offset, which Date.parse would read as local time.
  const nowMs = Date.parse(`${minute}:00Z`);
  const wardrobe = useTeamWardrobe();
  return { team: buildTeam({ threads, projects, computers, nowMs, wardrobe }), nowMs };
}

export function useTeamWardrobe(): TeamWardrobe {
  const { teamLook, teamOutfit, teamOwnOutfits } = useAtomValue(preferencesAtom);
  return { teamLook, teamOutfit, teamOwnOutfits };
}

export function useTeamView(): TeamView {
  const view = useAtomValue(preferencesAtom, (preferences) => preferences.teamView);
  return isTeamView(view) ? view : "office";
}

/** What the agent says: only things its thread states, never a guess at its current step. */
export function useTeamNote(member: TeamMember): string | null {
  const m = useMessages();
  return member.error ?? (member.note === null ? null : m(member.note));
}

export function useTeamNavigation() {
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  return {
    openThread: (member: TeamMember) =>
      navigation.push("Thread", {
        ...member.ref,
        title: member.title,
        subtitle: member.projectTitle ?? "",
      }),
    openMember: (member: TeamMember) =>
      navigation.push("TeamMember", { ...member.ref, title: member.character.name }),
    openTeam: () => navigation.push("Team"),
  };
}
