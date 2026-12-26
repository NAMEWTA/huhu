import type { WorktreeListing, WorktreeLocation } from "../engine/project-worktrees.js";
import type { Space } from "../shared/space.js";
import { leaves, type PaneLeaf, type WorkspaceView } from "../shared/workspace-layout.js";
import type { LiveTerminalSelection } from "./LiveWorkspaceTerminal.js";
import type { WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import { locatePane, paneCheckout, paneToolKey, type PaneContext } from "./pane-tools.js";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";

type WorkspaceToolInput = {
  vaultId: string;
  connectionGeneration: number;
  active: string | null;
  placementIntent: { id: string; spaceId: string; navigation: number } | undefined;
  navigation: number;
  space: Space | null;
  view: WorkspaceView | undefined;
  currentLeaf: PaneLeaf | undefined;
  sessions: { data?: readonly Session[] | undefined; isSuccess: boolean; isError: boolean };
  liveTerminal: LiveTerminalSelection | null;
  remote: Space | undefined;
  focusedTargetPane: { spaceId: string; pane: PaneContext } | undefined;
  toolSpace: Space | null;
  checkoutSelection: WorktreeLocation | undefined;
  checkoutListing: { data?: WorktreeListing | undefined; isFetching: boolean; isError: boolean };
  targetView: { data?: WorkspaceView | undefined };
  remoteOnline: boolean;
  graphCoreId: string | undefined;
};

/** Read-only ownership of the currently displayed tool pane, independently of
 * mutations, navigation state, and query effects. A missing or pending checkout
 * never becomes an implicit authorization to display a different directory.
 */
export function workspaceToolContext({
  vaultId,
  connectionGeneration,
  active,
  placementIntent,
  navigation,
  space,
  view,
  currentLeaf,
  sessions,
  liveTerminal,
  remote,
  focusedTargetPane,
  toolSpace,
  checkoutSelection,
  checkoutListing,
  targetView,
  remoteOnline,
  graphCoreId,
}: WorkspaceToolInput) {
  const detached =
    !remote &&
    active &&
    placementIntent?.id === active &&
    placementIntent.navigation === navigation &&
    placementIntent.spaceId === space?.id &&
    view &&
    !locatePane(view.layout, active)
      ? active
      : null;
  const localId = detached ?? currentLeaf?.sessionId;
  const localSession = space && sessions.data?.find(({ id, spaceId }) => id === localId && spaceId === space.id);
  const paneContext: PaneContext | undefined = liveTerminal
    ? {
        leaf: liveTerminal.agent.id,
        sessionId: liveTerminal.agent.sessionId ?? liveTerminal.agent.id,
        cwd: liveTerminal.agent.cwd,
      }
    : remote
      ? focusedTargetPane?.spaceId === remote.id
        ? focusedTargetPane.pane
        : undefined
      : detached || currentLeaf
        ? {
            leaf: detached ? `session:${detached}` : currentLeaf!.id,
            sessionId: localId ?? null,
            cwd: localSession?.cwd,
            generation: localSession?.generation,
          }
        : undefined;
  const observedDirectory = paneContext?.cwd;
  const explicitCheckout =
    checkoutSelection?.spaceId === toolSpace?.id && checkoutSelection?.spaceRevision === toolSpace?.revision
      ? checkoutSelection?.worktree
      : undefined;
  const projectTrees = checkoutListing.data?.worktrees;
  const checkout = paneCheckout(toolSpace?.root ?? "", observedDirectory, projectTrees, explicitCheckout);
  const { tree: currentCheckout, checkoutRoot } = checkout;
  const checkoutPending =
    !explicitCheckout &&
    ((checkout.unavailable && checkoutListing.isFetching) ||
      Boolean(
        paneContext?.sessionId &&
        !observedDirectory &&
        (remote ? remoteOnline : !sessions.isSuccess && !sessions.isError),
      ) ||
      Boolean(
        remote &&
        !paneContext &&
        targetView.data?.layout.tabs.some(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId)),
      ));
  const checkoutUnavailable =
    checkout.unavailable ||
    checkoutPending ||
    Boolean(checkoutRoot && checkoutListing.isError) ||
    Boolean(paneContext?.sessionId && !observedDirectory && !explicitCheckout);
  const toolKey = toolSpace ? paneToolKey(vaultId, toolSpace, paneContext, checkoutRoot) : "";
  const directoryScope = [
    vaultId,
    connectionGeneration,
    remote ? "target" : "local",
    toolSpace?.machineId,
    toolSpace?.id,
    toolSpace?.revision,
    checkoutRoot ?? toolSpace?.root,
  ];
  const directoryKey = JSON.stringify([...directoryScope, graphCoreId]);
  // 本机记录来自目录。Core 信息晚到时重新核对来源，仍从同一目录恢复浏览位置。
  const localHistoryKey = JSON.stringify(directoryScope);
  const checkoutLanding =
    explicitCheckout && explicitCheckout.root !== worktreeForDirectory(projectTrees ?? [], observedDirectory)?.root
      ? currentCheckout
      : undefined;
  return {
    detached,
    paneContext,
    observedDirectory,
    explicitCheckout,
    projectTrees,
    checkout,
    currentCheckout,
    checkoutRoot,
    checkoutPending,
    checkoutUnavailable,
    toolKey,
    directoryKey,
    localHistoryKey,
    graphCoreId,
    checkoutLanding,
  };
}
