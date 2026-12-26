import { Button } from "@huhu/ui";
import { hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { WorkspaceRun } from "../shared/workspace.js";
import { runningConnectionShells, type Shell } from "./ConnectionWorkspace.js";
import { renderSshDirectoryDrawer, renderSshDirectoryToggle } from "./SshDirectoryNavigation.js";
import { renderSshSidebar, renderSshSettingsFrame, settingsLabels, type Setting } from "./SshWorkbenchChrome.js";
import type { QuickStatus } from "./QuickConnectionDialog.js";
import type { Host } from "./host-record.js";
import { connectionState, workspaceSessionLinks, workspaceShellIds, type WorkspaceTab } from "./ssh-module-sessions.js";
import { renderSshSettingsContent } from "./SshModuleSettings.js";
import { renderSshWorkspaceTab, renderSshHostOverview } from "./SshModuleWorkspaceViews.js";
import { renderSshAuxiliaryOverlays, renderSshConnectionOverlays, renderSshHostOverlays } from "./SshModuleOverlays.js";
import type { SshModuleModel } from "./SshModule.js";

export function renderSshModule(model: SshModuleModel) {
  const {
    active,
    engine,
    desktop,
    hostQuery,
    hosts,
    directory,
    connections,
    fileSessions,
    shells,
    drawerButton,
    drawer,
    narrow,
    palette,
    commandQuery,
    commandButton,
    transfers,
    showTransfers,
    tabs,
    activeTab,
    settings,
    setDismissed,
    setError,
    openingFiles,
    hostAction,
    setHostAction,
    quickTarget,
    setQuickTarget,
    importResult,
    remoteExec,
    byHost,
    currentTab,
    currentHost,
    trust,
    auth,
    refresh,
    fromDirectory,
    openSetting,
    openReview,
    openTab,
    connect,
    disconnect,
    openFiles,
    tunnels,
  } = model;
  const settingsPages = (Object.keys(settingsLabels) as Setting[]).filter(
    (page) => desktop || !["routes", "keys"].includes(page),
  );
  const terms = hostSearchTerms(commandQuery);
  const query = commandQuery.trim().toLowerCase();
  const commands = [
    { label: "快速连接", run: () => setQuickTarget("") },
    { label: "新建主机", run: () => setHostAction({ kind: "create" }) },
    { label: "打开传输中心", run: () => showTransfers(true) },
    ...(desktop
      ? [
          {
            label: importResult?.pending ? "补齐导入分组" : "导入主机",
            run: () => model.openImport(model.paletteInvoker.current),
          },
        ]
      : []),
    ...(fileSessions.data ?? []).map((session) => ({
      label: `${session.source === "external" ? "外部文件会话" : "独立文件会话"} · ${session.name}`,
      run: () => void openFiles(session, true),
    })),
    ...settingsPages.map((page) => ({ label: settingsLabels[page], run: () => openSetting(page) })),
    ...hosts
      .filter((host) => matchesHostSearch(host, terms))
      .map((host) => ({ label: `连接 ${host.name}`, run: () => void connect(host), host: true })),
  ];
  const commandResults = commands.filter((command) => "host" in command || command.label.toLowerCase().includes(query));
  const settingsContent = renderSshSettingsContent({
    settings,
    settingsPage: model.settingsPage,
    desktop,
    knownReview: model.knownReview,
    hosts,
    connections,
    routeTargets: model.routeTargets,
    refresh,
    audit: model.audit,
    tool: model.tool,
    setTool: model.setTool,
    setWorkspaceSeed: model.setWorkspaceSeed,
    directory,
    monitorPanelId: model.monitorPanelId,
    onNavigate: model.onNavigate,
    setMonitorPanelId: model.setMonitorPanelId,
    openReview,
    active,
    openFiles,
    workspaceSeed: model.workspaceSeed,
    tunnels,
    byHost,
    directoryHost: model.directoryHost,
    directoryRef: model.directoryRef,
    directoryReturnFocus: model.directoryReturnFocus,
    setDirectoryHost: model.setDirectoryHost,
    connect,
    openHostFiles: model.openHostFiles,
    openSetting,
    setRouteTargets: model.setRouteTargets,
    setHostAction,
    hostOverview,
  });

  const getConnectionState = (tab: WorkspaceTab) =>
    connectionState(tab, { hosts, byHost, pending: model.pending, ready: model.ready });

  const currentSession = currentTab && getConnectionState(currentTab);
  const sessionVisible =
    !settings &&
    currentTab &&
    !currentTab.quick &&
    !currentTab.file &&
    currentSession?.host &&
    currentSession.isReady &&
    !currentSession.mismatched;
  const sidebarHidden = Boolean(sessionVisible && model.collapsed);
  const sidebarToggle = renderSshDirectoryToggle({
    drawerButton,
    narrow,
    sidebarHidden,
    drawerOpen: drawer === "open",
    onToggle: () => (narrow ? model.setDrawer("open") : model.setCollapsed(!model.collapsed)),
  });

  function workspaceTab(tab: WorkspaceTab) {
    return renderSshWorkspaceTab(tab, {
      connectionState: getConnectionState,
      settings,
      activeTab,
      tabsId: model.tabsId,
      active,
      transfers,
      palette,
      hostAction,
      quickTarget,
      closeTabs: model.closeTabs,
      setQuickTarget,
      openReview,
      removeTab: model.removeTab,
      fileFocus: model.fileFocus,
      ready: model.ready,
      hostOverview,
      sessionVisible,
      sidebarToggle,
      setTabs: model.setTabs,
      narrow,
      workspaceShells: model.workspaceShells,
      tunnels,
      disconnectTab: model.disconnectTab,
      connect,
      openFiles,
      showTransfers,
      openTransferOrigin: model.openTransferOrigin,
      setHostAction,
      openExec: remoteExec.open,
      hosts,
      trust,
      auth,
      setDismissed,
      disconnect,
      setError,
    });
  }

  function hostOverview(host: Host | null) {
    return renderSshHostOverview(host, {
      overviewHostId: model.overviewHostId,
      knownKeys: model.knownKeys,
      hosts,
      group: model.group,
      byHost,
      outbound: model.outbound,
      openCommands: model.openCommands,
      drawerButton,
      commandButton,
      desktop,
      showTransfers,
      audit: model.audit,
      tunnels,
      connections,
      disconnect,
      setError,
      shells,
      engine,
      connect,
      chooseHost: model.chooseHost,
      resumeHost: model.resumeHost,
      openHostFiles: model.openHostFiles,
      setHostAction,
      openImport: model.openImport,
    });
  }

  const linked = workspaceSessionLinks({
    hosts,
    byHost,
    tabs,
    workspaceShells: model.workspaceShells,
    shells: shells.data,
    fileSessions: fileSessions.data,
    narrow,
    settings,
    activeTab,
    fromDirectory,
    resumeHost: model.resumeHost,
    openTab,
  });

  const sidebar = renderSshSidebar({
    tabs,
    tabsId: model.tabsId,
    activeTab,
    shells: shells.data,
    connectionRead: connections,
    connectedCount: model.connectedCount,
    onActivate: (id) => {
      const tab = tabs.find((item) => item.id === id);
      if (tab) fromDirectory(() => openTab(tab));
    },
    onClose: model.closeTabs,
    closeImpact: async (stripTab) => {
      const tab = tabs.find(({ id }) => id === stripTab.id);
      if (tab?.quick) {
        const quick = await engine.call<QuickStatus>("ssh.quickConnections.status", { id: tab.quick.id });
        return quick?.shellId ? "结束临时终端并释放临时口令。" : undefined;
      }
      if (!tab || tab.file) return undefined;
      const currentShells = await engine.call<Shell[]>("ssh.shells.list", { hostId: tab.hostId });
      const runs = await engine.call<WorkspaceRun[]>("ssh.workspace.runs.list", {});
      const ids = runningConnectionShells(currentShells, workspaceShellIds(runs)).map(({ id }) => id);
      const status = byHost.get(tab.hostId);
      model.closeScopes.current.set(tab.id, { connection: status?.connectionId ?? status?.attemptId ?? null, ids });
      const impact = ids.length ? `断开连接并结束 ${ids.length} 个运行中的终端。` : "";
      const attached =
        status?.state === "connected" &&
        fileSessions.data?.some((file) => file.connectionId === status.connectionId && file.state === "ready");
      return attached ? impact + "正在进行的文件传输可能中断。" : impact || undefined;
    },
    onTransfers: () => fromDirectory(() => showTransfers(true)),
    sidebar: {
      connected: linked,
      hidden: !narrow && sidebarHidden,
      temporary: tabs.flatMap((tab) =>
        tab.quick
          ? [
              {
                id: tab.id,
                name: tab.quick.endpoint,
                selected: !settings && activeTab === tab.id,
                activate: () => fromDirectory(() => openTab(tab)),
              },
            ]
          : [],
      ),
      hosts,
      directory: directory.data,
      statuses: byHost,
      pending: model.pending,
      recent: model.recent,
      selected: settings ? undefined : currentHost?.id,
      settings: Boolean(settings),
      onSelect: (host) => fromDirectory(() => model.chooseHost(host)),
      onConnect: (host) => fromDirectory(() => void connect(host)),
      onAction: (action) => fromDirectory(() => setHostAction(action)),
      onQuick: () => fromDirectory(() => setQuickTarget("")),
      onSettings: () => fromDirectory(() => openSetting(model.lastSetting ?? "grants")),
      commandRef: commandButton,
      onCommands: () => fromDirectory(() => model.openCommands(drawerButton.current ?? commandButton.current)),
    },
  });

  const reviewAllowed =
    active &&
    !drawer &&
    !transfers &&
    !palette &&
    !remoteExec.hostId &&
    !settings &&
    !hostAction &&
    !model.importOpen &&
    quickTarget === undefined &&
    Boolean(openingFiles || (currentTab && !currentTab.quick && !currentTab.file));
  const auxiliary = renderSshAuxiliaryOverlays({
    palette,
    commandQuery,
    setCommandQuery: model.setCommandQuery,
    commandResults,
    showPalette: model.showPalette,
    transfers,
    showTransfers,
    desktop,
    openTransferOrigin: model.openTransferOrigin,
    vaultId: engine.vaultId,
    importOpen: model.importOpen,
    importInvoker: model.importInvoker,
    drawerButton,
    commandButton,
    setImportOpen: model.setImportOpen,
    setImportResult: model.setImportResult,
    refresh,
  });
  const reviews = renderSshConnectionOverlays({
    reviewAllowed,
    trust,
    dismissed: model.dismissed,
    root: model.root,
    currentHost,
    challenge: model.challenge,
    setDismissed,
    openReview,
    refetchConnections: model.refetchConnections,
    openingFiles,
    engine,
    disconnect,
    setError,
    unlockHostId: model.unlockHostId,
    setUnlockHostId: model.setUnlockHostId,
    hostQuery,
    connect,
    auth,
    rounds: model.rounds,
  });
  const hostDialogs = renderSshHostOverlays({
    hostAction,
    latestHost: model.latestHost,
    hosts,
    directory,
    hostDraft: model.hostDraft,
    setHostDraft: model.setHostDraft,
    setHostAction,
    hostApplied: model.hostApplied,
    connect,
    setError,
    connectTemporary: model.connectTemporary,
    refresh,
    quickTarget,
    setQuickTarget,
    openTab,
  });
  return (
    <div
      ref={model.root}
      className="ssh-workbench"
      data-testid="ssh-module"
      data-narrow={narrow}
      data-collapsed={sidebarHidden}
    >
      <div className="ssh-workbench-grid">
        {!narrow && sidebar}
        <main className="ssh-workbench-main">
          {narrow && !sessionVisible && (
            <div className="ssh-sidebar-toggle" data-control-toolbar>
              {sidebarToggle}
            </div>
          )}
          {hostQuery.error && (
            <p className="hu-callout danger" role="alert">
              {hostQuery.error.message}
            </p>
          )}
          {importResult && (
            <p role="status" className="ssh-module-notice">
              {importResult.text}
            </p>
          )}
          {model.error && (
            <p className="hu-callout danger" role="alert">
              {model.error}
            </p>
          )}
          {openingFiles && (
            <div className="ssh-module-notice ssh-workspace-controls">
              <span role="status">正在打开文件会话…</span>
              {(trust || auth) && <Button onClick={() => setDismissed(null)}>继续打开文件</Button>}
              <Button onClick={() => openingFiles.controller.abort()}>取消打开文件</Button>
            </div>
          )}
          <div className="ssh-workbench-content">
            {renderSshSettingsFrame({
              page: model.settingsPage,
              current: settings,
              pages: settingsPages,
              returnLabel:
                currentTab && (currentTab.file || currentTab.quick || model.currentStatus?.state === "connected")
                  ? "返回会话"
                  : "返回主机",
              onReturn: model.returnFromSettings,
              onSelect: (page) => {
                model.setRouteTargets(undefined);
                openSetting(page);
              },
              content: settingsContent,
            })}
            {!settings && !currentTab && hostOverview(currentHost)}
            {tabs.map(workspaceTab)}
          </div>
        </main>
      </div>
      {narrow &&
        renderSshDirectoryDrawer({
          open: active && drawer === "open",
          onClose: model.closeDirectory,
          onClosed: () => {
            model.setDrawer(null);
            const action = model.afterDirectoryClose.current;
            model.afterDirectoryClose.current = null;
            if (active && narrow) action?.();
          },
          returnFocusRef: drawerButton,
          content: sidebar,
        })}
      {auxiliary.command}
      {auxiliary.transfer}
      {auxiliary.hostImport}
      {reviews.hostKey}
      {reviews.unlock}
      {reviews.authentication}
      {hostDialogs.editor}
      {hostDialogs.record}
      {hostDialogs.quick}
      {remoteExec.renderDialog()}
    </div>
  );
}
