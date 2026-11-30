import { Badge, Button, DataTable, EmptyState, Field, IconButton, PageHead, SearchBox, Segmented, TabStrip, stripTabId } from "@huhu/ui";
import { Activity, ArrowRight, Cable, FileUp, Fingerprint, Folder, KeyRound, LockKeyhole, Monitor, Network, Play, Plus, Server, ShieldCheck, Terminal, TextCursorInput, Unplug, X } from "lucide-react";
import { createRequestId, host as desktopHost, queryKey, takeAutomationSource, useCapability, useEngine, useEngineEvents, useQueryClient, writeAutomationPlanLink, type ModuleProps } from "@huhu/workbench";
import { Fragment, useEffect, useId, useState, type ReactNode } from "react";
import type { z } from "zod";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { OutboundProxySummary } from "../shared/outbound-proxy.js";
import { directoryGroupPath, hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { ConnectionHop, ConnectionStatus, HostKeyPrompt } from "../shared/trust.js";
import { ReconnectSchedule } from "./ReconnectSchedule.js";
import { AttachedFiles, FileWorkspace } from "./FileWorkspace.js";
import type { FileSession } from "../shared/files.js";
import type { WorkbenchExecResult } from "../shared/exec.js";
import type { SshFileWindowHost } from "../shared/file-window.js";
import { HostEditorDialog } from "./HostEditorDialog.js";
import { HostDirectory } from "./HostDirectory.js";
import { HostImportDialog } from "./HostImportDialog.js";
import { HostKeyDialog, hostEndpoint } from "./HostKeyDialog.js";
import { HostRecordActionDialog } from "./HostRecordActionDialog.js";
import { KnownHostsPanel } from "./KnownHostsPanel.js";
import { AuthenticationDialog } from "./AuthenticationDialog.js";
import { KeyLibraryPanel } from "./KeyLibraryPanel.js";
import { authAvailability, authLabels, isManagedHost, type Host, type ManagedHost } from "./host-record.js";
import { WorkspaceLibrary } from "./WorkspaceLibrary.js";
import { ForwardingPanel } from "./ForwardingPanel.js";
import { MonitorDashboard } from "./MonitorDashboard.js";
import { MovableSshTerminal } from "./SshTerminalWindow.js";
import { RoutePanel } from "./RoutePanel.js";
import { QuickConnectionDialog, type QuickSession } from "./QuickConnectionDialog.js";
import type { ConfigureHost } from "../engine/auth-profile.js";
import { ShortcutPanel } from "./ShortcutPanel.js";
import { RecordTerminal, TerminalRecordingsPanel } from "./TerminalRecordings.js";
import { directJumpIds, routeForHost } from "../shared/route.js";
import { t } from "./i18n.js";
import { useDevicePreferences } from "./device-preferences.js";

interface Shell {
  id: string;
  hostId: string;
  name: string;
  state: "running" | "ended";
  source?: "external";
}
type ExecResult = { hostId: string; command: string; value: WorkbenchExecResult };

function execStatus(result: WorkbenchExecResult): string {
  const request = result.stopRequested === "cancel" ? "已请求取消，" : result.stopRequested === "timeout" ? "已超时，" : "";
  if (result.state === "unknown") return request + "远端退出状态未知";
  if (result.exitCode !== null) return request + `${t.exitCode} ${result.exitCode}`;
  return request + (result.exitSignal ? `退出信号 ${result.exitSignal}` : "远端已报告退出信号");
}

type Tab = "overview" | "terminal" | "exec" | "files" | "audit" | "known";
type HostAction = { kind: "create" } | { kind: "edit" | "copy" | "remove"; host: ManagedHost };
const CONNECTIONS = "ssh.connections.status";
const routeStages: Record<ConnectionHop["stage"], string> = {
  dialing: "拨号",
  trust: "核对主机身份",
  authenticating: "认证",
  answering: "等待回答",
  forwarding: "打开跳板连接",
  proxy: "建立首段出站代理连接",
  connected: "成功",
  failed: "失败",
};

function proxyDescription(proxy: OutboundProxySummary): string {
  if (proxy.source === "command") return "本机批准的 ProxyCommand";
  if (proxy.name) return `${proxy.source === "inherit" ? "Vault 默认代理" : "主机指定代理"} ${proxy.name}（${proxy.protocol === "socks5" ? "SOCKS5" : "HTTP CONNECT"}）`;
  return proxy.source === "inherit" ? "继承 Vault 默认，首段直连" : "按主机设置首段直连";
}

function groupPath(directory: z.output<typeof DirectoryView> | undefined, hostId: string): string {
  if (!directory) return "";
  const groups = new Map(directory.groups.map((group) => [group.groupId, group]));
  return directoryGroupPath(groups, directory.hosts.find((host) => host.hostId === hostId)?.groupId);
}

export function SshModule({ onNavigate, active = true }: Pick<ModuleProps, "onNavigate" | "active">) {
  const engine = useEngine();
  const qc = useQueryClient();
  const desktop = Boolean(desktopHost());
  const { fileOpenMode, hiddenNavigation } = useDevicePreferences();
  const hosts = useCapability<Host[]>("ssh.hosts.list", {});
  const directory = useCapability<z.output<typeof DirectoryView>>("ssh.hosts.directory", {});
  const connections = useCapability<ConnectionStatus[]>(CONNECTIONS, {});
  const refetchConnections = connections.refetch;
  const [sel, setSel] = useState<string | null>(null);
  const [showDirectory, setShowDirectory] = useState(false);
  const [workspaceSeed, setWorkspaceSeed] = useState<{ ids: string[]; temporary: boolean }>();
  const [routeTargets, setRouteTargets] = useState<string[]>();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [knownReview, setKnownReview] = useState<HostKeyPrompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openingShell, setOpeningShell] = useState<AbortController>();
  const [openingFiles, setOpeningFiles] = useState<AbortController>();
  const [connectError, setConnectError] = useState<{ hostId: string; message: string } | null>(null);
  const [requestHost, setRequestHost] = useState<string | null>(null);
  const [hostAction, setHostAction] = useState<HostAction | null>(null);
  const [cmd, setCmd] = useState("");
  const [result, setResult] = useState<ExecResult | null>(null);
  const [runningExec, setRunningExec] = useState<{ id: string; hostId: string; stopping: boolean } | null>(null);
  const [activeShell, setActiveShell] = useState<string | null>(null);
  const [closedShellTabs, setClosedShellTabs] = useState<ReadonlySet<string>>(() => new Set());
  const shellTabsId = useId();
  const [tab, setTab] = useState<Tab>("overview");
  const [query, setQuery] = useState("");
  const [quickTarget, setQuickTarget] = useState<string>();
  const [quickSession, setQuickSession] = useState<QuickSession>();
  const [workspaces, setWorkspaces] = useState(false);
  const [keyLibrary, setKeyLibrary] = useState(false);
  const [routes, setRoutes] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [recordings, setRecordings] = useState(false);
  const [forwarding, setForwarding] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [monitorPanelId, setMonitorPanelId] = useState<string>();
  const [fileView, showFileView] = useState(false);
  const [selectedFile, selectFile] = useState("");
  const [fileSeed, setFileSeed] = useState<FileSession | null>(null);
  const [importVault, setImportVault] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ vaultId: string; text: string; pending: boolean } | null>(null);
  const importStatus = importResult?.vaultId === engine.vaultId ? importResult : null;
  const recoveredHostId = connections.data?.find((status) => (status.state === "waiting" || status.state === "auth-waiting") && !status.workspace && !status.purpose)?.hostId;
  const host = (hosts.data ?? []).find((h) => h.id === (sel ?? recoveredHostId)) ?? hosts.data?.[0] ?? null;
  const execResult = result?.hostId === host?.id ? result : null;
  const outbound = useCapability<OutboundProxySummary>("ssh.outboundProxies.preview", host ? { hostId: host.id } : {}, { enabled: Boolean(host && isManagedHost(host)) });
  const shells = useCapability<Shell[]>("ssh.shells.list", host ? { hostId: host.id } : {});
  const jobs = useCapability<{ jobId: string; state: string }[]>("ssh.jobs.list", host ? { hostId: host.id } : {});
  const ownShells = shells.data?.filter(({ source, id }) => source !== "external" && !closedShellTabs.has(id)) ?? [];
  const externalShells = shells.data?.filter(({ source }) => source === "external") ?? [];
  const selectedShell = ownShells.find(({ id }) => id === activeShell);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("ssh.") });
  async function hostApplied(hostId: string | null) {
    setSel(hostId);
    setActiveShell(null);
    setResult(null);
    setTab("overview");
    await refresh();
    setHostAction(null);
  }

  useEffect(() => {
    void refetchConnections();
  }, [refetchConnections]);
  useEffect(() => {
    if (!active || !desktop) return;
    const source = takeAutomationSource(engine.vaultId, "ssh");
    if (source?.source.object.kind === "ssh-monitor-panel") {
      setMonitorPanelId(source.source.object.id);
      setMonitoring(true);
    }
    if (source?.source.object.kind === "ssh-forward-recovery") setForwarding(true);
  }, [active, desktop, engine.vaultId]);
  useEffect(() => {
    if (recoveredHostId) setSel((current) => current ?? recoveredHostId);
  }, [recoveredHostId]);
  useEngineEvents((e) => {
    if (e.type === "ssh.hostKeyPrompt" || e.type === "ssh.connectionChanged" || (e.type === "entity.changed" && "kind" in e.payload && e.payload.kind === "ssh-external-connection")) {
      void qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, CONNECTIONS), exact: true });
    }
    if (e.type === "entity.changed" && "kind" in e.payload && e.payload.kind === "ssh-external-shell") {
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
    }
    if (e.type === "entity.changed" && "kind" in e.payload && e.payload.kind === "ssh-exec-job") {
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.jobs.list"] });
    }
    if (e.type === "entity.changed" && "kind" in e.payload && (e.payload.kind === "ssh-host-directory" || e.payload.kind === "ssh-host")) {
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.hosts.directory"] });
      if (e.payload.kind === "ssh-host") void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.hosts.list"] });
    }
  });

  const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

  async function connect(h: Pick<Host, "id">) {
    setConnectError(null);
    setRequestHost(h.id);
    setSel(h.id);
    setTab("overview");
    try {
      await engine.call("ssh.connect", { hostId: h.id, ...(desktop && { background: true }) }, { write: true });
    } catch (e) {
      setConnectError({ hostId: h.id, message: message(e) });
    } finally {
      await refetchConnections();
      setRequestHost((current) => (current === h.id ? null : current));
    }
  }
  async function connectTemporary(input: ConfigureHost, password: string | undefined) {
    const id = crypto.randomUUID();
    const endpoint = input.user + "@" + hostEndpoint(input);
    const { hostId } = await engine
      .call<{ hostId: string }>(
        "ssh.quickConnections.start",
        { id, endpoint, authKind: "password", ...(password && { password }), jumpHostIds: input.jumpHostIds, ...(input.routeDisabled !== undefined && { routeDisabled: input.routeDisabled }) },
        { write: true },
      )
      .catch(async (error: unknown) => {
        await engine.call("ssh.quickConnections.close", { id }, { write: true }).catch(() => undefined);
        throw error;
      });
    setQuickSession({ id, hostId });
    setQuickTarget(endpoint);
    setHostAction(null);
  }

  function closeQuickDialog() {
    setQuickTarget(undefined);
    setQuickSession(undefined);
  }
  async function run() {
    if (!host || !cmd.trim() || runningExec) return;
    const id = createRequestId();
    const hostId = host.id;
    const command = cmd;
    setError(null);
    setResult(null);
    setRunningExec({ id, hostId, stopping: false });
    try {
      const value = await engine.call<WorkbenchExecResult>("ssh.exec.run", { hostId, command, execId: id, timeoutSec: 60 }, { write: true });
      setResult({ hostId, command, value });
    } catch (e) {
      setError(message(e));
    } finally {
      setRunningExec(null);
    }
  }
  async function cancelExec() {
    if (!runningExec || runningExec.stopping) return;
    const { id } = runningExec;
    setRunningExec({ ...runningExec, stopping: true });
    try {
      const { requested } = await engine.call<{ requested: boolean }>("ssh.exec.cancel", { execId: id }, { write: true });
      if (requested) return;
    } catch (e) {
      setError(message(e));
    }
    setRunningExec((current) => (current?.id === id ? { ...current, stopping: false } : current));
  }
  async function newShell() {
    if (!host || openingShell) return;
    const pending = new AbortController();
    setOpeningShell(pending);
    setError(null);
    try {
      const s = await engine.call<Shell>("ssh.shells.open", { hostId: host.id }, { write: true, signal: pending.signal });
      if (pending.signal.aborted) {
        await engine.call("ssh.shells.close", { id: s.id }, { write: true });
        return;
      }
      setActiveShell(s.id);
      await refresh();
    } catch (e) {
      if (!pending.signal.aborted) setError(message(e));
    } finally {
      setOpeningShell(undefined);
    }
  }
  async function endShell(id: string) {
    setError(null);
    try {
      await engine.call("ssh.shells.close", { id }, { write: true });
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }
  async function closeTerminalTabs(ids: readonly string[]) {
    setError(null);
    const closed = new Set<string>();
    for (const id of ids) {
      try {
        if (ownShells.some((shell) => shell.id === id && shell.state === "running")) {
          await engine.call("ssh.shells.close", { id }, { write: true });
        }
        closed.add(id);
      } catch (failure) {
        setError(message(failure));
      }
    }
    setClosedShellTabs((current) => new Set([...current, ...closed]));
    setActiveShell((current) => (current && closed.has(current) ? (ownShells.find(({ id }) => !closed.has(id))?.id ?? null) : current));
    await refresh();
    return closed.size === ids.length;
  }
  async function cancelJob(jobId: string) {
    setError(null);
    try {
      await engine.call("ssh.jobs.cancel", { jobId }, { write: true });
      await jobs.refetch();
    } catch (e) {
      setError(message(e));
    }
  }

  const byHost = new Map(connections.data?.filter(({ source, purpose }) => source !== "external" && !purpose).map((entry) => [entry.hostId, entry]));
  const externalConnections = connections.data?.filter(({ source, hostId, state }) => source === "external" && hostId === host?.id && (state === "connected" || state === "connecting")) ?? [];
  const connection = host ? byHost.get(host.id) : undefined;
  const openingSession = connections.data?.find((status) => status.hostId === host?.id && status.purpose === "shell" && (status.state === "waiting" || status.state === "key-changed" || status.state === "auth-waiting"));
  const openingFileSession = connections.data?.find((status) => status.hostId === host?.id && status.purpose === "files" && (status.state === "waiting" || status.state === "key-changed" || status.state === "auth-waiting"));
  const isConn = connection?.state === "connected";
  const waiting = connection?.state === "waiting";
  const authWaiting = connection?.state === "auth-waiting";
  const authPrompt = authWaiting && !connection.workspace ? connection.authPrompt : null;
  const changed = connection?.state === "key-changed";
  const workspacePrompt = (waiting || changed) && connection.workspace;
  const prompt = waiting || changed ? connection.prompt : null;
  const reconnect = connection?.reconnect;
  const connecting = connection?.state === "connecting" || Boolean(reconnect) || (host !== null && requestHost === host.id);
  const status = isConn ? "connected" : connecting || waiting || authWaiting ? "connecting" : "disconnected";
  const failure = connection?.state === "failed" ? connection : null;
  const requestError = connectError?.hostId === host?.id ? connectError?.message : null;
  const openReview = (item: HostKeyPrompt | null) => {
    if (item) setDismissed(item.promptId);
    setKnownReview(item);
    setTab("known");
  };
  const audit = useCapability<{ at: string; action: string; hostId: string; result?: string; detail?: string }[]>("ssh.audit.list", { limit: 100 });
  const searchTerms = hostSearchTerms(query);
  const shown = (hosts.data ?? []).filter((h) => matchesHostSearch(h, searchTerms));
  let nextRoute: Host[] = [];
  if (host) {
    try {
      nextRoute = routeForHost(new Map(hosts.data?.map((item) => [item.id, item])), host.id).slice(0, -1);
    } catch {
      // The route editor displays missing or invalid configuration separately from the last connection.
    }
  }
  async function disconnect(h: Host, attemptId?: string) {
    setConnectError(null);
    try {
      await engine.call("ssh.disconnect", { hostId: h.id, ...(attemptId && { attemptId }) }, { write: true });
      await refetchConnections();
    } catch (e) {
      setConnectError({ hostId: h.id, message: message(e) });
    }
  }
  async function openFiles(session?: FileSession) {
    if (session) {
      const windowHost = (globalThis as { huhuHost?: SshFileWindowHost }).huhuHost;
      if (fileOpenMode === "window" && windowHost?.openSshFileWindow) {
        await windowHost.openSshFileWindow({ vaultId: engine.vaultId, fileSessionId: session.fileSessionId });
        return;
      }
      setFileSeed(session);
      selectFile(session.fileSessionId);
    }
    showFileView(true);
  }
  async function openHostFiles(h: Host) {
    if (openingFiles) return;
    setSel(h.id);
    setTab("overview");
    setConnectError(null);
    const pending = new AbortController();
    setOpeningFiles(pending);
    try {
      const session = await engine.call<FileSession>("ssh.fileSessions.open", { hostId: h.id, independent: true }, { write: true, signal: pending.signal });
      if (pending.signal.aborted) {
        await engine.call("ssh.fileSessions.close", { fileSessionId: session.fileSessionId }, { write: true });
        return;
      }
      try {
        await openFiles(session);
      } catch (error) {
        setFileSeed(session);
        selectFile(session.fileSessionId);
        showFileView(true);
        setConnectError({ hostId: h.id, message: message(error) });
      }
    } catch (error) {
      if (!pending.signal.aborted) setConnectError({ hostId: h.id, message: message(error) });
    } finally {
      setOpeningFiles(undefined);
      await refetchConnections();
    }
  }
  const withFileWorkspace = (content: ReactNode) => (
    <>
      <div className="ssh-file-view" hidden={fileView}>
        {content}
      </div>
      <FileWorkspace active={fileView} selectedId={selectedFile} seed={fileSeed} select={selectFile} onBack={() => showFileView(false)} />
      {quickTarget !== undefined ? (
        <QuickConnectionDialog
          initial={quickTarget}
          {...(quickSession && { initialSession: quickSession })}
          onClose={closeQuickDialog}
          onReview={(item) => {
            closeQuickDialog();
            setShowDirectory(false);
            openReview(item);
          }}
        />
      ) : null}
    </>
  );
  if (workspaces)
    return withFileWorkspace(
      <WorkspaceLibrary
        shown={active && !fileView}
        connections={connections.data ?? []}
        onHosts={() => {
          setWorkspaceSeed(undefined);
          setWorkspaces(false);
        }}
        onFiles={openFiles}
        seed={workspaceSeed}
      />,
    );
  if (keyLibrary)
    return (
      <KeyLibraryPanel
        onBack={() => {
          setKeyLibrary(false);
          void refresh();
        }}
      />
    );
  if (recordings) return <TerminalRecordingsPanel onBack={() => setRecordings(false)} />;
  if (routes)
    return (
      <RoutePanel
        hosts={hosts.data ?? []}
        connections={connections.data ?? []}
        defaultTargets={routeTargets}
        onBack={() => {
          setRouteTargets(undefined);
          setRoutes(false);
        }}
        onChanged={refresh}
      />
    );
  if (shortcuts)
    return (
      <div className="hu-stack">
        <div>
          <Button type="button" onClick={() => setShortcuts(false)}>
            返回主机
          </Button>
        </div>
        <ShortcutPanel />
      </div>
    );
  if (monitoring)
    return withFileWorkspace(
      <MonitorDashboard
        directory={directory.data}
        initialPanelId={monitorPanelId}
        onNavigate={onNavigate}
        onBack={() => {
          setMonitoring(false);
          setMonitorPanelId(undefined);
        }}
        onReview={(prompt) => {
          setMonitoring(false);
          setMonitorPanelId(undefined);
          openReview(prompt);
        }}
      />,
    );
  if (forwarding)
    return withFileWorkspace(
      <ForwardingPanel
        hosts={hosts.data ?? []}
        onBack={() => setForwarding(false)}
        onPlan={
          desktop && onNavigate
            ? (planId) => {
                writeAutomationPlanLink(engine.vaultId, planId);
                onNavigate("automations");
              }
            : undefined
        }
        onReview={(prompt) => {
          setForwarding(false);
          openReview(prompt);
        }}
      />,
    );
  if (showDirectory) {
    function openFromDirectory(h: Host) {
      setSel(h.id);
      setActiveShell(null);
      setResult(null);
      setTab("overview");
      setShowDirectory(false);
    }
    return withFileWorkspace(
      <HostDirectory
        directory={directory.data}
        hosts={hosts.data ?? []}
        statuses={byHost}
        onBack={() => setShowDirectory(false)}
        onOpen={openFromDirectory}
        onConnect={(h) => {
          openFromDirectory(h);
          void connect(h);
        }}
        onFiles={(h) => {
          openFromDirectory(h);
          void openHostFiles(h);
        }}
        onWorkspace={(ids, temporary) => {
          setWorkspaceSeed({ ids, temporary });
          setWorkspaces(true);
        }}
        onRoute={
          desktop
            ? (ids) => {
                setRouteTargets(ids);
                setRoutes(true);
              }
            : undefined
        }
        onCreate={
          desktop
            ? () => {
                setShowDirectory(false);
                setHostAction({ kind: "create" });
              }
            : undefined
        }
        onImport={
          desktop
            ? () => {
                setShowDirectory(false);
                setImportVault(engine.vaultId);
              }
            : undefined
        }
        onQuickConnect={desktop ? setQuickTarget : undefined}
        onHostAction={
          desktop
            ? (kind, h) => {
                openFromDirectory(h);
                setHostAction({ kind, host: h });
              }
            : undefined
        }
        onChanged={refresh}
      />,
    );
  }
  return withFileWorkspace(
    <div className="hu-module-layout hu-execution-module" data-testid="ssh-module">
      <aside className="hu-resource-pane" aria-label={t.title}>
        <div className="hu-resource-head ssh-resource-head">
          {!hiddenNavigation.includes("workspaces") && (
            <Button variant="ghost" onClick={() => setWorkspaces(true)}>
              工作区
            </Button>
          )}
          {!hiddenNavigation.includes("files") && (
            <Button variant="ghost" onClick={() => openFiles()}>
              独立文件会话
            </Button>
          )}
          {!hiddenNavigation.includes("forwarding") && (
            <Button variant="ghost" onClick={() => setForwarding(true)}>
              端口转发
            </Button>
          )}
          {!hiddenNavigation.includes("monitoring") && (
            <Button variant="ghost" onClick={() => setMonitoring(true)}>
              监控
            </Button>
          )}
          <div className="row">
            <span className="hu-flex-fill ssh-resource-title">{t.hosts}</span>
            <span className="ssh-count">{(hosts.data ?? []).length}</span>
            {desktop ? <IconButton icon={Plus} label="新增 SSH 主机" onClick={() => setHostAction({ kind: "create" })} /> : null}
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="搜索主机…" />
          {desktop ? (
            <Button variant="ghost" onClick={() => setQuickTarget(query)}>
              快速连接
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => setShowDirectory(true)}>
            主机目录
          </Button>
        </div>
        <div className="hu-resource-list">
          <div className="ssh-list-label">连接配置</div>
          {shown.map((h) => (
            <button
              key={h.id}
              type="button"
              className={`ssh-resource-row ssh-session-row${host?.id === h.id ? " active" : ""}`}
              aria-current={host?.id === h.id}
              onClick={() => {
                setSel(h.id);
                setActiveShell(null);
                setResult(null);
                setTab("overview");
              }}
            >
              <Server size={17} aria-hidden />
              <span className="hu-flex-fill">
                <strong>{h.name}</strong>
                <span className="small muted">
                  {h.user}@{h.host}
                </span>
              </span>
              {byHost.get(h.id)?.state === "waiting" ? <Badge tone="warning">待核对</Badge> : null}
              {byHost.get(h.id)?.state === "auth-waiting" ? <Badge tone="warning">待认证</Badge> : null}
              {byHost.get(h.id)?.state === "key-changed" ? <Badge tone="danger">密钥变化</Badge> : null}
              {!isManagedHost(h) && <Badge tone="warning">需要修复</Badge>}
              <span className={`hu-execution-status-dot ${byHost.get(h.id)?.state === "connected" ? "connected" : "disconnected"}`} aria-label={byHost.get(h.id)?.state === "connected" ? t.connected : t.notConnected} />
            </button>
          ))}
        </div>
        <div className="ssh-pane-foot">
          <div className="row">
            <LockKeyhole size={15} aria-hidden /> 本机 SSH 认证
          </div>
          <span className="muted small">连接、PTY 与 Exec 独立管理</span>
          {onNavigate && (
            <Button variant="ghost" onClick={() => onNavigate("settings", "ssh")}>
              SSH 设置
            </Button>
          )}
          <Button variant="ghost" icon={Fingerprint} onClick={() => openReview(null)}>
            已知主机
          </Button>
          {desktop && !hiddenNavigation.includes("keys") && (
            <Button variant="ghost" icon={KeyRound} onClick={() => setKeyLibrary(true)}>
              密钥
            </Button>
          )}
          {desktop && !hiddenNavigation.includes("routes") && (
            <Button variant="ghost" icon={Network} onClick={() => setRoutes(true)}>
              跳板路由
            </Button>
          )}
          {desktop && !hiddenNavigation.includes("recordings") && (
            <Button variant="ghost" icon={Activity} onClick={() => setRecordings(true)}>
              会话日志
            </Button>
          )}
          {!hiddenNavigation.includes("shortcuts") && (
            <Button variant="ghost" icon={TextCursorInput} onClick={() => setShortcuts(true)}>
              快捷命令
            </Button>
          )}
          {!hiddenNavigation.includes("audit") && (
            <Button variant="ghost" icon={Activity} onClick={() => setTab("audit")}>
              全部连接审计
            </Button>
          )}
        </div>
      </aside>
      <main className="hu-view-content">
        <PageHead
          title={tab === "known" ? "已知主机" : (host?.name ?? t.title)}
          description={tab === "known" ? "核对 HUHU 已保存的服务器指纹。" : host ? hostEndpoint(host) : "通过统一连接配置管理远程工作环境。"}
          actions={
            <>
              {desktop ? (
                <Button icon={FileUp} onClick={() => setImportVault(engine.vaultId)}>
                  {importStatus?.pending ? "补齐导入分组" : "导入主机"}
                </Button>
              ) : null}
              {host &&
                tab === "overview" &&
                isManagedHost(host) &&
                (openingFiles ? (
                  <>
                    {openingFileSession && dismissed && <Button onClick={() => setDismissed(null)}>继续打开文件</Button>}
                    <Button onClick={() => openingFiles.abort()}>取消打开文件</Button>
                  </>
                ) : (
                  <Button icon={Folder} onClick={() => void openHostFiles(host)}>
                    打开独立文件管理
                  </Button>
                ))}
              {host && tab !== "known" ? (
                isConn ? (
                  <Button icon={Unplug} onClick={() => void disconnect(host)}>
                    {t.disconnect}
                  </Button>
                ) : authWaiting ? (
                  <Button
                    variant="primary"
                    onClick={() => {
                      if (connection.workspace) setWorkspaces(true);
                      else {
                        setTab("overview");
                        setDismissed(null);
                      }
                    }}
                  >
                    继续交互认证
                  </Button>
                ) : waiting ? (
                  <Button
                    icon={Fingerprint}
                    variant="primary"
                    onClick={() => {
                      if (workspacePrompt) {
                        setWorkspaces(true);
                        return;
                      }
                      setTab("overview");
                      setDismissed(null);
                    }}
                  >
                    {workspacePrompt ? "在工作区核对主机指纹" : "核对主机指纹"}
                  </Button>
                ) : connecting ? (
                  <Button onClick={() => void disconnect(host)}>{reconnect ? "取消自动重连" : "取消连接"}</Button>
                ) : (
                  <Button variant="primary" icon={Cable} disabled={!isManagedHost(host)} onClick={() => void connect(host)}>
                    {t.connect}
                  </Button>
                )
              ) : null}
              {host && tab !== "known" && reconnect && (waiting || authWaiting) && <Button onClick={() => void disconnect(host)}>取消自动重连</Button>}
            </>
          }
        />
        <div className="hu-toolbar">
          <Segmented<Tab>
            label="SSH 功能"
            value={tab}
            onChange={setTab}
            options={[
              { value: "overview", label: "连接概览", icon: Server },
              { value: "terminal", label: "交互终端", icon: Terminal },
              { value: "exec", label: "Exec", icon: Terminal },
              { value: "files", label: "文件", icon: Folder },
              { value: "audit", label: "审计", icon: Activity },
              { value: "known", label: "已知主机", icon: Fingerprint },
            ]}
          />
          <span className="hu-flex-fill" />
          {host && tab !== "known" ? (
            <Badge tone={isConn ? "success" : changed ? "danger" : waiting ? "warning" : "neutral"}>{isConn ? t.connected : changed ? "密钥变化，连接已阻断" : waiting ? "等待核对主机指纹" : connecting ? "连接中" : t.notConnected}</Badge>
          ) : null}
        </div>
        {host && tab !== "known" && reconnect && <ReconnectSchedule progress={reconnect} />}
        <div role="status">
          {importStatus ? (
            <div className="hu-callout">
              <p>{importStatus.text}</p>
            </div>
          ) : null}
        </div>
        {error ? (
          <div role="alert" className="hu-callout danger">
            <p>{error}</p>
          </div>
        ) : null}
        {tab !== "known" && changed ? (
          <div role="alert" className="hu-callout danger">
            <p>
              连接到「{connection.prompt.target.name}」时，第 {connection.prompt.hop + 1} 跳「{connection.prompt.server.name}」的主机密钥发生变化。
            </p>
            <Button onClick={() => openReview(connection.prompt)}>到已知主机复核</Button>
          </div>
        ) : null}
        {tab !== "known" && ((failure && !reconnect) || (requestError && !changed)) ? (
          <div role="alert" className="hu-callout danger">
            <p>
              {failure?.server ? `第 ${(failure.hop ?? 0) + 1} 跳 · ${failure.server.name} · ` : ""}
              {failure?.message ?? requestError}
            </p>
          </div>
        ) : null}
        {!host && tab !== "audit" && tab !== "known" ? (
          <EmptyState
            icon={Server}
            title={desktop ? t.noHosts : "还没有 SSH 主机"}
            action={
              desktop ? (
                <Button variant="primary" icon={Plus} onClick={() => setHostAction({ kind: "create" })}>
                  新增主机
                </Button>
              ) : null
            }
          />
        ) : null}
        {tab === "known" ? (
          <KnownHostsPanel desktop={desktop} review={knownReview} />
        ) : tab === "audit" ? (
          <div className="hu-scroll ssh-pad" data-testid="ssh-audit">
            <div className="row ssh-section-heading">
              <h3 className="hu-flex-fill">全部连接审计</h3>
            </div>
            <DataTable
              label="连接审计"
              rows={(audit.data ?? []).map((a, i) => ({ ...a, key: `${a.at}-${i}` }))}
              rowKey={(a) => a.key}
              rowTestId="ssh-audit-row"
              columns={[
                { id: "at", header: "时间", width: 170, className: "mono", cell: (a) => new Date(a.at).toLocaleString("zh-CN") },
                { id: "action", header: "动作", width: 140, cell: (a) => a.action },
                { id: "host", header: "主机", width: 200, cell: (a) => (hosts.data ?? []).find((h) => h.id === a.hostId)?.name ?? "—" },
                { id: "result", header: "结果", width: 260, cell: (a) => a.result ?? a.detail ?? "" },
              ]}
            />
            {(audit.data ?? []).length === 0 ? <EmptyState icon={Activity} title="还没有连接审计记录" /> : null}
          </div>
        ) : host && tab === "overview" ? (
          <div className="hu-scroll ssh-pad">
            <div className="ssh-connection-hero">
              <div className={`ssh-server-icon ${status}`}>
                <Server size={30} aria-hidden />
              </div>
              <div className="hu-flex-fill">
                <h2>
                  {host.user}@{host.host}
                </h2>
                <p>{isConn ? "连接已就绪，可打开终端、执行命令或浏览文件。" : "连接前会验证主机密钥，并要求你确认指纹。"}</p>
              </div>
              {isConn ? (
                <Button variant="primary" icon={Terminal} onClick={() => setTab("terminal")}>
                  打开终端
                </Button>
              ) : null}
            </div>
            {externalConnections.length ? (
              <section className="hu-card">
                <div className="ssh-section-heading">
                  <h3>外部工具连接</h3>
                </div>
                <ul>
                  {externalConnections.map(({ attemptId, state }) => (
                    <li key={attemptId}>
                      <div className="row">
                        <code>{attemptId}</code>
                        <span className="hu-flex-fill">{state === "connected" ? "已连接" : "连接中"}</span>
                        <Button icon={Unplug} aria-label={`断开 ${attemptId}`} onClick={() => void disconnect(host, attemptId)}>
                          断开
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <div className="ssh-meta-grid">
              {[
                { Icon: KeyRound, label: "认证方式", value: authLabels[host.auth.kind] },
                { Icon: Network, label: "下次连接路径", value: directJumpIds(host).length > 0 ? "经跳板转发" : "直接连接" },
                { Icon: ShieldCheck, label: "主机信任", value: isConn ? "已核验本次连接" : changed ? "指纹变化，待复核" : "连接时核验主机身份" },
                { Icon: Folder, label: "分组", value: groupPath(directory.data, host.id) },
              ]
                .filter(({ value }) => value)
                .map(({ Icon, label, value }) => (
                  <div key={label} className="ssh-stat">
                    <span className="muted small">
                      <Icon size={13} aria-hidden /> {label}
                    </span>
                    <strong>{value}</strong>
                  </div>
                ))}
            </div>
            <section className="hu-card hu-execution-connection-route" data-testid="ssh-route">
              <div className="ssh-section-heading">
                <h3>下次连接路径</h3>
              </div>
              <div className="ssh-route">
                <div>
                  <Monitor size={22} aria-hidden />
                  <strong>本地工作台</strong>
                  <span>Desktop host</span>
                </div>
                <ArrowRight size={18} aria-hidden />
                {outbound.data?.name && (
                  <>
                    <div>
                      <Cable size={22} aria-hidden />
                      <strong>{proxyDescription(outbound.data)}</strong>
                    </div>
                    <ArrowRight size={18} aria-hidden />
                  </>
                )}
                {nextRoute.map((jump) => {
                  return (
                    <Fragment key={jump.id}>
                      <div>
                        <Network size={22} aria-hidden />
                        <strong>{jump.name}</strong>
                        <span>{jump.host}</span>
                      </div>
                      <ArrowRight size={18} aria-hidden />
                    </Fragment>
                  );
                })}
                <div className="ssh-route-target">
                  <Server size={22} aria-hidden />
                  <strong>{host.name}</strong>
                  <span>
                    {host.host}:{host.port}
                  </span>
                </div>
              </div>
              {outbound.data && !outbound.data.name && <p>{proxyDescription(outbound.data)}</p>}
              {outbound.isError && <p role="status">无法读取此主机的首段出站配置。</p>}
            </section>
            {Boolean(connection?.route?.length) && (
              <section className="hu-card ssh-connection-config" aria-label="实际连接路径">
                <h3>实际连接路径</h3>
                {connection?.connectionId && (
                  <p>
                    连接 {connection.connectionId} · {ownShells.filter((shell) => shell.state === "running").length} 个活动终端
                  </p>
                )}
                <ol>
                  {connection?.route?.map((hop, index) => (
                    <li key={`${hop.id}:${index}`}>
                      {hop.name} · {hop.user}@{hostEndpoint(hop)} · {hop.auth === "key-library" ? "密钥库" : hop.auth === "keyboard-interactive" ? "交互认证" : authLabels[hop.auth]} ·{" "}
                      {hop.timeline.map(({ stage }) => routeStages[stage]).join(" → ")}
                      {hop.outboundProxy ? <span> · {proxyDescription(hop.outboundProxy)}</span> : null}
                      {hop.viaShell ? <span> · ViaShell</span> : null}
                      {hop.verifiedHost?.kind === "certificate" && (
                        <span>
                          {" "}
                          · 主机证书 <code>{hop.verifiedHost.fingerprint}</code> · 签发 CA <code>{hop.verifiedHost.authority}</code>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <section className="hu-card ssh-connection-config">
              <h3>连接与安全</h3>
              <div className="ssh-definition">
                <span>认证状态</span>
                <span data-testid="ssh-host-auth-state">{authAvailability(host)}</span>
                <span>主机密钥</span>
                <code>{isConn ? "已核验本次连接" : "首次连接时确认指纹"}</code>
                <span>会话策略</span>
                <code>独立 PTY / Exec · 用户断开后撤销租约</code>
              </div>
              {desktop && isManagedHost(host) ? (
                <div className="row">
                  <span className="hu-flex-fill" />
                  <Button data-testid="ssh-host-edit" onClick={() => setHostAction({ kind: "edit", host })}>
                    编辑主机
                  </Button>
                  <Button onClick={() => setHostAction({ kind: "copy", host })}>复制主机</Button>
                  <Button variant="danger" onClick={() => setHostAction({ kind: "remove", host })}>
                    删除主机
                  </Button>
                </div>
              ) : null}
            </section>
          </div>
        ) : host && tab === "exec" ? (
          <div className="hu-scroll ssh-pad">
            <div className="ssh-section-heading">
              <h3>独立远程命令</h3>
              <p className="muted">Exec 不占用交互终端；输出与连接审计分别记录。</p>
            </div>
            <div className="ssh-command-card">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run();
                }}
              >
                <Field label={t.exec}>
                  <input aria-label={t.exec} placeholder="uname -a" value={cmd} onChange={(e) => setCmd(e.target.value)} disabled={!isConn} />
                </Field>
                <div className="row">
                  <div className="ssh-command-presets">
                    {["uname -a", "pwd", "df -h", "whoami"].map((c) => (
                      <button key={c} type="button" onClick={() => setCmd(c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                  <span className="hu-flex-fill" />
                  {runningExec?.hostId === host.id && (
                    <Button type="button" disabled={runningExec.stopping} onClick={() => void cancelExec()}>
                      {runningExec.stopping ? "正在等待退出" : "取消远程命令"}
                    </Button>
                  )}
                  <Button type="submit" variant="primary" icon={Play} disabled={!cmd.trim() || !isConn || Boolean(runningExec)}>
                    {t.run}
                  </Button>
                </div>
                {!isConn ? <p className="ssh-warning-text small">请先连接主机，才能使用 Exec。</p> : null}
              </form>
            </div>
            {Boolean(jobs.data?.length) && (
              <section className="hu-card">
                <div className="ssh-section-heading">
                  <h3>外部工具作业</h3>
                </div>
                <ul>
                  {jobs.data?.map(({ jobId, state }) => (
                    <li key={jobId}>
                      <div className="row">
                        <code>{jobId}</code>
                        <span className="hu-flex-fill">{state}</span>
                        {["connecting", "ready", "dispatching", "running"].includes(state) && (
                          <Button variant="danger" icon={X} aria-label={`取消外部作业 ${jobId}`} onClick={() => void cancelJob(jobId)}>
                            取消外部作业
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div role="status" className="small">
              {execResult && !runningExec && (
                <>
                  <Badge tone={execResult.value.exitCode === 0 ? "success" : "neutral"}>{execStatus(execResult.value)}</Badge>
                  {execResult.value.stdout.truncated && <p>标准输出已截断，跳过 {execResult.value.stdout.skippedBytes} 字节。</p>}
                  {execResult.value.stderr.truncated && <p>标准错误已截断，跳过 {execResult.value.stderr.skippedBytes} 字节。</p>}
                </>
              )}
            </div>
            {execResult ? (
              <div className="ssh-exec-result">
                <div className="row">
                  <code className="hu-flex-fill">$ {execResult.command}</code>
                  <span className="small muted">{execResult.value.ms} ms</span>
                </div>
                <h4>标准输出</h4>
                <pre data-testid="exec-output">{execResult.value.stdout.text}</pre>
                {execResult.value.stderr.text && (
                  <>
                    <h4>标准错误</h4>
                    <pre data-testid="exec-stderr">{execResult.value.stderr.text}</pre>
                  </>
                )}
              </div>
            ) : (
              <EmptyState icon={Terminal} title="命令输出会显示在这里" hint="试试 uname -a 或 df -h。" />
            )}
          </div>
        ) : host && tab === "terminal" ? (
          <div className="hu-ssh-console">
            <TabStrip
              label={t.shells}
              idBase={shellTabsId}
              tabTestId="shell-tab"
              tabs={ownShells.map(({ id, name, state }) => ({ id, label: state === "ended" ? `${name}（已结束）` : name, icon: <Terminal size={13} aria-hidden />, running: state === "running" }))}
              activeId={activeShell}
              onActivate={setActiveShell}
              onClose={closeTerminalTabs}
              closeImpact={(tab) => (tab.running ? "结束该终端。文件会话与隧道持续使用各自的连接租约。" : undefined)}
              actions={
                <>
                  {openingShell && openingSession && dismissed && <Button onClick={() => setDismissed(null)}>继续打开终端</Button>}
                  {openingShell && <Button onClick={() => openingShell.abort()}>取消打开终端</Button>}
                  <IconButton icon={Plus} label={t.newShell} disabled={!isConn || Boolean(openingShell)} onClick={() => void newShell()} />
                </>
              }
            />
            {externalShells.length ? (
              <section className="hu-card">
                <div className="ssh-section-heading">
                  <h3>外部工具终端</h3>
                </div>
                <ul>
                  {externalShells.map(({ id, state }) => (
                    <li key={id}>
                      <div className="row">
                        <code>{id}</code>
                        <span className="hu-flex-fill">{state === "ended" ? "已结束" : "运行中"}</span>
                        <Button variant="danger" icon={X} aria-label={`${t.endShell} ${id}`} disabled={state === "ended"} onClick={() => void endShell(id)}>
                          {t.endShell}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {selectedShell ? (
              <div className="ssh-console-stage" role="tabpanel" aria-labelledby={stripTabId(shellTabsId, selectedShell.id)}>
                <div className="ssh-console-panel" style={{ height: "52vh" }}>
                  <div className="hu-ssh-console-panel-head">
                    <Terminal size={13} aria-hidden />
                    <strong className="hu-flex-fill">{selectedShell.name}</strong>
                    {selectedShell.state === "running" && <RecordTerminal key={selectedShell.id} shellId={selectedShell.id} />}
                    <Button variant="danger" icon={X} onClick={() => void endShell(selectedShell.id)}>
                      {t.endShell}
                    </Button>
                  </div>
                  <MovableSshTerminal key={selectedShell.id} name={selectedShell.name} baseUrl={engine.endpoint.baseUrl} token={engine.endpoint.token} sessionId={selectedShell.id} ariaLabel={t.terminalLabel} />
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Terminal}
                title={isConn ? "为这台主机打开交互终端" : "先连接主机，再打开终端"}
                hint="SSH shell、单次 Exec 和文件传输共用主机连接，各自保有独立的通道与生命周期。"
                action={
                  <Button variant="primary" icon={Plus} disabled={!isConn || Boolean(openingShell)} onClick={() => void newShell()}>
                    {t.newShell}
                  </Button>
                }
              />
            )}
          </div>
        ) : host && tab === "files" ? (
          isConn || selectedShell?.state === "running" ? (
            <div className="hu-scroll ssh-pad">
              <AttachedFiles key={`${host.id}:${selectedShell?.id ?? ""}`} hostId={host.id} shellId={selectedShell?.state === "running" ? selectedShell.id : null} onOpen={openFiles} />
            </div>
          ) : (
            <EmptyState icon={Folder} title="先连接主机，再浏览文件" />
          )
        ) : null}
      </main>
      {desktop ? (
        <HostImportDialog
          key={engine.vaultId}
          open={importVault === engine.vaultId}
          onClose={() => setImportVault((current) => (current === engine.vaultId ? null : current))}
          onResult={async ({ imported, groups }) => {
            const pending = groups.state === "pending";
            setImportResult({ vaultId: engine.vaultId, text: pending ? `已保存 ${imported.length} 台主机，分组待补齐。` : `已导入 ${imported.length} 台主机。`, pending });
            await qc.invalidateQueries({ predicate: ({ queryKey: [vault, capability] }) => vault === engine.vaultId && (capability === "ssh.hosts.list" || capability === "ssh.hosts.directory") });
          }}
        />
      ) : null}
      {tab === "overview" && openingFiles && (openingFileSession?.state === "waiting" || openingFileSession?.state === "key-changed") && dismissed !== openingFileSession.prompt.promptId && (
        <HostKeyDialog
          key={openingFileSession.prompt.promptId}
          prompt={openingFileSession.prompt}
          changed={openingFileSession.state === "key-changed"}
          onClose={() => setDismissed(openingFileSession.prompt.promptId)}
          onReview={() => openReview(openingFileSession.prompt)}
          onRefresh={refetchConnections}
        />
      )}
      {tab === "overview" && openingFiles && openingFileSession?.state === "auth-waiting" && dismissed !== openingFileSession.authPrompt.promptId && (
        <AuthenticationDialog key={openingFileSession.authPrompt.promptId} prompt={openingFileSession.authPrompt} onClose={() => setDismissed(openingFileSession.authPrompt.promptId)} onAnswered={refetchConnections} />
      )}
      {tab === "terminal" && (openingSession?.state === "waiting" || openingSession?.state === "key-changed") && dismissed !== openingSession.prompt.promptId && (
        <HostKeyDialog
          key={openingSession.prompt.promptId}
          prompt={openingSession.prompt}
          changed={openingSession.state === "key-changed"}
          onClose={() => setDismissed(openingSession.prompt.promptId)}
          onReview={() => openReview(openingSession.prompt)}
          onRefresh={refetchConnections}
        />
      )}
      {tab === "terminal" && openingSession?.state === "auth-waiting" && dismissed !== openingSession.authPrompt.promptId && (
        <AuthenticationDialog key={openingSession.authPrompt.promptId} prompt={openingSession.authPrompt} onClose={() => setDismissed(openingSession.authPrompt.promptId)} onAnswered={refetchConnections} />
      )}
      {prompt && !workspacePrompt && tab === "overview" && dismissed !== prompt.promptId && !hostAction && importVault !== engine.vaultId ? (
        <HostKeyDialog key={prompt.promptId} prompt={prompt} changed={changed} onClose={() => setDismissed(prompt.promptId)} onReview={() => openReview(prompt)} onRefresh={refetchConnections} />
      ) : null}
      {authPrompt && tab === "overview" && dismissed !== authPrompt.promptId && !hostAction && importVault !== engine.vaultId && (
        <AuthenticationDialog key={authPrompt.promptId} prompt={authPrompt} onClose={() => setDismissed(authPrompt.promptId)} onAnswered={refetchConnections} />
      )}
      {desktop && (hostAction?.kind === "create" || hostAction?.kind === "edit") ? (
        <HostEditorDialog
          editing={hostAction.kind === "edit" ? hostAction.host : null}
          hosts={hosts.data ?? []}
          group={hostAction.kind === "edit" ? groupPath(directory.data, hostAction.host.id) : ""}
          onClose={() => setHostAction(null)}
          onSaved={async (hostId, connectAfterSave) => {
            await hostApplied(hostId);
            if (connectAfterSave) await connect({ id: hostId });
          }}
          onTemporary={connectTemporary}
        />
      ) : null}
      {desktop && (hostAction?.kind === "copy" || hostAction?.kind === "remove") ? (
        <HostRecordActionDialog
          action={hostAction.kind}
          host={hostAction.host}
          hosts={hosts.data ?? []}
          onClose={() => setHostAction(null)}
          onApplied={hostApplied}
          onEdit={(host) => setHostAction({ kind: "edit", host })}
          onRefresh={refresh}
        />
      ) : null}
    </div>,
  );
}
