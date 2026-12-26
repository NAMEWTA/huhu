import { CapabilityError, createRequestId, queryKey } from "@huhu/workbench";
import { useEffect, useRef } from "react";
import type { Row as HistoryRow, Source as HistorySource } from "./history/catalog.js";
import { historyLaunchPlan, type HistoryAction, type HistorySelection } from "./history/HistoryPanel.js";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import { paneCheckout } from "./pane-tools.js";
import type { WorkspaceLaunchView, WorkspaceTarget, WorkspaceView } from "../shared/workspace-layout.js";
import { workspacePaneLocation } from "./space-navigation.js";
import {
  type LaunchIntent,
  type HistoryLocation,
  type LaunchParameters,
  type HomecliState,
} from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";

export function useWorkspaceLaunch(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  focus: WorkspaceFocus,
) {
  const { engine, qc, writeReceipt, navigation, desktop, selectSpace, workspaceActive } = home;
  const { space, refresh, remote } = catalog;
  const { view, currentLeaf, currentPaneTarget, observedDirectory, toolKey } = panes;
  const { currentToolKey, editable } = focus;

  function beginWrite() {
    let settle!: (confirmed: boolean) => void;
    writeReceipt.current = new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    home.setBusy(true);
    return (confirmed: boolean) => {
      writeReceipt.current = null;
      home.setBusy(false);
      settle(confirmed);
    };
  }

  async function rememberWorkspace(saved: WorkspaceView) {
    const key = queryKey(engine.vaultId, "homecli.layout.local.get", { spaceId: saved.spaceId });
    await qc.cancelQueries({ queryKey: key, exact: true });
    qc.setQueryData<WorkspaceView>(key, (previous) =>
      previous && previous.version > saved.version ? previous : saved,
    );
    void qc.invalidateQueries({ queryKey: key, exact: true });
  }

  function startTarget(target: WorkspaceTarget, trigger?: HTMLButtonElement): LaunchIntent | null {
    // Opening the form uses the selected Space's last confirmed layout. Submission checks its version.
    if (!space || !view || !focus.canOpenLocalLaunch || writeReceipt.current) return null;
    if (!trigger && !editable) return null;
    const split =
      target.kind === "leaf" && target.direction
        ? target
        : currentLeaf?.sessionId && currentPaneTarget?.kind === "leaf"
          ? currentPaneTarget
          : null;
    const splitSession =
      target.kind === "leaf" ? panes.openLeaves.find(({ id }) => id === target.leaf)?.sessionId : null;
    const cwd = splitSession ? catalog.list.find(({ id }) => id === splitSession)?.cwd : undefined;
    const selected = cwd ? paneCheckout(space.root, cwd, panes.projectTrees) : panes.checkout;
    if (selected.unavailable || (splitSession && !cwd)) return null;
    const selectedRoot = selected.checkoutRoot;
    // A manually selected checkout always starts at its root. The local host accepts
    // subdirectories only for the primary Space, and validates the real path again.
    const inherit =
      !panes.explicitCheckout &&
      !selectedRoot &&
      target.kind === "tab" &&
      observedDirectory &&
      observedDirectory !== space.root &&
      worktreeForDirectory([{ root: space.root }], observedDirectory) &&
      !observedDirectory
        .replaceAll("\\", "/")
        .split("/")
        .some((part) => part === "." || part === "..");
    const intent: LaunchIntent = {
      space,
      view,
      target,
      split,
      ...(inherit && { cwd: observedDirectory }),
      navigation: navigation.current,
      id: createRequestId(),
      ...(selectedRoot && { checkoutRoot: selectedRoot }),
    };
    return trigger ? { ...intent, trigger } : intent;
  }

  async function launch(intent: LaunchIntent, provider: string, options: LaunchParameters = {}) {
    if (writeReceipt.current) return;
    const { space, target, id } = intent;
    const stay = () => navigation.current === intent.navigation;
    const finish = beginWrite();
    let confirmed = false;
    home.setMenu(null);
    home.setError(null);
    home.setNotice(null);
    try {
      const { history, template, ...settings } = options;
      const capability = history
        ? "homecli.history.workspaceLaunch"
        : template
          ? "homecli.sessions.launchTemplate"
          : "homecli.sessions.launchInWorkspace";
      const result = await engine.call<WorkspaceLaunchView>(
        capability,
        {
          spaceId: space.id,
          spaceRevision: space.revision,
          baseVersion: intent.view.version,
          requestId: id,
          target,
          ...(template ? { template } : { provider }),
          ...(intent.checkoutRoot && { checkoutRoot: intent.checkoutRoot }),
          ...(intent.cwd &&
            !intent.checkoutRoot &&
            !history &&
            !template &&
            target.kind === "tab" && { cwd: intent.cwd }),
          ...settings,
          ...history,
        },
        { write: true },
      );
      home.setRecoveries((previous) =>
        previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous,
      );
      await rememberWorkspace(result.workspace);
      confirmed = result.placement !== null;
      if (stay()) {
        if (history) {
          if (space.id !== view?.spaceId) selectSpace(space.id);
          home.setCheckoutSelection(undefined);
          if (panes.overlay) home.setAux(null);
        }
        home.setActive(result.sessionId);
        if (result.placement) {
          const { tab, leaf } = result.placement;
          if (!desktop)
            home.setBrowserTarget(workspacePaneLocation(space.id, { tab, leaf, sessionId: result.sessionId }));
          panes.tabMemory.rememberSelection(space, { tab, leaf, zoom: null });
          home.setFocusTarget(leaf);
        } else home.setNotice(`原终端 ${result.receipt.address} 已核对。`);
      }
    } catch (e) {
      const outcome =
        e instanceof CapabilityError
          ? e.code === "RUN_UNKNOWN" || e.code === "INTERNAL"
            ? "unknown"
            : e.details?.["reason"] === "confirmed_not_created"
              ? "not-created"
              : null
          : "unknown";
      if (outcome) {
        const { trigger: _trigger, ...original } = intent;
        home.setRecoveries((previous) => ({
          ...previous,
          [space.id]: { intent: original, provider, options, outcome },
        }));
      } else {
        home.setRecoveries((previous) =>
          previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous,
        );
      }
      if (stay()) home.setError(e instanceof Error ? e.message : String(e));
    } finally {
      finish(confirmed);
      void refresh();
    }
  }

  function planHistory({ source: selection, owner }: HistoryRow, action: HistoryAction, leaf = currentLeaf?.id) {
    if (!("historyId" in selection) || !space || !view || !editable || space.machineId !== owner.space.machineId)
      return null;
    const options = { history: { ...selection, action } };
    const navigationId = navigation.current;
    const sameSpace = space.id === owner.space.id;
    const sameRoot = sameSpace && owner.root === (panes.checkoutRoot ?? space.root);
    const start = async (target: WorkspaceTarget) => {
      const saved = sameSpace
        ? view
        : await engine.call<WorkspaceView>("homecli.layout.local.get", { spaceId: owner.space.id });
      if (
        currentToolKey.current !== toolKey ||
        navigation.current !== navigationId ||
        saved.spaceId !== owner.space.id ||
        !saved.writable
      )
        throw new Error("工作区已变化，请重新选择。");
      await launch(
        {
          space: owner.space,
          view: saved,
          checkoutRoot: owner.checkoutRoot,
          target,
          navigation: navigationId,
          id: createRequestId(),
        },
        selection.provider,
        options,
      );
    };
    return historyLaunchPlan(view, sameRoot ? leaf : undefined, start);
  }

  async function locateHistory(selection: HistorySelection, owner: HistorySource, signal: AbortSignal) {
    if (!space || space.machineId !== owner.space.machineId) return;
    const startedAt = navigation.current;
    const result = await engine.call<HistoryLocation>(
      "homecli.history.locate",
      { spaceId: owner.space.id, checkoutRoot: owner.checkoutRoot, ...selection },
      { signal },
    );
    signal.throwIfAborted();
    if (result.spaceId !== owner.space.id) throw new Error("原会话所在空间已变化。");
    if (navigation.current !== startedAt || currentToolKey.current !== toolKey) return;
    selectSpace(result.spaceId, false);
    if (!desktop) {
      home.setBrowserTarget(
        result.tab && result.leaf
          ? workspacePaneLocation(result.spaceId, { tab: result.tab, leaf: result.leaf, sessionId: result.sessionId })
          : [result.spaceId, "session", result.sessionId].join("/"),
      );
    }
    home.setRequestedSession({ spaceId: result.spaceId, sessionId: result.sessionId, exact: result });
    home.setAux(null);
    void qc.invalidateQueries({
      predicate: (q) =>
        q.queryKey[0] === engine.vaultId &&
        ["homecli.sessions.list", "homecli.layout.local.get"].includes(String(q.queryKey[1])),
    });
  }
  // Ctrl+T（macOS ⌘T）：新建普通终端。只在本模块激活时生效；终端获得焦点时不拦截（Claude Code 的 TUI 自己用 Ctrl+T）
  const newShell = useRef<() => void>(() => undefined);
  newShell.current = () => {
    const intent = startTarget({ kind: "tab" });
    if (intent) void launch(intent, "shell");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !workspaceActive ||
        remote ||
        e.defaultPrevented ||
        e.isComposing ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "t"
      )
        return;
      if (document.querySelector("dialog[open]") || (e.target instanceof Element && e.target.closest(".xterm"))) return;
      e.preventDefault();
      newShell.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [workspaceActive, remote]);
  async function act(cap: string, id: string, controlId?: string) {
    home.setError(null);
    if (controlId) home.setNotice(null);
    try {
      await engine.call(cap, { id, ...(controlId && { controlId }) }, { write: true });
      if (controlId) home.setNotice("已向原进程发送中断。");
      await refresh();
    } catch (e) {
      home.setError(e instanceof Error ? e.message : String(e));
    }
  }

  function chooseTemplate(name: string) {
    if (remote) {
      home.setTargetLaunch({ spaceId: remote.id, name });
      return;
    }
    const intent = startTarget({ kind: "tab" });
    if (intent) home.setMenu({ ...intent, preferredTemplate: name });
  }
  return {
    beginWrite,
    rememberWorkspace,
    startTarget,
    launch,
    planHistory,
    locateHistory,
    newShell,
    act,
    chooseTemplate,
  };
}
export type WorkspaceLaunch = ReturnType<typeof useWorkspaceLaunch>;
