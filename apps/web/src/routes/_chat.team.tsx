import { createFileRoute } from "@tanstack/react-router";

import { TeamPage } from "../team/TeamPage";

export const Route = createFileRoute("/_chat/team")({
  component: TeamPage,
});
