import { useAtomValue } from "@effect/atom-react";
import {
  buildTeam,
  DEFAULT_TEAM_WARDROBE,
  dressTeam,
  dressTeamMember,
  isTeamView,
  type Team,
  type TeamLook,
  type TeamMember,
  type TeamOutfit,
  type TeamView,
  type TeamWardrobe,
} from "@t3tools/client-runtime/team";
import type { TeamActivityDesign } from "@t3tools/client-runtime/team-activity";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useMessages } from "gt-react-native";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { useNowMinuteMs } from "../../lib/clock";
import { useProjects } from "../../state/entities";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { environmentSummariesAtom } from "../../state/presentation";
import { environmentThreadShells } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";

/** The team as the thread list knows it, with the minute it was worked out for. */
export function useTeam(): { readonly team: Team; readonly nowMs: number } {
  const threads = useAtomValue(environmentThreadShells.quietThreadShellsAtom);
  const projects = useProjects();
  const computers = useAtomValue(environmentSummariesAtom);
  const nowMs = useNowMinuteMs();
  const { wardrobe } = useTeamPreferences();
  return { team: buildTeam({ threads, projects, computers, nowMs, wardrobe }), nowMs };
}

export function useTeamPreferences() {
  const result = useAtomValue(mobilePreferencesAtom);
  const save = useAtomCommand(saveMobilePreferences, { reportFailure: false });
  const preferences = AsyncResult.isSuccess(result) ? result.value : {};
  const view: TeamView = isTeamView(preferences.teamView) ? preferences.teamView : "office";
  const wardrobe: TeamWardrobe = {
    teamLook: preferences.teamLook ?? DEFAULT_TEAM_WARDROBE.teamLook,
    teamOutfit: preferences.teamOutfit ?? DEFAULT_TEAM_WARDROBE.teamOutfit,
    teamOwnOutfits: preferences.teamOwnOutfits ?? DEFAULT_TEAM_WARDROBE.teamOwnOutfits,
  };
  return {
    view,
    wardrobe,
    isReady: AsyncResult.isSuccess(result),
    liveActivities: preferences.liveActivitiesEnabled !== false,
    activityDesign: preferences.teamActivityDesign,
    setActivityDesign: (teamActivityDesign: TeamActivityDesign) =>
      void save({ teamActivityDesign }),
    setLook: (teamLook: TeamLook) => void save({ teamLook }),
    dressEveryone: (outfit: TeamOutfit) => void save(dressTeam(outfit)),
    dress: (name: string, outfit: TeamOutfit) => void save(dressTeamMember(wardrobe, name, outfit)),
    ledge: preferences.teamLedge === true,
    setView: (teamView: TeamView) => void save({ teamView }),
    setLedge: (teamLedge: boolean) => void save({ teamLedge }),
  };
}

/** What the agent says: only things its thread states, never a guess at its current step. */
export function useTeamNote(member: TeamMember): string | null {
  const m = useMessages();
  return member.error ?? (member.note === null ? null : m(member.note));
}

export function useOpenTeamThread() {
  const selectDetail = useSelectWorkspaceDetail();
  return (ref: ScopedThreadRef) =>
    selectDetail({
      name: "Thread",
      params: { environmentId: String(ref.environmentId), threadId: String(ref.threadId) },
    });
}
