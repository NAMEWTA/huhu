import { useWebSelection } from "@huhu/workbench/web-location";
import { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import type { HistoryMemory } from "./history/HistoryPanel.js";
import { useProjectWorktrees } from "./WorkspaceWorktrees.js";
import { useWorkspaceTabMemory } from "./workspace-tab-memory.js";
import { locatePane, resolveSavedFocus } from "./pane-tools.js";
import { spaceCanLaunch } from "../shared/space.js";
import { leaves, type WorkspaceTarget } from "../shared/workspace-layout.js";
import { workspaceToolContext } from "./workspace-tool-context.js";
import { useWorkspaceInspectorLayout } from "./workspace-inspector-layout.js";
import {
  parseWorkspaceLocation,
  readSpaceFocus,
  rememberSpaceFocus,
  workspacePaneLocation,
} from "./space-navigation.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";

export function usePaneSelection(home: HomecliState, catalog: WorkspaceCatalog) {
  const {
    engine,
    spaces,
    browserTarget,
    browserRestore,
    browserReturnSpace,
    active,
    aux,
    remoteId,
    desktop,
    sessions,
    selectSpace,
    workspaceActive,
  } = home;
  const { space, workspace, remote, remoteOnline, toolSpace } = catalog;

  const view = space && workspace.data?.spaceId === space.id ? workspace.data : undefined;
  const recovery = space ? home.recoveries[space.id] : null;
  const focusSpaceId = space?.id;
  const savedFocus = useMemo(
    () =>
      focusSpaceId && view ? resolveSavedFocus(view.layout, readSpaceFocus(engine.vaultId, focusSpaceId)) : undefined,
    [engine.vaultId, focusSpaceId, view],
  );
  const tabMemory = useWorkspaceTabMemory({
    vaultId: engine.vaultId,
    connectionGeneration: engine.connectionGeneration,
    space,
    view,
    confirmed:
      !!view &&
      workspace.isSuccess &&
      !workspace.isFetching &&
      !workspace.isError &&
      !home.busy &&
      !home.writeReceipt.current &&
      !home.moveSource,
    active: workspaceActive,
    suspended: !!browserRestore,
    savedFocus,
  });
  const { tabOrder, tab, remembered, currentLeaf, openLeaves, cached } = tabMemory;
  const visibleTabs = tabOrder;
  const currentPaneTarget: WorkspaceTarget | null =
    tab && currentLeaf
      ? { kind: "leaf", tab: tab.id, leaf: currentLeaf.id, ...(currentLeaf.sessionId && { direction: "right" }) }
      : null;
  useWebSelection(
    "homecli",
    browserTarget ?? null,
    restoreBrowserTarget,
    !desktop && workspaceActive && (spaces.isSuccess || spaces.isError),
  );
  useLayoutEffect(() => {
    if (!browserRestore || browserRestore.unavailable || space?.id !== browserRestore.location.spaceId) return;
    const location = browserRestore.location;
    if (location.kind === "space") return;
    if (!workspace.isError && !sessions.isError && (!view || view.spaceId !== space.id || !sessions.isSuccess)) return;
    const session = location.sessionId
      ? sessions.data?.find(({ id, spaceId }) => id === location.sessionId && spaceId === space.id)
      : undefined;
    const savedTab = location.kind === "pane" ? view?.layout.tabs.find(({ id }) => id === location.tab) : undefined;
    const emptyPane =
      location.kind === "pane" &&
      !location.sessionId &&
      savedTab &&
      leaves(savedTab.pane).some(({ id, sessionId }) => id === location.leaf && sessionId === null)
        ? { tab: location.tab, leaf: location.leaf }
        : undefined;
    const placement = session && view ? locatePane(view.layout, session.id) : emptyPane;
    if (!workspace.isError && !sessions.isError && (placement || session)) {
      home.setBrowserRestore(undefined);
      if (placement) {
        tabFocus(placement.tab, placement.leaf, session ? session.id : null, null, false);
      } else if (session) home.openUnplaced(session);
    } else {
      home.setBrowserRestore({ location, unavailable: true });
      home.setError("链接中的会话或分栏当前不可用。");
    }
  }, [browserRestore, space, sessions.data, sessions.isSuccess, sessions.isError, view, workspace.isError]);
  useEffect(() => {
    if (workspaceActive && space && !remoteId && tab && currentLeaf)
      rememberSpaceFocus(engine.vaultId, space.id, {
        tab: tab.id,
        leaf: currentLeaf.id,
        sessionId: currentLeaf.sessionId,
      });
  }, [workspaceActive, engine.vaultId, space?.id, remoteId, tab?.id, currentLeaf?.id, currentLeaf?.sessionId]);
  const canCheckWorktrees = workspaceActive && desktop && !!catalog.branches.data && (!remote || remoteOnline);
  const checkoutListing = useProjectWorktrees(toolSpace, !!remote, canCheckWorktrees);
  const refreshCheckouts = checkoutListing.refetch;
  useEffect(() => {
    if (aux && toolSpace?.id && canCheckWorktrees) void refreshCheckouts({ cancelRefetch: false });
  }, [aux, toolSpace?.id, toolSpace?.revision, canCheckWorktrees, refreshCheckouts]);
  const {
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
  } = workspaceToolContext({
    vaultId: engine.vaultId,
    connectionGeneration: engine.connectionGeneration,
    active,
    placementIntent: home.placementIntent,
    navigation: home.navigation.current,
    space,
    view,
    currentLeaf,
    sessions,
    liveTerminal: home.liveTerminal,
    remote,
    focusedTargetPane: home.focusedTargetPane,
    toolSpace,
    checkoutSelection: home.checkoutSelection,
    checkoutListing,
    targetView: catalog.targetView,
    remoteOnline,
    graphCoreId: catalog.hosts.data?.core?.id,
  });
  const historyMemory = useRef(new Map<string, HistoryMemory>());
  const sidebarId = useId();
  const inspectorId = useId();
  const { body, sidebarWidth, setSidebarWidth, inspector, maxInspector, overlay, setInspectorWidth } =
    useWorkspaceInspectorLayout(engine.vaultId, toolSpace, aux, home.setAux, home.setShowReview);

  function tabFocus(
    tabId: string,
    leafId: string,
    sessionId: string | null,
    zoomId: string | null = null,
    publish = true,
  ) {
    home.setPlacementIntent(undefined);
    if (space && sessionId) home.focusedSessionBySpace.current.set(space.id, sessionId);
    if (!space) return;
    if (publish && !desktop) {
      home.setBrowserRestore(undefined);
      if (!browserTarget || tabId !== tab?.id || leafId !== currentLeaf?.id || active !== sessionId)
        home.setBrowserTarget(workspacePaneLocation(space.id, { tab: tabId, leaf: leafId, sessionId }));
    }
    tabMemory.rememberTabFocus(space, { tab: tabId, leaf: leafId, zoom: zoomId });
    home.setActive(sessionId);
  }

  function restoreBrowserTarget(target: string | null) {
    home.setBrowserTarget(target);
    if (target === null) {
      if (!browserTarget) return;
      browserReturnSpace.current = parseWorkspaceLocation(browserTarget)?.spaceId;
      selectSpace("", false);
      if (home.narrow) home.setNavigationDrawer("open");
      else if (browserReturnSpace.current) {
        [...(home.desktopNavigation.current?.querySelectorAll<HTMLButtonElement>("[data-space-id]") ?? [])]
          .find((button) => button.dataset.spaceId === browserReturnSpace.current)
          ?.focus({ preventScroll: true });
      }
      return;
    }
    home.browserLocationRestored.current = true;
    home.setRestoring(false);
    home.setAux(null);
    home.afterNavigationClose.current = null;
    home.closeNavigation();
    const location = parseWorkspaceLocation(target);
    const destination = catalog.visibleSpaces.find(({ id }) => id === location?.spaceId);
    if (!location || !destination || (location.kind !== "space" && !spaceCanLaunch(destination))) {
      selectSpace("", false);
      home.setError("链接中的工作区当前不可用。");
      return;
    }
    selectSpace(destination.id, false);
    if (location.kind !== "space") home.setBrowserRestore({ location });
  }
  return {
    view,
    recovery,
    tabMemory,
    tabOrder,
    tab,
    remembered,
    currentLeaf,
    openLeaves,
    cached,
    visibleTabs,
    currentPaneTarget,
    canCheckWorktrees,
    checkoutListing,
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
    historyMemory,
    sidebarId,
    inspectorId,
    body,
    sidebarWidth,
    setSidebarWidth,
    inspector,
    maxInspector,
    overlay,
    setInspectorWidth,
    tabFocus,
    restoreBrowserTarget,
  };
}
export type PaneSelection = ReturnType<typeof usePaneSelection>;
