import { useAtomValue } from "@effect/atom-react";
import {
  buildTeam,
  isTeamView,
  type Team,
  type TeamMember,
  type TeamView,
} from "@t3tools/client-runtime/team";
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
  return { team: buildTeam({ threads, projects, computers, nowMs }), nowMs };
}

export function useTeamPreferences() {
  const result = useAtomValue(mobilePreferencesAtom);
  const save = useAtomCommand(saveMobilePreferences, { reportFailure: false });
  const preferences = AsyncResult.isSuccess(result) ? result.value : {};
  const view: TeamView = isTeamView(preferences.teamView) ? preferences.teamView : "office";
  return {
    view,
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
