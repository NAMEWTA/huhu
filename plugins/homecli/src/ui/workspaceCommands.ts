import { createRequestId } from "@huhu/workbench";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import type { WorktreeLocation } from "../engine/project-worktrees.js";
import { readPreset, storePreset, type WorkbenchCommand } from "./WorkbenchPalette.js";
import { locatePane } from "./pane-tools.js";
import type { WorkbenchAgent } from "../shared/workbench-agents.js";
import type { Space } from "../shared/space.js";
import { SpaceLayoutSchema, type WorkspaceView } from "../shared/workspace-layout.js";
import type { SpaceActions } from "./SpaceActionsMenu.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";
import type { WorkspaceLaunch } from "./useWorkspaceLaunch.js";
import type { PaneChanges } from "./usePaneChanges.js";
import type { LiveSessionActions } from "./useLiveSessionActions.js";
import { rememberTargetWorkspace, type WorkspaceConfiguration } from "./workspaceConfiguration.js";

export function workspaceCommands(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  focus: WorkspaceFocus,
  launches: WorkspaceLaunch,
  changes: PaneChanges,
  agents: LiveSessionActions,
  configuration: WorkspaceConfiguration,
) {
  const {
    engine,
    navigation,
    spaceActionInvoker,
    sidebarHidden,
    narrow,
    fromNavigation,
    spaceActionReturnTarget,
    liveTerminal,
    onNavigate,
  } = home;
  const { hosts, remote, targetView, toolSpace, derivedSpaces, allSpaces, visibleAgents, selectWorkbenchSpace } =
    catalog;
  const { view } = panes;

  const { openSpace, chooseAgent } = agents;
  const { isTargetSpace } = configuration;

  function presets(action: "save" | "load" | "reset") {
    const current = remote ? targetView.data : view;
    if (!current?.writable || !toolSpace) return;
    try {
      if (action === "save") {
        storePreset(engine.vaultId, toolSpace.id, current.layout);
        home.setPresetStatus("已克隆当前布局到本设备。");
        return;
      }
      const saved =
        action === "load" ? SpaceLayoutSchema.parse(readPreset(engine.vaultId, toolSpace.id)) : { tabs: [] };
      if (remote) {
        void changes.commitWorkspace(
          () =>
            engine.call<WorkspaceView>(
              "homecli.layout.save",
              { spaceId: remote.id, spaceRevision: remote.revision, baseVersion: current.version, layout: saved },
              { write: true },
            ),
          undefined,
          async (view) => {
            await rememberTargetWorkspace(home.qc, engine.vaultId, view, remote.revision);
          },
        );
      } else void changes.edit(current, saved);
    } catch {
      home.setPresetStatus("没有可用的本机布局预设。");
    }
  }

  const quickActions: WorkbenchCommand[] = [
    { id: "new-space", label: "新建 Space", run: () => home.openNewSpace(remote ? catalog.machine : undefined) },
    ...(toolSpace
      ? [
          { id: "files", label: "工作区文件", run: () => home.setAux("files") },
          { id: "changes", label: "工作区变更", run: () => home.setAux("changes") },
          { id: "history", label: "会话历史", run: () => home.setAux("history") },
          { id: "close-aux", label: "收起辅助栏", run: () => home.setAux(null) },
          { id: "preset-save", label: "克隆当前布局为预设", run: () => presets("save") },
          { id: "preset-load", label: "切换到已保存布局", run: () => presets("load") },
          { id: "preset-reset", label: "复位当前布局", run: () => presets("reset") },
        ]
      : []),
    ...(!remote && focus.editable
      ? [{ id: "shell", label: "新建 Shell", run: () => launches.newShell.current() }]
      : []),
    {
      id: "sidebar",
      label: narrow ? "会话导航" : sidebarHidden ? "显示侧栏" : "收起侧栏",
      run: () => (narrow ? home.setNavigationDrawer("open") : home.setSidebarHidden(!sidebarHidden)),
    },
    { id: "settings", label: "智能体与运行时设置", run: () => onNavigate?.("settings", "homecli") },
    { id: "appearance", label: "字体、颜色和主题", run: () => onNavigate?.("settings", "appearance") },
    { id: "notifications", label: "终端与任务通知", run: () => onNavigate?.("health", "notifications") },
    ...(catalog.templates.data ?? [])
      .filter(({ error }) => !error)
      .map(({ name, description }) => ({
        id: `template:${name}`,
        label: `模板 · ${name}`,
        detail: description,
        run: () => launches.chooseTemplate(name),
      })),
  ];
  const visibleAgentIds = new Set(visibleAgents.map(({ id }) => id));
  const searchActions: WorkbenchCommand[] = [
    ...catalog.visibleSpaces.map((item) => ({
      id: item.id,
      colorSlot: item.colorSlot,
      label: item.name,
      detail: `本机 · ${item.root}`,
      run: () => openSpace(item),
    })),
    ...(catalog.remoteSpaces.data ?? [])
      .filter(({ hidden }) => !hidden)
      .map((item) => ({
        id: item.id,
        colorSlot: item.colorSlot,
        label: item.name,
        detail: `${hosts.data?.machines.find(({ id }) => id === item.machineId)?.name ?? item.machineId} · ${item.root}`,
        run: () => openSpace(item),
      })),
    ...derivedSpaces.map((item) => ({
      id: item.id,
      label: item.name,
      ...(item.root && { detail: item.root }),
      run: () => openSpace(item),
    })),
    ...visibleAgents.map((agent) => ({
      id: agent.id,
      label: agent.title,
      detail: [
        agent.machine ?? "本机",
        [...allSpaces, ...derivedSpaces].find(({ id }) => id === agent.spaceId)?.name,
        agent.address,
        agent.branch,
        agent.currentCwd ?? agent.cwd,
      ]
        .filter(Boolean)
        .join(" · "),
      run: () => chooseAgent(agent),
    })),
    ...home.searchAgents
      .filter(({ agent }) => !visibleAgentIds.has(agent.id))
      .map(({ space, agent }) => ({
        id: agent.id,
        label: agent.title,
        detail: [
          hosts.data?.machines.find(({ id }) => id === space?.machineId)?.name ?? "本机",
          space?.name,
          agent.address,
        ]
          .filter(Boolean)
          .join(" · "),
        run: () => chooseAgent(agent, space),
      })),
    ...quickActions.filter(({ id }) => id === "history"),
  ];
  const spaceActions: SpaceActions = {
    select: (item) => fromNavigation(() => openSpace(item, home.navigationDrawer === "open")),
    visibility: (item, hidden) => fromNavigation(() => void configuration.setSpaceVisibility(item, hidden)),
    remove: (item, invoker) =>
      fromNavigation(() => {
        spaceActionInvoker.current = spaceActionReturnTarget(invoker);
        home.setSpaceDelete(item);
        home.setDeletePreview(undefined);
        home.setSpaceError(null);
      }),
    edit: (item, invoker) =>
      fromNavigation(() => {
        spaceActionInvoker.current = spaceActionReturnTarget(invoker);
        const machine = hosts.data?.machines.find(({ id }) => id === item.machineId);
        home.setSpaceError(null);
        home.setSpaceForm({
          id: item.id,
          revision: item.revision,
          name: item.name,
          folder: item.root,
          ...(machine && { machine }),
        });
      }),
    manage: (id, invoker) =>
      fromNavigation(() => {
        spaceActionInvoker.current = spaceActionReturnTarget(invoker);
        home.setMachinePicker({ id, request: createRequestId() });
      }),
    worktree: (item) =>
      fromNavigation(() => {
        if (toolSpace?.id !== item.id) selectWorkbenchSpace(item);
        showWorktrees(item.id);
        home.setAux("files");
      }),
    checkout: (item, worktree, members) =>
      fromNavigation(() => {
        const started = ++navigation.current;
        const target = isTargetSpace(item);
        void engine
          .call<WorktreeLocation>(
            target ? "homecli.workspaces.worktree.open" : "homecli.workspaces.local.worktree.open",
            { spaceId: item.id, spaceRevision: item.revision, root: worktree.root },
            { write: !target },
          )
          .then(
            (location) => {
              if (navigation.current === started && location.worktree.root === worktree.root)
                openCheckout(location, item, members);
            },
            (failure: Error) => {
              if (navigation.current === started) home.setError(failure.message);
            },
          );
      }),
    session: (item, agent) =>
      agents.visitAgent(
        agent,
        document.activeElement instanceof HTMLElement ? document.activeElement : null,
        false,
        item,
      ),
  };
  function openCheckout(
    location: WorktreeLocation,
    item: Space | null = toolSpace,
    members?: readonly WorkbenchAgent[],
  ) {
    if (!item || item.id !== location.spaceId || item.revision !== location.spaceRevision) return;
    const last = focus.directoryFocus.current.get(focus.focusKey(item, location.worktree.root));
    // The sidebar has already resolved nested roots against the destination project's listing.
    const candidates = (members ?? catalog.agentRows).filter((agent) => {
      if (agent.spaceId !== item.id || agent.activity === "ended" || agent.offline) return false;
      if (agent.machineId != null && agent.machineId !== item.machineId) return false;
      if (members) return true;
      const trees = panes.projectTrees ?? [location.worktree];
      return worktreeForDirectory(trees, agent.checkoutRoot ?? agent.cwd)?.root === location.worktree.root;
    });
    const active = candidates.find((agent) => agent.sessionId === last) ?? candidates[0];
    const placement =
      active?.sessionId &&
      item.id === toolSpace?.id &&
      !liveTerminal &&
      !remote &&
      view &&
      locatePane(view.layout, active.sessionId);
    if (placement && active) {
      const saved = panes.tabMemory.focusFor(placement.tab);
      panes.tabFocus(
        placement.tab,
        placement.leaf,
        active.sessionId,
        saved?.zoom === placement.leaf ? placement.leaf : null,
      );
      home.setFocusTarget(placement.leaf);
    } else if (active) chooseAgent(active, item);
    else if (toolSpace?.id !== item.id || liveTerminal) selectWorkbenchSpace(item);
    home.setCheckoutSelection(location);
    home.setWorktreeSpace(undefined);
    home.setFileLink(undefined);
  }

  function showWorktrees(spaceId: string) {
    home.setWorktreeSpace(spaceId);
    requestAnimationFrame(() => {
      home.auxiliaryBody.current
        ?.querySelector<HTMLInputElement>('input[aria-label="新分支"]')
        ?.focus({ preventScroll: true });
    });
  }

  function returnToFiles() {
    home.setWorktreeSpace(undefined);
    requestAnimationFrame(() => {
      home.fileWorktreeTrigger.current?.focus({ preventScroll: true });
    });
  }
  const currentSavedSpace = liveTerminal
    ? "revision" in liveTerminal.owner
      ? allSpaces.find(({ id }) => id === liveTerminal.owner.id)
      : undefined
    : toolSpace;
  const headingMachine = hosts.data?.machines.find(({ id }) => id === currentSavedSpace?.machineId);
  const headingRemote = !!currentSavedSpace && isTargetSpace(currentSavedSpace);
  const headingOnline = headingRemote
    ? catalog.remoteOnline && !agents.liveOffline
    : catalog.core.data?.state === "connected";

  function openLocalLaunch(trigger: HTMLButtonElement) {
    if (home.menu?.trigger === trigger) home.dismissMenu();
    else home.setMenu(launches.startTarget({ kind: "tab" }, trigger));
  }

  function openHeadingLaunch(trigger: HTMLButtonElement) {
    if (remote) {
      home.setTargetLaunch({ spaceId: remote.id });
      if (liveTerminal) home.clearLiveTerminal();
    } else openLocalLaunch(trigger);
  }

  const canLaunch = remote
    ? liveTerminal
      ? !!targetView.data?.writable && !home.busy
      : home.targetReady === remote.id
    : focus.canOpenLocalLaunch;
  const launchDisabled =
    !currentSavedSpace ||
    !canLaunch ||
    !headingOnline ||
    panes.checkoutUnavailable ||
    catalog.vault.data?.readOnly === true;
  return {
    quickActions,
    searchActions,
    spaceActions,
    openCheckout,
    showWorktrees,
    returnToFiles,
    currentSavedSpace,
    headingMachine,
    headingRemote,
    openLocalLaunch,
    openHeadingLaunch,
    launchDisabled,
  };
}
export type WorkspaceCommands = ReturnType<typeof workspaceCommands>;
