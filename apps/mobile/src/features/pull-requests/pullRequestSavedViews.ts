import type { Preferences, PullRequestSavedView } from "../../persistence/mobile-preferences";

import { pullRequestViewMatches as sharedPullRequestViewMatches } from "@t3tools/client-runtime/pull-request-list";

import { sharedPullRequestListControls } from "./pullRequestList";

export type PullRequestSavedViewScope = Pick<
  PullRequestSavedView,
  "environmentId" | "controls" | "query"
>;

export function pullRequestViewMatches(
  view: PullRequestSavedViewScope,
  scope: PullRequestSavedViewScope,
) {
  const shared = (value: PullRequestSavedViewScope) => ({
    ...value,
    controls: sharedPullRequestListControls(value.controls),
  });
  return (
    view.controls.involvement === scope.controls.involvement &&
    sharedPullRequestViewMatches(shared(view), shared(scope))
  );
}

/** Apply environment and controls in one preference write, retaining other environments' controls. */
export function pullRequestSavedViewPreferences(current: Preferences, view: PullRequestSavedView) {
  return {
    pullRequestListFilters: {
      environmentId: view.environmentId,
      controls: {
        ...current.pullRequestListFilters?.controls,
        [view.environmentId ?? ""]: view.controls,
      },
    },
  };
}
