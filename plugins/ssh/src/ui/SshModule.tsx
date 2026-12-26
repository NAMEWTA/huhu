import { useWebSelection } from "@huhu/workbench/web-location";
import { Button, useNarrowNavigation } from "@huhu/ui";
import {
  host as desktopHost,
  queryKey,
  randomUuidV4,
  takeAutomationSource,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  writeAutomationPlanLink,
  type ModuleProps,
} from "@huhu/workbench";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { ConfigureHost } from "../engine/auth-profile.js";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { FileSession } from "../shared/files.js";
import { directoryGroupPath, hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { SshFileWindowHost } from "../shared/file-window.js";
import type { OutboundProxySummary } from "../shared/outbound-proxy.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { WorkspaceRun } from "../shared/workspace.js";
import type { ConnectionStatus, HostKeyPrompt, KnownHostKey } from "../shared/trust.js";
import { runningConnectionShells, type ResumeSession, type Shell } from "./ConnectionWorkspace.js";
import { ForwardingPanel } from "./ForwardingPanel.js";
import type { DirectoryReturnFocus } from "./HostDirectory.js";
import { renderSshDirectoryDrawer, renderSshDirectoryToggle } from "./SshDirectoryNavigation.js";
import { routeForHost } from "../shared/route.js";
import type { HostCreateDraft } from "./HostEditorDialog.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import type { SshAuditEntry } from "./HostOverview.js";
import type { HostAction } from "./HostSidebar.js";
import { renderSshSidebar, renderSshSettingsFrame, settingsLabels, type Setting } from "./SshWorkbenchChrome.js";
import type { QuickStatus } from "./QuickConnectionDialog.js";
import { useDevicePreferences } from "./device-preferences.js";
import type { Host } from "./host-record.js";
import {
  CONNECTIONS, connectionState, connectionTarget, lastView, message, ownedStatus, workspaceSessionLinks,
  workspaceShellIds, type DisconnectScope, type WorkspaceTab,
} from "./ssh-module-sessions.js";
import { renderSshSettingsContent, type Tool } from "./SshModuleSettings.js";
import { renderSshWorkspaceTab, renderSshHostOverview } from "./SshModuleWorkspaceViews.js";
import { renderSshAuxiliaryOverlays, renderSshConnectionOverlays, renderSshHostOverlays } from "./SshModuleOverlays.js";
import { useSshRemoteExec } from "./useSshRemoteExec.js";

export function SshModule({ onNavigate, active = true }: Pick<ModuleProps, "onNavigate" | "active">) {
  const engine = useEngine();
  const qc = useQueryClient();
  const desktop = Boolean(desktopHost());
  const { fileOpenMode } = useDevicePreferences();
  const [unlockHostId, setUnlockHostId] = useState<string>();
  const hostQuery = useCapability<Host[]>("ssh.hosts.list", {});
  const hosts = hostQuery.data ?? [];
  const directory = useCapability<z.output<typeof DirectoryView>>("ssh.hosts.directory", {});
  const connections = useCapability<ConnectionStatus[]>(CONNECTIONS, {});
  const audit = useCapability<SshAuditEntry[]>("ssh.audit.list", { limit: 100 });
  const fileSessions = useCapability<FileSession[]>("ssh.fileSessions.list", {});
  const workspaceRuns = useCapability<WorkspaceRun[]>("ssh.workspace.runs.list", {});
  const workspaceShells = workspaceRuns.data && workspaceShellIds(workspaceRuns.data);
  const shells = useCapability<(Shell & { hostId: string })[]>("ssh.shells.list", {});
  const { refetch: refetchConnections } = connections;
  const root = useRef<HTMLDivElement>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const tabsId = useId();
  const [drawer, setDrawer] = useState<"open" | "closing" | null>(null);
  const afterDirectoryClose = useRef<(() => void) | null>(null);
  const narrow = useNarrowNavigation();
  const [collapsed, setCollapsed] = useState(false);
  const [directoryHost, setDirectoryHost] = useState<string>();
  const directoryRef = useRef<HTMLElement>(null);
  const directoryReturnFocus = useRef<DirectoryReturnFocus>(null);
  const [palette, showPalette] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const commandButton = useRef<HTMLButtonElement>(null);
  const paletteInvoker = useRef<HTMLElement | null>(null);
  const importInvoker = useRef<HTMLElement | null>(null);
  const [transfers, showTransfers] = useState(false);
  const [selected, select] = useState<string>();
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [activeTab, activateTab] = useState<string | null>(null);
  const [ready, setReady] = useState<ReadonlySet<string>>(() => new Set());
  const [settings, setSettings] = useState<Setting>();
  const [lastSetting, setLastSetting] = useState<Setting>();
  const settingsPage = settings ?? lastSetting;
  const [tool, setTool] = useState<Tool>();
  const [workspaceSeed, setWorkspaceSeed] = useState<{ ids: string[]; temporary: boolean }>();
  const [routeTargets, setRouteTargets] = useState<string[]>();
  const [monitorPanelId, setMonitorPanelId] = useState<string>();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [rounds, setRounds] = useState<ReadonlyMap<string, { promptId: string; round: number }>>(() => new Map());
  const [knownReview, setKnownReview] = useState<HostKeyPrompt | null>(null);
  const [error, setError] = useState("");
  const requests = useRef(new Set<string>());
  const closeScopes = useRef(new Map<string, DisconnectScope>());
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const [openingFiles, setOpeningFiles] = useState<{ hostId: string; controller: AbortController }>();
  const [fileFocus, setFileFocus] = useState<{ id: string; path: string }>();
  const [hostAction, setHostAction] = useState<HostAction | null>(null);
  const [hostDraft, setHostDraft] = useState<HostCreateDraft>();
  const [quickTarget, setQuickTarget] = useState<string>();
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState<{ text: string; pending: boolean }>();
  const remoteExec = useSshRemoteExec(engine);
  const owned = (connections.data ?? []).filter(ownedStatus);
  const byHost = new Map(owned.map((entry) => [entry.hostId, entry]));
  const currentTab = tabs.find(({ id }) => id === activeTab);
  const currentHost =
    hosts.find(({ id }) => id === (openingFiles?.hostId ?? currentTab?.hostId ?? selected)) ??
    (currentTab || openingFiles ? null : (hosts[0] ?? null));
  useWebSelection(
    "ssh",
    settings === "directory" ? (directoryHost ?? null) : !settings ? (selected ?? null) : null,
    (id) => {
      if (id && hosts.some((entry) => entry.id === id)) {
        setDirectoryHost(id);
        setSettings("directory");
      } else {
        select(undefined);
        setDirectoryHost(undefined);
      }
    },
    hostQuery.isSuccess,
  );
  const overviewHostId = settings === "directory" ? directoryHost : currentHost?.id;
  const outbound = useCapability<OutboundProxySummary>(
    "ssh.outboundProxies.preview",
    overviewHostId ? { hostId: overviewHostId } : {},
    { enabled: Boolean(overviewHostId) },
  );
  const knownKeys = useCapability<KnownHostKey[]>("ssh.knownHosts.list", {}, { enabled: Boolean(overviewHostId) });
  const currentStatus = currentHost ? byHost.get(currentHost.id) : undefined;
  const purpose = openingFiles ? "files" : "shell";
  const purposeStatus = connections.data?.find(
    (status) =>
      status.source !== "external" &&
      status.hostId === currentHost?.id &&
      status.purpose === purpose &&
      !("workspace" in status && status.workspace) &&
      ["waiting", "key-changed", "auth-waiting"].includes(status.state),
  );
  const challenge = purposeStatus ?? (openingFiles ? undefined : currentStatus);
  const prompt = challenge?.state === "waiting" || challenge?.state === "key-changed" ? challenge.prompt : undefined;
  const targetHop = challenge?.route?.find((hop) => hop.id === currentHost?.id);
  const serverHop = prompt && challenge?.route?.[prompt.hop];
  const trust =
    prompt &&
    currentHost &&
    prompt.attemptId === challenge?.attemptId &&
    prompt.target.id === currentHost.id &&
    prompt.target.host === currentHost.host &&
    prompt.target.port === currentHost.port &&
    (!targetHop || connectionTarget(challenge, currentHost)) &&
    (!serverHop ||
      (serverHop.id === prompt.server.id &&
        serverHop.host === prompt.server.host &&
        serverHop.port === prompt.server.port))
      ? prompt
      : undefined;
  const auth = challenge?.state === "auth-waiting" ? challenge.authPrompt : undefined;
  const recent = [
    ...new Set(
      (audit.data ?? [])
        .filter(({ action, result }) => action === "connect" && result === "ok")
        .map(({ hostId }) => hostId),
    ),
  ];
  const connectedCount = [...byHost.values()].filter(({ state }) => state === "connected").length;
  const latestHost =
    hostAction && hostAction.kind !== "create"
      ? (hosts.find(({ id }) => id === hostAction.host.id) ?? hostAction.host)
      : null;
  const refresh = () =>
    qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("ssh."),
    });
  const group = (id: string) =>
    directoryGroupPath(
      new Map(directory.data?.groups.map((item) => [item.groupId, item])),
      directory.data?.hosts.find(({ hostId }) => hostId === id)?.groupId,
    );

  useEffect(() => {
    void refetchConnections();
  }, [refetchConnections]);
  useEffect(() => {
    if (!auth) return;
    const key = `${auth.attemptId}:${auth.hop}`;
    setRounds((current) => {
      const previous = current.get(key);
      if (previous?.promptId === auth.promptId) return current;
      const next = new Map([...current].slice(-31));
      next.set(key, { promptId: auth.promptId, round: (previous?.round ?? 0) + 1 });
      return next;
    });
  }, [auth]);
  useEffect(() => {
    if (!active) return;
    const source = takeAutomationSource(engine, "ssh");
    if (source?.source.object.kind === "ssh-monitor-panel") {
      setMonitorPanelId(source.source.object.id);
      setSettings("tools");
      setLastSetting("tools");
      setTool("monitoring");
    }
    if (desktop && source?.source.object.kind === "ssh-forward-recovery") {
      setSettings("tools");
      setLastSetting("tools");
      setTool("forwarding");
    }
  }, [active, desktop, engine]);
  useEffect(() => {
    const statuses = connections.data?.filter(ownedStatus);
    if (!statuses?.length) return;
    const connected = statuses.filter(({ state }) => state === "connected").map(({ hostId }) => hostId);
    if (connected.length)
      setReady((previous) =>
        connected.every((id) => previous.has(id)) ? previous : new Set([...previous, ...connected]),
      );
    const waiting = statuses.find(({ state }) => state === "waiting" || state === "auth-waiting");
    if (waiting && tabs.length === 0) {
      setTabs([{ id: waiting.hostId, hostId: waiting.hostId }]);
      activateTab(waiting.hostId);
    }
  }, [connections.data, tabs.length]);

  useLayoutEffect(() => {
    if ((narrow && active) || !drawer) return;
    setDrawer(null);
    afterDirectoryClose.current = null;
    if (active)
      root.current?.querySelector<HTMLElement>(".ssh-sidebar [aria-current='true']")?.focus({ preventScroll: true });
  }, [active, drawer, narrow]);

  function closeDirectory() {
    setDrawer((current) => (current === "open" ? "closing" : current));
  }

  function fromDirectory(action: () => void) {
    if (drawer === "closing") return;
    if (drawer !== "open") {
      action();
      return;
    }
    afterDirectoryClose.current = action;
    closeDirectory();
  }

  const openCommands = useCallback((origin: HTMLElement | null) => {
    paletteInvoker.current = origin;
    setCommandQuery("");
    showPalette(true);
  }, []);

  function openImport(origin: HTMLElement | null) {
    importInvoker.current = origin;
    setImportOpen(true);
  }

  useEffect(() => {
    if (!active) return;
    function keys(event: KeyboardEvent) {
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        openCommands(event.target instanceof HTMLElement ? event.target : null);
      }
    }
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, [active, openCommands]);

  useEngineEvents((event) => {
    if (event.type === "ssh.connectionChanged")
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
    if (event.type === "ssh.hostKeyPrompt" || event.type === "ssh.connectionChanged") {
      void qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, CONNECTIONS), exact: true });
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.knownHosts.list"] });
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.audit.list"] });
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
    }
    if (event.type !== "entity.changed" || !("kind" in event.payload)) return;
    const capability = {
      "ssh-known-hosts": "ssh.knownHosts.list",
      "ssh-external-connection": CONNECTIONS,
      "ssh-external-shell": "ssh.shells.list",
      "ssh-external-file-session": "ssh.fileSessions.list",
      "ssh-outbound-proxy": "ssh.outboundProxies.preview",
      "ssh-exec-job": "ssh.jobs.list",
      "ssh-host-directory": "ssh.hosts.directory",
      "ssh-host": "ssh.hosts.list",
    }[String(event.payload.kind)];
    if (capability) void qc.invalidateQueries({ queryKey: [engine.vaultId, capability] });
    if (event.payload.kind === "ssh-host") {
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.hosts.credentialStatus"] });
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.hosts.directory"] });
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.outboundProxies.preview"] });
    }
  });

  function openSetting(page: Setting) {
    setSettings(page);
    setLastSetting(page);
    if (page !== "tools" || lastSetting !== "tools") setTool(undefined);
    setError("");
    if (page === "known") setKnownReview(null);
  }

  function openReview(prompt: HostKeyPrompt) {
    setDismissed(prompt.promptId);
    openSetting("known");
    setKnownReview(prompt);
  }

  function openTab(tab: WorkspaceTab) {
    setTabs((current) => (current.some(({ id }) => id === tab.id) ? current : [...current, tab]));
    activateTab(tab.id);
    select(tab.hostId);
    setSettings(undefined);
    setError("");
  }

  function resumeHost(host: Host, shellId?: string, requestedView?: ResumeSession["view"]) {
    const status = byHost.get(host.id);
    if (status?.state !== "connected") return;
    if (status.route?.length && !connectionTarget(status, host)) {
      setError("已连接的目标与当前配置不同，请先核对原会话。");
      return;
    }
    const connection = status.connectionId ?? status.attemptId;
    setTabs((items) => {
      const previous = items.find((item) => item.id === host.id);
      const view =
        requestedView ??
        lastView(previous?.position?.connection === connection ? previous.position : undefined, shellId, narrow);
      const resume: ResumeSession = { connection, view, ...(shellId && { shellId }) };
      return previous
        ? items.map((item) => (item === previous ? { ...item, resume } : item))
        : [...items, { id: host.id, hostId: host.id, resume }];
    });
    select(host.id);
    activateTab(host.id);
    setSettings(undefined);
    setError("");
  }

  function returnFromSettings() {
    if (currentTab && currentHost && !currentTab.quick && !currentTab.file && currentStatus?.state === "connected")
      resumeHost(currentHost);
    else setSettings(undefined);
  }

  function chooseHost(host: Host) {
    if (byHost.get(host.id)?.state === "connected") return resumeHost(host);
    select(host.id);
    activateTab(tabs.some(({ id }) => id === host.id) ? host.id : null);
    setSettings(undefined);
    setError("");
  }

  async function connect(host: Pick<Host, "id">, justUnlocked = false) {
    const status = byHost.get(host.id);
    if (status?.state === "connected") {
      const target = hosts.find((item) => item.id === host.id);
      if (target) resumeHost(target);
      return;
    }
    if (!justUnlocked && hosts.some((row) => row.id === host.id)) {
      try {
        const route = routeForHost(new Map(hosts.map((row) => [row.id, row])), host.id);
        if (route.some((row) => !row.keyId && Object.values(row.authState).includes("temporarily-unavailable"))) {
          setUnlockHostId(host.id);
          return;
        }
      } catch (cause) {
        setError(message(cause));
        return;
      }
    }
    openTab({ id: host.id, hostId: host.id });
    if (requests.current.has(host.id) || status?.state === "connecting") return;
    if (status?.state === "waiting" || status?.state === "auth-waiting") {
      setDismissed(null);
      return;
    }
    requests.current.add(host.id);
    setPending(new Set(requests.current));
    setDismissed(null);
    try {
      await engine.call("ssh.connect", { hostId: host.id, ...(desktop && { background: true }) }, { write: true });
    } catch (cause) {
      setError(message(cause));
    } finally {
      await refetchConnections();
      requests.current.delete(host.id);
      setPending(new Set(requests.current));
    }
  }

  async function disconnect(hostId: string, attemptId?: string) {
    await engine.call("ssh.disconnect", { hostId, ...(attemptId && { attemptId }) }, { write: true });
    await refetchConnections();
  }

  async function disconnectTab(hostId: string, expected: DisconnectScope) {
    await engine.call("ssh.disconnect", { hostId, expected }, { write: true });
    await refetchConnections();
    await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
  }

  function removeTab(id: string) {
    setTabs((current) => current.filter((tab) => tab.id !== id));
    activateTab((current) => (current === id ? null : current));
  }

  async function closeTabs(ids: readonly string[]) {
    setError("");
    let closed = true;
    const closedIds = new Set<string>();
    for (const id of ids) {
      const tab = tabs.find((item) => item.id === id);
      if (!tab) continue;
      try {
        if (tab.quick) await engine.call("ssh.quickConnections.close", { id: tab.quick.id }, { write: true });
        else if (tab.file)
          await engine.call("ssh.fileSessions.close", { fileSessionId: tab.file.fileSessionId }, { write: true });
        else {
          const scope = closeScopes.current.get(id);
          closeScopes.current.delete(id);
          if (!scope) throw new Error("请重新核对要关闭的终端。");
          await disconnectTab(id, scope);
        }
        closedIds.add(id);
      } catch (cause) {
        closed = false;
        setError(message(cause));
      }
    }
    const retained = tabs.filter(({ id }) => !closedIds.has(id));
    setTabs((current) => current.filter(({ id }) => !closedIds.has(id)));
    activateTab((current) => {
      if (!current || !closedIds.has(current)) return current;
      const index = tabs.findIndex(({ id }) => id === current);
      return retained[Math.min(index, retained.length - 1)]?.id ?? null;
    });
    await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.fileSessions.list"] });
    return closed;
  }

  /** 传输中心与连接抽屉的传输页签共用：回到传输任务的原文件会话并定位到传输路径。 */
  function openTransferOrigin(session: TransferLocation) {
    setFileFocus({ id: session.fileSessionId, path: session.transferPath });
    showTransfers(false);
    void openFiles(session, true);
  }

  async function openFiles(session: FileSession, inTab = false) {
    const bridge = desktopHost() as ReturnType<typeof desktopHost> & SshFileWindowHost;
    if (!inTab && fileOpenMode === "window" && bridge?.openSshFileWindow) {
      await bridge.openSshFileWindow({ vaultId: engine.vaultId, fileSessionId: session.fileSessionId });
      return;
    }
    openTab({ id: session.fileSessionId, hostId: session.hostId, file: session });
  }

  async function openHostFiles(host: Host) {
    if (openingFiles) return;
    chooseHost(host);
    const controller = new AbortController();
    setOpeningFiles({ hostId: host.id, controller });
    setDismissed(null);
    try {
      const session = await engine.call<FileSession>(
        "ssh.fileSessions.open",
        { hostId: host.id, independent: true },
        { write: true, signal: controller.signal },
      );
      if (controller.signal.aborted)
        await engine.call("ssh.fileSessions.close", { fileSessionId: session.fileSessionId }, { write: true });
      else {
        try {
          await openFiles(session);
        } catch (cause) {
          await openFiles(session, true);
          setError(message(cause));
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(message(cause));
    } finally {
      setOpeningFiles(undefined);
      await refetchConnections();
    }
  }

  async function hostApplied(hostId: string | null) {
    select(hostId ?? undefined);
    activateTab(
      hostId && byHost.get(hostId)?.state === "connected" && tabs.some((tab) => tab.id === hostId) ? hostId : null,
    );
    setSettings(undefined);
    await refresh();
    setHostAction(null);
  }

  async function connectTemporary(input: ConfigureHost, password: string | undefined) {
    const id = randomUuidV4();
    const endpoint = input.user + "@" + hostEndpoint(input);
    try {
      const { hostId } = await engine.call<{ hostId: string }>(
        "ssh.quickConnections.start",
        {
          id,
          endpoint,
          authKind: "password",
          ...(password && { password }),
          jumpHostIds: input.jumpHostIds,
          ...(input.routeDisabled !== undefined && { routeDisabled: input.routeDisabled }),
        },
        { write: true },
      );
      openTab({ id, hostId, quick: { id, hostId, endpoint } });
      setHostAction(null);
    } catch (cause) {
      await engine.call("ssh.quickConnections.close", { id }, { write: true }).catch(() => undefined);
      throw cause;
    }
  }

  const forwardPlan =
    desktop && onNavigate
      ? (id: string) => {
          writeAutomationPlanLink(engine.vaultId, id);
          onNavigate("automations");
        }
      : undefined;

  function tunnels(hostId?: string, shown = active) {
    return <ForwardingPanel hosts={hosts} hostId={hostId} shown={shown} onReview={openReview} onPlan={forwardPlan} />;
  }

  const settingsPages = (Object.keys(settingsLabels) as Setting[]).filter(
    (page) => desktop || !["routes", "keys"].includes(page),
  );
  const commands = [
    { label: "快速连接", run: () => setQuickTarget("") },
    { label: "新建主机", run: () => setHostAction({ kind: "create" }) },
    { label: "打开传输中心", run: () => showTransfers(true) },
    ...(desktop
      ? [{ label: importResult?.pending ? "补齐导入分组" : "导入主机", run: () => openImport(paletteInvoker.current) }]
      : []),
    ...(fileSessions.data ?? []).map((session) => ({
      label: `${session.source === "external" ? "外部文件会话" : "独立文件会话"} · ${session.name}`,
      run: () => void openFiles(session, true),
    })),
    ...settingsPages.map((page) => ({ label: settingsLabels[page], run: () => openSetting(page) })),
    ...hosts
      .filter((host) => matchesHostSearch(host, hostSearchTerms(commandQuery)))
      .map((host) => ({ label: `连接 ${host.name}`, run: () => void connect(host), host: true })),
  ];
  const commandResults = commands.filter((command) => "host" in command || command.label.includes(commandQuery.trim()));
  const settingsContent = renderSshSettingsContent({
    settings, settingsPage, desktop, knownReview, hosts, connections, routeTargets, refresh, audit, tool,
    setTool, setWorkspaceSeed, directory, monitorPanelId, onNavigate, setMonitorPanelId, openReview,
    active, openFiles, workspaceSeed, tunnels, byHost, directoryHost, directoryRef, directoryReturnFocus,
    setDirectoryHost, connect, openHostFiles, openSetting, setRouteTargets, setHostAction, hostOverview,
  });

  const getConnectionState = (tab: WorkspaceTab) => connectionState(tab, { hosts, byHost, pending, ready });

  const currentSession = currentTab && getConnectionState(currentTab);
  const sessionVisible =
    !settings &&
    currentTab &&
    !currentTab.quick &&
    !currentTab.file &&
    currentSession?.host &&
    currentSession.isReady &&
    !currentSession.mismatched;
  const sidebarHidden = Boolean(sessionVisible && collapsed);
  const sidebarToggle = renderSshDirectoryToggle({
    drawerButton,
    narrow,
    sidebarHidden,
    drawerOpen: drawer === "open",
    onToggle: () => (narrow ? setDrawer("open") : setCollapsed(!collapsed)),
  });

  function workspaceTab(tab: WorkspaceTab) {
    return renderSshWorkspaceTab(tab, {
      connectionState: getConnectionState, settings, activeTab, tabsId, active, transfers, palette, hostAction,
      quickTarget, closeTabs, setQuickTarget, openReview, removeTab, fileFocus, ready, hostOverview,
      sessionVisible, sidebarToggle, setTabs, narrow, workspaceShells, tunnels, disconnectTab,
      connect, openFiles, showTransfers, openTransferOrigin, setHostAction, openExec: remoteExec.open,
      hosts, trust, auth, setDismissed, disconnect, setError,
    });
  }

  function hostOverview(host: Host | null) {
    return renderSshHostOverview(host, {
      overviewHostId, knownKeys, hosts, group, byHost, outbound, openCommands, drawerButton, commandButton,
      desktop, showTransfers, audit, tunnels, connections, disconnect, setError, shells, engine,
      connect, chooseHost, resumeHost, openHostFiles, setHostAction, openImport,
    });
  }

  const linked = workspaceSessionLinks({
    hosts, byHost, tabs, workspaceShells, shells: shells.data, fileSessions: fileSessions.data,
    narrow, settings, activeTab, fromDirectory, resumeHost, openTab,
  });

  const sidebar = renderSshSidebar({
    tabs,
    tabsId,
    activeTab,
    shells: shells.data,
    connectionRead: connections,
    connectedCount,
    onActivate: (id) => {
      const tab = tabs.find((item) => item.id === id);
      if (tab) fromDirectory(() => openTab(tab));
    },
    onClose: closeTabs,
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
      closeScopes.current.set(tab.id, { connection: status?.connectionId ?? status?.attemptId ?? null, ids });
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
      pending,
      recent,
      selected: settings ? undefined : currentHost?.id,
      settings: Boolean(settings),
      onSelect: (host) => fromDirectory(() => chooseHost(host)),
      onConnect: (host) => fromDirectory(() => void connect(host)),
      onAction: (action) => fromDirectory(() => setHostAction(action)),
      onQuick: () => fromDirectory(() => setQuickTarget("")),
      onSettings: () => fromDirectory(() => openSetting(lastSetting ?? "grants")),
      commandRef: commandButton,
      onCommands: () => fromDirectory(() => openCommands(drawerButton.current ?? commandButton.current)),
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
    !importOpen &&
    quickTarget === undefined &&
    Boolean(openingFiles || (currentTab && !currentTab.quick && !currentTab.file));
  const auxiliary = renderSshAuxiliaryOverlays({
    palette, commandQuery, setCommandQuery, commandResults, showPalette, transfers, showTransfers,
    desktop, openTransferOrigin, vaultId: engine.vaultId, importOpen, importInvoker, drawerButton,
    commandButton, setImportOpen, setImportResult, refresh,
  });
  const reviews = renderSshConnectionOverlays({
    reviewAllowed, trust, dismissed, root, currentHost, challenge, setDismissed, openReview,
    refetchConnections, openingFiles, engine, disconnect, setError, unlockHostId, setUnlockHostId,
    hostQuery, connect, auth, rounds,
  });
  const hostDialogs = renderSshHostOverlays({
    hostAction, latestHost, hosts, directory, hostDraft, setHostDraft, setHostAction,
    hostApplied, connect, setError, connectTemporary, refresh, quickTarget, setQuickTarget, openTab,
  });
  return (
    <div
      ref={root}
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
          {error && (
            <p className="hu-callout danger" role="alert">
              {error}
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
              page: settingsPage,
              current: settings,
              pages: settingsPages,
              returnLabel:
                currentTab && (currentTab.file || currentTab.quick || currentStatus?.state === "connected")
                  ? "返回会话"
                  : "返回主机",
              onReturn: returnFromSettings,
              onSelect: (page) => {
                setRouteTargets(undefined);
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
          onClose: closeDirectory,
          onClosed: () => {
            setDrawer(null);
            const action = afterDirectoryClose.current;
            afterDirectoryClose.current = null;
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
