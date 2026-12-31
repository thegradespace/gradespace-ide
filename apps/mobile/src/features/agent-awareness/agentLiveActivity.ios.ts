import type { TeamActivityConfig } from "@t3tools/client-runtime/team-activity";
import { createLiveActivity, type LiveActivityComponent } from "expo-widgets";

import agentActivityLayout, { type AgentActivityProps } from "../../widgets/AgentActivity";
import { readTeamActivityConfig } from "./teamActivityPictures";

function layoutWith(config: TeamActivityConfig | null): LiveActivityComponent<AgentActivityProps> {
  if (config === null) return agentActivityLayout;
  // The layout is source text here, and a push can't carry this phone's choices, so they go inside it.
  const source: string = `(props, environment) => (${String(agentActivityLayout)})({ ...props, team: ${JSON.stringify(config)} }, environment)`;
  return source as unknown as LiveActivityComponent<AgentActivityProps>;
}

let factory: ReturnType<typeof createLiveActivity<AgentActivityProps>> | null = null;

// Registering stores the layout for the widget extension, so it must not happen before the
// saved choices are read: a launch in the background would put the plain layout back.
function agentActivity() {
  factory ??= createLiveActivity("AgentActivity", layoutWith(readTeamActivityConfig()));
  return factory;
}

export function applyTeamActivityConfig(config: TeamActivityConfig) {
  factory = createLiveActivity("AgentActivity", layoutWith(config));
}

export function dismissEndedAgentLiveActivities() {
  agentActivity().dismissEnded();
}

export function getAgentLiveActivities() {
  return agentActivity().getInstances();
}

export function startAgentLiveActivity(props: AgentActivityProps, staleDate?: Date) {
  return agentActivity().start(props, undefined, staleDate);
}
