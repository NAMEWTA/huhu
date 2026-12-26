import type { TerminalControl } from "@huhu/ui/terminal";
import { createRequestId } from "@huhu/workbench";
import { useEffect, useRef } from "react";
import { useWorkspaceTabs } from "./WorkspaceTabs.js";
import type { WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import {
  closeWorkspace,
  pendingClose,
  closeDestination,
  describeCloseResults,
  type CloseRequest,
  type CloseSelection,
} from "./workspace-close.js";
import {
  leaves,
  movePane,
  sessionPlacement,
  type PaneDrop,
  type PaneLeaf,
  type SpaceLayout,
  type WorkspaceView,
} from "../shared/workspace-layout.js";
import { rememberSpaceFocus } from "./space-navigation.js";
import { SessionMarker } from "./SessionMarker.js";
import { sessionStatus, workspaceTabDisplay } from "./workspace-session-presentation.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";
import type { WorkspaceLaunch } from "./useWorkspaceLaunch.js";

export function usePaneChanges(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  focus: WorkspaceFocus,
  launches: WorkspaceLaunch,
) {
  const {
    engine,
    qc,
    placementIntent,
    closeWaiting,
    writeReceipt,
    navigation,
    liveTerminal,
    terminalControls,
    sessions,
    dismissMenu,
    workspaceActive,
  } = home;
  const { space, remote, toolSpace, agentRows, list } = catalog;
  const { view, tabMemory, tab, currentLeaf, detached, tabFocus } = panes;
  const { moving, editable } = focus;

  // 定期在真实 Core 中核对待确认启动和运行中的会话。
  const anyRunning = catalog.allSessions.some(
    (s) => s.state === "running" || s.state === "launching" || s.state === "unknown",
  );
  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(
      () =>
        void qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "homecli.sessions.list",
        }),
      5000,
    );
    return () => clearInterval(id);
  }, [anyRunning, engine.vaultId, qc]);
  const currentSession = detached ?? currentLeaf?.sessionId;
  const cur = list.find((s) => s.id === currentSession) ?? null;
  const reviewControl =
    currentLeaf?.sessionId === currentSession && currentLeaf ? terminalControls.get(currentLeaf.id) : undefined;

  function updateTerminalControl(viewId: string, control: TerminalControl | undefined) {
    home.setTerminalControls((previous) => {
      const next = new Map(previous);
      if (control) next.set(viewId, control);
      else next.delete(viewId);
      return next;
    });
  }

  const stateBadge = (s: Session) => <SessionMarker {...sessionStatus(s, agentRows)} text />;

  type Destination = { tab: string; leaf: PaneLeaf };

  async function commitWorkspace(
    operation: () => Promise<WorkspaceView>,
    onSaved?: (view: WorkspaceView) => Destination | null,
    remember = launches.rememberWorkspace,
  ) {
    if (writeReceipt.current) return false;
    const generation = navigation.current;
    const finish = launches.beginWrite();
    let confirmed = false;
    home.setError(null);
    try {
      const view = await operation();
      await remember(view);
      confirmed = true;
      if (navigation.current === generation && onSaved) {
        const focus = onSaved(view);
        home.setActive(focus?.leaf.sessionId ?? null);
        const owner =
          toolSpace?.id === view.spaceId
            ? toolSpace
            : space?.id === view.spaceId
              ? space
              : [...catalog.availableSpaces, ...(catalog.remoteSpaces.data ?? [])].find(
                  ({ id }) => id === view.spaceId,
                );
        if (owner)
          tabMemory.rememberSelection(owner, focus ? { tab: focus.tab, leaf: focus.leaf.id, zoom: null } : null);
        home.setFocusTarget(focus?.leaf.id ?? null);
      }
      return true;
    } catch (e) {
      if (navigation.current === generation) home.setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      finish(confirmed);
      void catalog.refresh();
    }
  }

  function edit(basis: WorkspaceView, layout: SpaceLayout, focus?: Destination, spaceRevision?: number) {
    return commitWorkspace(
      () =>
        engine.call<WorkspaceView>(
          "homecli.layout.local.save",
          {
            spaceId: basis.spaceId,
            baseVersion: basis.version,
            layout,
            ...(spaceRevision === undefined ? {} : { spaceRevision }),
          },
          { write: true },
        ),
      focus ? () => focus : undefined,
    );
  }

  const opening = useRef("");
  useEffect(() => {
    if (
      !detached ||
      remote ||
      !space ||
      !view ||
      !editable ||
      !cur ||
      cur.state !== "running" ||
      liveTerminal ||
      closeWaiting.current ||
      !workspaceActive
    )
      return;
    if (placementIntent?.generation !== cur.generation) {
      home.setError("会话代次已变化，请重新选择。");
      home.setPlacementIntent(undefined);
      home.setActive(null);
      return;
    }
    const key = JSON.stringify([space.machineId, space.id, cur.id, cur.generation, view.version, navigation.current]);
    if (opening.current === key) return;
    opening.current = key;
    const id = cur.id;
    void commitWorkspace(
      () =>
        engine.call<WorkspaceView>(
          "homecli.layout.local.place",
          {
            spaceId: space.id,
            baseVersion: view.version,
            sessionId: id,
            generation: cur.generation,
            placementId: createRequestId(),
          },
          { write: true },
        ),
      (saved) => {
        const placement = sessionPlacement(saved.layout, id);
        const entry = saved.layout.tabs.find((item) => item.id === placement?.tab);
        const leaf = entry && leaves(entry.pane).find((item) => item.id === placement?.leaf);
        if (!leaf || !placement) return null;
        tabFocus(placement.tab, leaf.id, id);
        return { tab: placement.tab, leaf };
      },
    );
  }, [detached, remote, space, view, editable, cur, liveTerminal, engine, placementIntent, workspaceActive]);

  useEffect(() => {
    if (!workspaceActive) {
      ++navigation.current;
      home.setPeek(undefined);
      home.setMoveSource(null);
    }
  }, [workspaceActive]);
  const closeKey = JSON.stringify(["homecli.close", engine.vaultId, space?.machineId, space?.id]);
  const pending = pendingClose(closeKey, view?.layout);
  function invalidateSelection(id: string) {
    ++navigation.current;
    home.setPlacementIntent(undefined);
    home.setActive(null);
    home.setRequestedSession(null);
    home.setBrowserRestore(undefined);
    home.setRemoteFocus(undefined);
    home.setLivePaneFocus(undefined);
    home.setFocusTarget(null);
    home.setMoveSource(null);
    home.lastLiveBySpace.current.delete(id);
    home.focusedSessionBySpace.current.delete(id);
    home.attachRequest.current?.abort();
    dismissMenu(false);
    if (!home.desktop) home.setBrowserTarget(id);
  }
  async function requestClose(selection: CloseSelection, inspect = false): Promise<boolean> {
    if (!view || !editable || closeWaiting.current) return false;
    if (
      pending &&
      !inspect &&
      (selection.kind === "space" || JSON.stringify(pending.selection) === JSON.stringify(selection))
    )
      return requestClose(pending.selection, true);
    closeWaiting.current = true;
    reconciled.current = closeKey;
    invalidateSelection(view.spaceId);
    const controls: Record<string, string> = {};
    const observers: string[] = [];
    for (const { pane } of view.layout.tabs)
      for (const leaf of leaves(pane)) {
        if (!leaf.sessionId) continue;
        const control = terminalControls.get(leaf.id);
        if (control?.canInput) controls[leaf.sessionId] = control.id;
        else if (control && !control.canInput) observers.push(leaf.sessionId);
      }
    const generations = inspect
      ? pending?.generations
      : Object.fromEntries(list.flatMap((s) => (s.generation ? [[s.id, s.generation]] : [])));
    const request: CloseRequest = {
      spaceId: view.spaceId,
      baseVersion: view.version,
      selection,
      controls,
      observers,
      generations,
    };
    try {
      return await commitWorkspace(
        async () => {
          const { results, ...saved } = await closeWorkspace(engine, false, request, closeKey, inspect);
          home.setNotice(describeCloseResults(results) || null);
          return saved;
        },
        (saved) => {
          const focus = closeDestination(view.layout, saved.layout, tab?.id, currentLeaf?.id);
          rememberSpaceFocus(
            engine.vaultId,
            view.spaceId,
            focus ? { tab: focus.tab, leaf: focus.leaf.id, sessionId: focus.leaf.sessionId } : null,
          );
          if (focus) tabFocus(focus.tab, focus.leaf.id, focus.leaf.sessionId);
          else home.setShowReview(false);
          return focus;
        },
      );
    } finally {
      closeWaiting.current = false;
    }
  }
  const reconciled = useRef("");
  useEffect(() => {
    if (
      !workspaceActive ||
      !pending ||
      remote ||
      !view ||
      !editable ||
      !sessions.isSuccess ||
      reconciled.current === closeKey
    )
      return;
    reconciled.current = closeKey;
    void requestClose(pending.selection, true);
  }, [closeKey, view, editable, remote, sessions.isSuccess, workspaceActive]);

  function moveTo(leaf: string, direction: PaneDrop) {
    if (!view || !tab || !moving || writeReceipt.current) return;
    const restoreSource = () => {
      const source = view.layout.tabs.find(({ id }) => id === moving.tab);
      if (
        !source ||
        !leaves(source.pane).some(({ id, sessionId }) => id === moving.leaf.id && sessionId === moving.leaf.sessionId)
      )
        return;
      tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
      home.setFocusTarget(moving.leaf.id);
    };
    if (moving.version !== view.version) {
      home.setError("工作区布局已更新，请重新选择要移动的分栏。");
      restoreSource();
      home.setMoveSource(null);
      return;
    }
    const next = movePane(
      view.layout,
      { tab: moving.tab, leaf: moving.leaf.id },
      { tab: tab.id, leaf },
      direction,
      createRequestId(),
    );
    if (next === view.layout) return;
    const generation = navigation.current;
    void edit(view, next, { tab: tab.id, leaf: moving.leaf }).then((saved) => {
      if (!saved && navigation.current === generation) restoreSource();
      home.setMoveSource(null);
    });
  }

  function selectTab(id: string) {
    const destination = panes.tabOrder.find((entry) => entry.id === id);
    if (!destination) return false;
    ++navigation.current;
    home.setBrowserRestore(undefined);
    home.setShowReview(false);
    home.setRequestedSession(null);
    dismissMenu(false);
    const previous = tabMemory.focusFor(id);
    const leavesInTab = leaves(destination.pane);
    const target = leavesInTab.find(({ id }) => id === previous?.leaf) ?? leavesInTab[0]!;
    tabFocus(id, target.id, target.sessionId, previous?.zoom ?? null);
    if (target.sessionId) home.setCheckoutSelection(undefined);
    return true;
  }

  const tabTools = useWorkspaceTabs(
    JSON.stringify([engine.vaultId, space?.machineId, space?.id, space?.revision]),
    view?.layout,
    editable && !moving,
    (layout) => {
      if (view) void edit(view, layout);
    },
  );

  const tabDisplay = (entry: SpaceLayout["tabs"][number]) =>
    workspaceTabDisplay({
      entry,
      activeTabId: tab?.id,
      currentLeaf,
      sessions: list,
      agents: agentRows,
      focusFor: tabMemory.focusFor,
      nameFor: tabTools.name,
    });
  return {
    currentSession,
    cur,
    reviewControl,
    updateTerminalControl,
    stateBadge,
    commitWorkspace,
    edit,
    pending,
    invalidateSelection,
    requestClose,
    moveTo,
    selectTab,
    tabTools,
    tabDisplay,
  };
}
export type PaneChanges = ReturnType<typeof usePaneChanges>;
