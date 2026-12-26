import { createRequestId, onOpenAgentSessionRequest, registerExitParticipant, type ExitRequest } from "@huhu/workbench";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import { locatePane } from "./pane-tools.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { sessionPlacement } from "../shared/workspace-layout.js";
import { useScopedToolCounts } from "./workspace-inspector-layout.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";

export function useWorkspaceFocus(home: HomecliState, catalog: WorkspaceCatalog, panes: PaneSelection) {
  const {
    engine,
    qc,
    spaces,
    openUnplaced,
    requestedSession,
    pendingLaunchFocus,
    focusTarget,
    moveSource,
    writeReceipt,
    navigation,
    fileLink,
    sessions,
    registerLeaveGuard,
    workspaceActive,
  } = home;
  const { temporary, space, workspace, toolSpace } = catalog;
  const { view, paneContext, observedDirectory, projectTrees, checkoutUnavailable, toolKey, tabFocus } = panes;

  const { currentToolKey, countFiles, countChanges, countReviewComments, countFor } = useScopedToolCounts(toolKey);
  const selectedLink = fileLink?.scope === toolKey ? fileLink : undefined;
  const moving = moveSource?.spaceId === space?.id ? moveSource : null;
  const zoom = panes.openLeaves.find(({ id }) => id === panes.remembered?.zoom)?.id ?? null;
  const directoryFocus = useRef(new Map<string, string>());
  const focusKey = (item: Space, root: string) =>
    JSON.stringify([engine.vaultId, catalog.hosts.data?.core?.id, item.machineId, item.id, item.revision, root]);
  useLayoutEffect(() => {
    if (!workspaceActive || !toolSpace || !paneContext?.sessionId || !observedDirectory || checkoutUnavailable) return;
    const actual = worktreeForDirectory<{ root: string }>(
      projectTrees ?? [{ root: toolSpace.root }],
      observedDirectory,
    );
    if (actual) directoryFocus.current.set(focusKey(toolSpace, actual.root), paneContext.sessionId);
  }, [workspaceActive, toolSpace, paneContext?.sessionId, observedDirectory, projectTrees, checkoutUnavailable]);
  const writable = Boolean(view?.writable && !home.busy && !workspace.isError);
  const editable = writable && !workspace.isFetching;
  const canOpenLocalLaunch = writable && catalog.boundSpace && !checkoutUnavailable;

  useEffect(() => {
    const check = (request: ExitRequest) => {
      if (request.signal.aborted) return false;
      const pending = writeReceipt.current;
      return pending ? request.waitForUser(pending) : true;
    };
    const exit = registerExitParticipant(check);
    const leave = registerLeaveGuard?.(check);
    return () => {
      leave?.();
      exit();
    };
  }, [registerLeaveGuard]);

  useEffect(() => {
    if (!moving) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || writeReceipt.current) return;
      event.preventDefault();
      home.setMoveSource(null);
      if (space) panes.tabMemory.rememberSelection(space, { tab: moving.tab, leaf: moving.leaf.id, zoom: null });
      home.setActive(moving.leaf.sessionId);
      home.setFocusTarget(moving.leaf.id);
    };
    const onBlur = () => cancelMove();
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("blur", onBlur);
    };
  }, [moving]);

  const focusPlacedPane = useCallback(() => {
    if (!focusTarget || !workspaceActive) return;
    const pane = [...(panes.body.current?.querySelectorAll<HTMLElement>("[data-pane-id]") ?? [])].find(
      (element) => element.dataset.paneId === focusTarget,
    );
    if (!pane || pane.hidden || pane.closest("[inert], [hidden]")) return;
    if (pane.ownerDocument.querySelector("dialog[data-testid='launch-menu'][open]")) return;
    (pane.querySelector<HTMLElement>(".xterm-helper-textarea") ?? pane).focus({ preventScroll: true });
    if (pane.contains(pane.ownerDocument.activeElement)) home.setFocusTarget(null);
  }, [focusTarget, workspaceActive]);
  useLayoutEffect(focusPlacedPane, [focusPlacedPane, panes.tab]);

  useLayoutEffect(() => {
    const pending = pendingLaunchFocus.current;
    if (!pending?.trigger) return;
    const trigger = pending.trigger;
    const document = trigger.ownerDocument;
    // A dismissed dialog can still contain the focused input until React unmounts it.
    const hasOtherFocus = (target: EventTarget | null) => {
      if (
        !(target instanceof Element) ||
        target === trigger ||
        target === document.body ||
        target === document.documentElement
      )
        return false;
      const dialog = target.closest<HTMLDialogElement>("dialog[data-testid='launch-menu']");
      return !dialog || (dialog.open && !dialog.hasAttribute("data-closing"));
    };
    if (
      home.menu ||
      !workspaceActive ||
      pending.navigation !== navigation.current ||
      !trigger.isConnected ||
      trigger.closest("[hidden], [inert]") ||
      hasOtherFocus(document.activeElement)
    ) {
      pendingLaunchFocus.current = null;
      return;
    }
    // The invoker can become available again after the dialog closes.
    if (!trigger.disabled) {
      pendingLaunchFocus.current = null;
      trigger.focus({ preventScroll: true });
      return;
    }
    const cancelOnFocusMove = (event: FocusEvent) => {
      if (hasOtherFocus(event.target)) pendingLaunchFocus.current = null;
    };
    document.addEventListener("focusin", cancelOnFocusMove);
    return () => document.removeEventListener("focusin", cancelOnFocusMove);
  });

  useEffect(
    () =>
      onOpenAgentSessionRequest((request) => {
        if (request.vaultId !== engine.vaultId) return;
        ++navigation.current;
        home.setRemoteId(null);
        home.clearLiveTerminal();
        home.setSessionPage(undefined);
        home.setRequestedSession(request);
        home.setSpaceId(request.spaceId);
        home.setMenu(null);
        home.setMoveSource(null);
        home.setError(null);
        void qc.invalidateQueries({
          predicate: (q) =>
            q.queryKey[0] === engine.vaultId &&
            ["homecli.sessions.list", "homecli.layout.local.get"].includes(String(q.queryKey[1])),
        });
      }),
    [engine.vaultId, qc],
  );

  useEffect(() => {
    if (!requestedSession || spaces.isFetching || !spaces.data) return;
    if (sessions.isFetching || (requestedSession.spaceId.startsWith("space-task") && sessions.isLoading)) return;
    if (
      !temporary.has(requestedSession.spaceId) &&
      !spaces.data.some((item) => item.id === requestedSession.spaceId && !item.hidden && spaceCanLaunch(item))
    ) {
      home.setError("原会话的工作区已不可用");
      home.setRequestedSession(null);
      return;
    }
    if (space?.id !== requestedSession.spaceId || sessions.isFetching || workspace.isFetching) return;
    if (sessions.isError || workspace.isError) {
      home.setError("无法核对原会话，请刷新工作区。");
      home.setRequestedSession(null);
      return;
    }
    if (!sessions.isSuccess || !workspace.isSuccess || !view) return;
    const session = sessions.data?.find(
      ({ id, spaceId }) => id === requestedSession.sessionId && spaceId === requestedSession.spaceId,
    );
    const exact = requestedSession.exact;
    if (exact) {
      const placement = locatePane(view.layout, exact.sessionId);
      if (
        session?.state !== "running" ||
        session.terminalId !== exact.terminalId ||
        session.generation !== exact.generation
      ) {
        home.setError("原会话已变化，请从历史重新查询");
      } else if (placement) {
        tabFocus(placement.tab, placement.leaf, session.id);
        home.setFocusTarget(placement.leaf);
        home.setLivePaneFocus({ leaf: placement.leaf, request: createRequestId() });
      } else if (exact.tab === null && exact.leaf === null) {
        openUnplaced(session);
      } else home.setError("原会话的分栏已变化，请从历史重新查询");
    } else if (!session) home.setError("未找到原会话。可以重连后从任务重试定位。");
    else {
      const placement = sessionPlacement(view.layout, session.id);
      if (placement) {
        tabFocus(placement.tab, placement.leaf, session.id);
        home.setFocusTarget(placement.leaf);
      } else openUnplaced(session);
    }
    home.setRequestedSession(null);
  }, [
    requestedSession,
    temporary,
    sessions.isLoading,
    spaces.data,
    spaces.isFetching,
    space?.id,
    sessions.data,
    sessions.isSuccess,
    sessions.isFetching,
    sessions.isError,
    view,
    workspace.isSuccess,
    workspace.isFetching,
    workspace.isError,
  ]);

  function cancelMove() {
    if (!moving || writeReceipt.current) return;
    home.setMoveSource(null);
    tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
    home.setFocusTarget(moving.leaf.id);
  }
  return {
    currentToolKey,
    countFiles,
    countChanges,
    countReviewComments,
    countFor,
    selectedLink,
    moving,
    zoom,
    directoryFocus,
    focusKey,
    editable,
    canOpenLocalLaunch,
    focusPlacedPane,
    cancelMove,
  };
}
export type WorkspaceFocus = ReturnType<typeof useWorkspaceFocus>;
