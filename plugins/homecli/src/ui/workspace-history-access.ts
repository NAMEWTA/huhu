import { useCapability } from "@huhu/workbench";
import { spaceCanLaunch, type Space } from "../shared/space.js";

type HistoryAccess = {
  space: Space | null | undefined;
  selectedSpaceId: string | undefined;
  toolsDisabled: boolean;
  desktop: boolean;
  remote: boolean;
  remoteOnline: boolean;
  scopeError: boolean;
  branchesError: boolean;
  branchesLoading: boolean;
  canCheckWorktrees: boolean;
  worktreesError: boolean;
  worktreesReady: boolean;
  workspaceActive: boolean;
  drawerOpen: boolean;
  checkoutUnavailable: boolean;
  checkoutRoot: string | undefined;
};

/** One read-only directory-scoped history projection, shared by navigation and the inspector. */
export function useWorkspaceHistoryAccess(input: HistoryAccess) {
  const historyDisabled =
    input.selectedSpaceId === undefined || input.selectedSpaceId !== input.space?.id || input.toolsDisabled;
  const historyUnavailable =
    !spaceCanLaunch(input.space) ||
    input.scopeError ||
    input.branchesError ||
    (input.canCheckWorktrees && input.worktreesError);
  const historyPending =
    input.desktop &&
    (!input.remote || input.remoteOnline) &&
    (input.branchesLoading || (input.canCheckWorktrees && !input.worktreesReady));
  const countHistory =
    input.workspaceActive &&
    input.drawerOpen &&
    !historyDisabled &&
    !input.remote &&
    !input.checkoutUnavailable &&
    !historyUnavailable &&
    !historyPending;
  const historyTotal = useCapability<{ total: number }>(
    "homecli.history.local.list",
    { spaceId: input.space?.id, checkoutRoot: input.checkoutRoot, allSpaces: false, offset: 0, limit: 1 },
    { enabled: countHistory },
  );
  const historyCount =
    countHistory && historyTotal.isSuccess && !historyTotal.isFetching ? historyTotal.data.total : undefined;
  return { historyDisabled, historyUnavailable, historyPending, historyCount };
}
