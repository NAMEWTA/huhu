import { ContentButton } from "@huhu/ui/controls";
import { useWebSelection } from "@huhu/workbench/web-location";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  DialogPresence,
  IconButton,
  SlideDrawer,
  Badge,
  Button,
  Dialog,
  Field,
  SearchBox,
  TabStrip,
  stripTabId,
  useNarrowNavigation,
} from "@huhu/ui";
import { CalendarDateRangeField, type DateRange } from "@huhu/ui/date-controls";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { DataTable } from "@huhu/ui/data-table";
import { Folder, List, PanelLeft, Play } from "lucide-react";
import {
  useWorkbenchTimeZone,
  createRequestId,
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
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import type { ConfigureHost } from "../engine/auth-profile.js";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { WorkbenchExecResult } from "../shared/exec.js";
import type { FileSession } from "../shared/files.js";
import { directoryGroupPath, hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import type { SshFileWindowHost } from "../shared/file-window.js";
import type { OutboundProxySummary } from "../shared/outbound-proxy.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { WorkspaceRun } from "../shared/workspace.js";
import type { ConnectionStatus, HostKeyPrompt, KnownHostKey } from "../shared/trust.js";
import { Authorizations } from "./Authorizations.js";
import { AuthenticationDialog } from "./AuthenticationDialog.js";
import {
  ConnectionProgress,
  ConnectionWorkspace,
  runningConnectionShells,
  sessionLabels,
  type ResumeSession,
  type SessionView,
  type Shell,
} from "./ConnectionWorkspace.js";
import { FileWorkspace } from "./FileWorkspace.js";
import { ForwardingPanel } from "./ForwardingPanel.js";
import { HostDirectory, type DirectoryReturnFocus } from "./HostDirectory.js";
import { UnlockCredentials } from "./UnlockCredentials.js";
import { routeForHost } from "../shared/route.js";
import { HostEditorDialog, type HostCreateDraft } from "./HostEditorDialog.js";
import { HostImportDialog } from "./HostImportDialog.js";
import { HostKeyDialog, hostEndpoint } from "./HostKeyDialog.js";
import { HostOverview, type SshAuditEntry } from "./HostOverview.js";
import { HostRecordActionDialog } from "./HostRecordActionDialog.js";
import { ConnectionDot, HostSidebar, connectionTone, type HostAction, type SessionLink } from "./HostSidebar.js";
import { KeyLibraryPanel } from "./KeyLibraryPanel.js";
import { KnownHostsPanel } from "./KnownHostsPanel.js";
import { MonitorDashboard } from "./MonitorDashboard.js";
import {
  QuickConnectionDialog,
  QuickConnectionView,
  type QuickSession,
  type QuickStatus,
} from "./QuickConnectionDialog.js";
import { ReconnectSchedule } from "./ReconnectSchedule.js";
import { RoutePanel } from "./RoutePanel.js";
import { ShortcutPanel } from "./ShortcutPanel.js";
import { SshSettingsPage } from "./SshSettingsPage.js";
import { TerminalRecordingsPanel } from "./TerminalRecordings.js";
import { TransferCenter } from "./TransferCenter.js";
import { WorkspaceLibrary } from "./WorkspaceLibrary.js";
import { useDevicePreferences } from "./device-preferences.js";
import type { Host } from "./host-record.js";
import { t } from "./i18n.js";

const CONNECTIONS = "ssh.connections.status";
const settingsLabels = {
  grants: "授权",
  known: "已知主机",
  routes: "跳板路由",
  keys: "密钥",
  logs: "会话日志",
  shortcuts: "快捷命令",
  tools: "监控与工作区模板",
  directory: "分组管理",
  device: "设备与连接",
};
type Setting = keyof typeof settingsLabels;
type Tool = "monitoring" | "workspaces" | "forwarding";
type WorkspaceTab = {
  id: string;
  hostId: string;
  file?: FileSession;
  quick?: QuickSession;
  position?: ResumeSession & { current: SessionView; views: ReadonlyMap<string, ResumeSession["view"]> };
  resume?: ResumeSession;
};

type DisconnectScope = { connection: string | null; ids: readonly string[] };

function lastView(position: WorkspaceTab["position"], shellId: string | undefined, narrow: boolean) {
  return (shellId ? position?.views.get(shellId) : position?.view) ?? (narrow ? "terminal" : "split");
}

function workspaceShellIds(runs: WorkspaceRun[]) {
  return new Set(runs.flatMap(({ panes }) => panes.flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))));
}

function ownedStatus(entry: ConnectionStatus) {
  return entry.source !== "external" && !entry.purpose && !("workspace" in entry && entry.workspace);
}

function connectionTarget(status: ConnectionStatus | undefined, host: Host) {
  return status?.route?.find(
    (hop) => hop.id === host.id && hop.host === host.host && hop.port === host.port && hop.user === host.user,
  );
}
type ExecResult = { command: string; value: WorkbenchExecResult };

function execStatus(result: WorkbenchExecResult): string {
  const request =
    result.stopRequested === "cancel" ? "已请求取消，" : result.stopRequested === "timeout" ? "已超时，" : "";
  if (result.state === "unknown") return request + "远端退出状态未知";
  if (result.exitCode !== null) return request + `${t.exitCode} ${result.exitCode}`;
  return request + (result.exitSignal ? `退出信号 ${result.exitSignal}` : "远端已报告退出信号");
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function SessionsAudit({ entries, hosts }: { entries: readonly SshAuditEntry[]; hosts: readonly Host[] }) {
  const { zone } = useWorkbenchTimeZone();
  const [dates, setDates] = useState<DateRange | null>(null);
  const calendar =
    dates && zone
      ? new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
      : null;
  const rows = entries
    .map((entry, i) => ({ ...entry, key: i }))
    .filter(({ at }) => {
      if (!dates) return true;
      if (!calendar || !Number.isFinite(Date.parse(at))) return false;
      const day = calendar.format(Date.parse(at));
      return day >= dates.from && day <= dates.to;
    });
  return (
    <section className="hu-stack" data-testid="ssh-audit">
      <h2>连接审计</h2>
      {zone ? (
        <CalendarDateRangeField label="会话日期" timeZone={zone} value={dates} onChange={setDates} showLabel />
      ) : (
        <p role="status">时间暂不可用，请核对资料库时区。</p>
      )}
      <DataTable
        label="连接审计"
        rows={rows}
        rowKey={({ key }) => String(key)}
        rowTestId="ssh-audit-row"
        columns={[
          {
            id: "at",
            header: "时间",
            width: 170,
            format: "mono",
            cell: ({ at }) => formatVaultInstant(at, zone, { seconds: true }),
          },
          { id: "action", header: "动作", width: 140, cell: ({ action }) => action },
          {
            id: "host",
            header: "主机",
            width: 180,
            cell: ({ hostId }) => hosts.find(({ id }) => id === hostId)?.name ?? "—",
          },
          {
            id: "result",
            header: "结果",
            width: 220,
            cell: ({ result, detail }) => [result, detail].filter(Boolean).join(" · "),
          },
        ]}
      />
    </section>
  );
}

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
  const [execHost, setExecHost] = useState<string>();
  const [cmd, setCmd] = useState("");
  const [result, setResult] = useState<ExecResult | null>(null);
  const [runningExec, setRunningExec] = useState<{ id: string; stopping: boolean } | null>(null);
  const [execError, setExecError] = useState("");
  const jobs = useCapability<{ jobId: string; state: string }[]>(
    "ssh.jobs.list",
    { hostId: execHost },
    { enabled: Boolean(execHost) },
  );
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

  async function run() {
    if (!execHost || !cmd.trim() || runningExec) return;
    const id = createRequestId();
    const command = cmd;
    setResult(null);
    setExecError("");
    setRunningExec({ id, stopping: false });
    try {
      const value = await engine.call<WorkbenchExecResult>(
        "ssh.exec.run",
        { hostId: execHost, command, execId: id, timeoutSec: 60 },
        { write: true },
      );
      setResult({ command, value });
    } catch (cause) {
      setExecError(message(cause));
    } finally {
      setRunningExec(null);
    }
  }

  async function cancelExec() {
    if (!runningExec || runningExec.stopping) return;
    const { id } = runningExec;
    setRunningExec({ id, stopping: true });
    try {
      const { requested } = await engine.call<{ requested: boolean }>(
        "ssh.exec.cancel",
        { execId: id },
        { write: true },
      );
      if (requested) return;
    } catch (cause) {
      setExecError(message(cause));
    }
    setRunningExec((current) => (current?.id === id ? { id, stopping: false } : current));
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
  let settingsContent: ReactNode;
  if (settingsPage === "known") settingsContent = <KnownHostsPanel desktop={desktop} review={knownReview} />;
  if (settingsPage === "routes")
    settingsContent = (
      <RoutePanel
        hosts={hosts}
        connections={connections.data ?? []}
        defaultTargets={routeTargets}
        onChanged={refresh}
      />
    );
  if (settingsPage === "keys") settingsContent = <KeyLibraryPanel />;
  if (settings === "logs")
    settingsContent = (
      <>
        <SessionsAudit entries={audit.data ?? []} hosts={hosts} />
        {desktop && <TerminalRecordingsPanel />}
      </>
    );
  if (settingsPage === "shortcuts") settingsContent = <ShortcutPanel />;
  if (settingsPage === "grants") settingsContent = <Authorizations hosts={hosts} />;
  if (settingsPage === "device") settingsContent = <SshSettingsPage />;
  if (settingsPage === "tools")
    settingsContent = (
      <>
        <nav className="ssh-workspace-controls" aria-label="监控与工作区模板">
          <Button aria-pressed={tool === "monitoring"} onClick={() => setTool("monitoring")}>
            监控
          </Button>
          <Button
            aria-pressed={tool === "workspaces"}
            onClick={() => {
              setWorkspaceSeed(undefined);
              setTool("workspaces");
            }}
          >
            工作区模板
          </Button>
          <Button aria-pressed={tool === "forwarding"} onClick={() => setTool("forwarding")}>
            隧道恢复
          </Button>
        </nav>
        {tool === "monitoring" && (
          <MonitorDashboard
            directory={directory.data}
            initialPanelId={monitorPanelId}
            onNavigate={onNavigate}
            onBack={() => {
              setTool(undefined);
              setMonitorPanelId(undefined);
            }}
            onReview={openReview}
          />
        )}
        {tool === "workspaces" && (
          <WorkspaceLibrary
            shown={active && settings === "tools"}
            connections={connections.data ?? []}
            onHosts={() => setTool(undefined)}
            onFiles={openFiles}
            seed={workspaceSeed}
          />
        )}
        {tool === "forwarding" && tunnels(undefined, active && settings === "tools")}
      </>
    );
  if (settingsPage === "directory")
    settingsContent = (
      <MasterDetailPane
        breakpoint={901}
        masterWidth="min(55%, 560px)"
        masterClassName="ssh-directory-master"
        open={Boolean(directoryHost && hosts.some(({ id }) => id === directoryHost))}
        onBack={() => setDirectoryHost(undefined)}
        resolveReturnFocus={() => {
          const container = directoryRef.current;
          const origin = directoryReturnFocus.current;
          if (container && origin) {
            const sameGroup = new Set(
              directory.data?.hosts.filter(({ groupId }) => groupId === origin.groupId).map(({ hostId }) => hostId),
            );
            const targets = new Map<string, HTMLButtonElement>();
            for (const button of container.querySelectorAll<HTMLButtonElement>("[data-host-detail]")) {
              const id = button.dataset.hostDetail;
              if (id && sameGroup.has(id)) targets.set(id, button);
            }
            for (const id of origin.neighbours) {
              const target = targets.get(id);
              if (target) return target;
            }
            const firstInGroup = targets.values().next().value;
            if (firstInGroup) return firstInGroup;
          }
          return container?.querySelector<HTMLInputElement>('[data-testid="ssh-directory-search"]');
        }}
        backLabel="主机目录"
        testId="ssh-directory-detail"
        master={
          <HostDirectory
            directory={directory.data}
            hosts={hosts}
            statuses={byHost}
            directoryRef={directoryRef}
            onOpen={(host, returnFocus) => {
              directoryReturnFocus.current = returnFocus;
              setDirectoryHost(host.id);
            }}
            onConnect={(host) => void connect(host)}
            onFiles={(host) => void openHostFiles(host)}
            onWorkspace={(ids, temporary) => {
              openSetting("tools");
              setWorkspaceSeed({ ids, temporary });
              setTool("workspaces");
            }}
            onRoute={
              desktop
                ? (ids) => {
                    openSetting("routes");
                    setRouteTargets(ids);
                  }
                : undefined
            }
            onHostAction={(kind, host) => setHostAction({ kind, host })}
            onChanged={refresh}
          />
        }
        detail={hostOverview(hosts.find(({ id }) => id === directoryHost) ?? null)}
      />
    );

  function connectionState(tab: WorkspaceTab) {
    const host = hosts.find(({ id }) => id === tab.hostId);
    const status = byHost.get(tab.hostId);
    const busy =
      pending.has(tab.hostId) ||
      status?.state === "connecting" ||
      status?.state === "waiting" ||
      status?.state === "auth-waiting" ||
      Boolean(status?.reconnect);
    const mismatched =
      host && status?.state === "connected" && !!status.route?.length && !connectionTarget(status, host);
    const isReady =
      status?.state === "connected" ||
      (ready.has(tab.hostId) && !busy && status?.state !== "key-changed" && status?.state !== "failed");
    return { host, status, busy, mismatched, isReady };
  }

  const currentSession = currentTab && connectionState(currentTab);
  const sessionVisible =
    !settings &&
    currentTab &&
    !currentTab.quick &&
    !currentTab.file &&
    currentSession?.host &&
    currentSession.isReady &&
    !currentSession.mismatched;
  const sidebarHidden = Boolean(sessionVisible && collapsed);
  const sidebarToggle = (
    <IconButton
      ref={drawerButton}
      icon={PanelLeft}
      label={narrow ? "主机目录" : sidebarHidden ? "展开主机目录" : "收起主机目录"}
      aria-expanded={narrow ? drawer === "open" : !sidebarHidden}
      aria-haspopup={narrow ? "dialog" : undefined}
      onClick={() => (narrow ? setDrawer("open") : setCollapsed(!collapsed))}
    />
  );

  function workspaceTab(tab: WorkspaceTab) {
    const { host, status, busy, mismatched, isReady } = connectionState(tab);
    const shown = !settings && tab.id === activeTab;
    const connection = status?.connectionId ?? status?.attemptId;
    return (
      <div
        key={tab.id}
        className="ssh-tab-pane"
        hidden={!shown}
        role="tabpanel"
        aria-labelledby={stripTabId(tabsId, tab.id)}
      >
        {tab.quick ? (
          <QuickConnectionView
            session={tab.quick}
            active={shown && active && !transfers && !palette && !hostAction && quickTarget === undefined}
            onEnd={() => void closeTabs([tab.id])}
            onRetry={() =>
              void closeTabs([tab.id]).then((closed) => {
                if (closed) setQuickTarget(tab.quick?.endpoint);
              })
            }
            onReview={openReview}
          />
        ) : tab.file ? (
          <FileWorkspace
            active={shown}
            selectedId={tab.file.fileSessionId}
            seed={tab.file}
            onClose={() => removeTab(tab.id)}
            focus={fileFocus}
          />
        ) : mismatched ? (
          <p role="alert" className="hu-callout danger">
            已连接的目标与当前配置不同。请关闭原会话后再连接新目标。
          </p>
        ) : host ? (
          <>
            {status?.reconnect && <ReconnectSchedule progress={status.reconnect} />}
            <div className="ssh-tab-pane" hidden={!isReady}>
              {(isReady || ready.has(host.id)) && (
                <ConnectionWorkspace
                  key={connection}
                  host={host}
                  status={status}
                  resume={tab.resume}
                  overview={hostOverview(host)}
                  sidebarToggle={shown && sessionVisible ? sidebarToggle : null}
                  onPosition={(current, shellId) => {
                    if (!connection) return;
                    setTabs((items) =>
                      items.map((item) => {
                        if (item.id !== tab.id) return item;
                        const previous = item.position?.connection === connection ? item.position : undefined;
                        const view = current === "overview" ? lastView(previous, shellId, narrow) : current;
                        const views = new Map(previous?.views);
                        if (shellId) views.set(shellId, view);
                        return { ...item, position: { connection, current, view, views, ...(shellId && { shellId }) } };
                      }),
                    );
                  }}
                  active={active && shown && isReady}
                  workspaceShells={workspaceShells}
                  tunnels={tunnels(host.id)}
                  onDisconnect={(ids) => disconnectTab(host.id, { connection: connection ?? null, ids })}
                  onReconnect={() => void connect(host)}
                  onFiles={(session) => openFiles(session, true)}
                  onTransfers={() => showTransfers(true)}
                  onTransferOrigin={openTransferOrigin}
                  onEdit={() => setHostAction({ kind: "edit", host })}
                  onExec={() => {
                    setExecHost(host.id);
                    setResult(null);
                    setCmd("");
                    setExecError("");
                  }}
                />
              )}
            </div>
            {!isReady && (
              <ConnectionProgress
                host={host}
                hosts={hosts}
                status={status}
                pending={busy}
                actions={
                  busy ? (
                    <>
                      {(trust || auth) && (
                        <Button onClick={() => setDismissed(null)}>{trust ? "核对主机指纹" : "继续交互认证"}</Button>
                      )}
                      <Button onClick={() => void disconnect(host.id).catch((cause) => setError(message(cause)))}>
                        {status?.reconnect ? "取消自动重连" : "取消连接"}
                      </Button>
                    </>
                  ) : (
                    <>
                      {status?.state === "key-changed" && (
                        <Button onClick={() => openReview(status.prompt)}>到已知主机复核</Button>
                      )}
                      <Button onClick={() => setHostAction({ kind: "edit", host })}>编辑路由</Button>
                      <Button variant="primary" onClick={() => void connect(host)}>
                        重新连接
                      </Button>
                    </>
                  )
                }
              />
            )}
          </>
        ) : (
          <p>主机已移除。</p>
        )}
      </div>
    );
  }

  function hostOverview(host: Host | null) {
    const saved =
      host && host.id === overviewHostId && (!host.jumpHostIds.length || host.routeDisabled)
        ? knownKeys.data?.filter((key) => !key.routeScope && key.host === host.host && key.port === host.port)
        : undefined;
    return (
      <HostOverview
        host={host}
        hosts={hosts}
        group={host ? group(host.id) : ""}
        state={host ? byHost.get(host.id)?.state : undefined}
        outbound={host?.id === overviewHostId ? outbound.data : undefined}
        savedFingerprints={saved?.map((key) => key.fingerprint)}
        fingerprint={
          host && byHost.get(host.id)?.state === "connected"
            ? connectionTarget(byHost.get(host.id), host)?.verifiedHost?.fingerprint
            : undefined
        }
        onCommands={() => openCommands(drawerButton.current ?? commandButton.current)}
        onTransfers={desktop ? () => showTransfers(true) : undefined}
        audit={audit.data ?? []}
        tunnels={host ? tunnels(host.id) : null}
        extra={
          host && connections.data?.some(({ source, hostId }) => source === "external" && hostId === host.id) ? (
            <section className="hu-card ssh-host-card ssh-host-wide">
              <h2>外部工具连接</h2>
              <p className="muted">
                外部工具正在使用此主机。断开连接会中断相关任务，如需阻止再次连接，请在设置中检查工具授权。
              </p>
              {connections.data
                .filter(
                  ({ source, hostId, state }) =>
                    source === "external" && hostId === host.id && (state === "connected" || state === "connecting"),
                )
                .map(({ attemptId, state }, index) => (
                  <div key={attemptId} className="ssh-workspace-controls">
                    <span>
                      连接 {index + 1} · {state === "connected" ? "已连接" : "连接中"}
                    </span>
                    <Button
                      aria-label={`断开连接 ${index + 1}`}
                      onClick={() => void disconnect(host.id, attemptId).catch((cause) => setError(message(cause)))}
                    >
                      断开
                    </Button>
                  </div>
                ))}
              {shells.data
                ?.filter(
                  ({ source, hostId, state }) => source === "external" && hostId === host.id && state === "running",
                )
                .map(({ id, name }) => (
                  <div key={id} className="ssh-workspace-controls">
                    <span>{name}</span>
                    <Button
                      aria-label={`结束外部终端 ${name}`}
                      data-testid="ssh-external-shell-end"
                      data-shell-id={id}
                      onClick={() =>
                        void engine.call("ssh.shells.close", { id }, { write: true }).then(
                          () => shells.refetch(),
                          (cause: unknown) => setError(message(cause)),
                        )
                      }
                    >
                      结束外部终端
                    </Button>
                  </div>
                ))}
            </section>
          ) : null
        }
        onConnect={(host) => void connect(host)}
        onSelect={chooseHost}
        onSessionFiles={(host) => resumeHost(host, undefined, "files")}
        onFiles={(host) => void openHostFiles(host)}
        onAction={setHostAction}
        onImport={desktop ? openImport : undefined}
      />
    );
  }

  const linked: SessionLink[] = [];
  for (const host of hosts) {
    const status = byHost.get(host.id);
    if (status?.state !== "connected" || (status.route?.length && !connectionTarget(status, host))) continue;
    const connection = status.connectionId ?? status.attemptId;
    const position = tabs.find((tab) => tab.id === host.id && tab.position?.connection === connection)?.position;
    const running = workspaceShells
      ? runningConnectionShells(
          (shells.data ?? []).filter((shell) => shell.hostId === host.id),
          workspaceShells,
        )
      : [];
    for (const shell of running.length ? running : [undefined]) {
      const view = lastView(position, shell?.id, narrow);
      linked.push({
        id: shell?.id ?? connection,
        name: host.name,
        detail: `${shell?.name ?? hostEndpoint(host)} · ${position && position.shellId === shell?.id && position.current !== view ? sessionLabels[position.current] + " · " : ""}返回 ${sessionLabels[view]}`,
        selected: !settings && activeTab === host.id && (!shell || position?.shellId === shell.id),
        activate: () => fromDirectory(() => resumeHost(host, shell?.id)),
      });
    }
  }
  for (const tab of tabs) {
    const file =
      tab.file &&
      fileSessions.data?.find(
        (item) => item.fileSessionId === tab.id && item.source !== "external" && item.state === "ready",
      );
    if (file)
      linked.push({
        id: tab.id,
        name: file.name,
        detail: "返回独立文件 · SFTP",
        selected: !settings && activeTab === tab.id,
        activate: () => fromDirectory(() => openTab(tab)),
      });
  }

  const sidebar = (
    <HostSidebar
      connected={linked}
      hidden={!narrow && sidebarHidden}
      tabs={
        tabs.length > 0 && (
          <TabStrip
            label="已打开的连接"
            idBase={tabsId}
            tabTestId="ssh-session-tab"
            tabs={tabs.map((tab) => {
              const status = byHost.get(tab.hostId);
              return {
                id: tab.id,
                label: tab.quick
                  ? `临时 · ${tab.quick.endpoint}`
                  : tab.file
                    ? `文件 · ${tab.file.name}`
                    : (hosts.find(({ id }) => id === tab.hostId)?.name ?? tab.hostId),
                icon: tab.file ? (
                  <Folder size={13} aria-hidden />
                ) : (
                  <ConnectionDot tone={pending.has(tab.id) ? "busy" : connectionTone(status?.state)} />
                ),
                running:
                  !tab.quick &&
                  !tab.file &&
                  Boolean(
                    shells.data?.some(
                      ({ hostId, source, state }) =>
                        hostId === tab.hostId && source !== "external" && state === "running",
                    ),
                  ),
              };
            })}
            activeId={settings ? null : activeTab}
            onActivate={(id) => {
              const tab = tabs.find((item) => item.id === id);
              if (tab) fromDirectory(() => openTab(tab));
            }}
            onClose={closeTabs}
            closeImpact={async (stripTab) => {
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
            }}
          />
        )
      }
      status={
        <footer className="ssh-module-status">
          <ConnectionDot tone={connections.isError ? "off" : connections.isPending ? "busy" : "on"} />
          <span>{connections.isError ? "引擎不可用" : connections.isPending ? "正在读取引擎" : "引擎就绪"}</span>
          <span>{connectedCount} 个连接</span>
          <Button variant="ghost" controlSize="compact" onClick={() => fromDirectory(() => showTransfers(true))}>
            传输中心
          </Button>
          <span className="ssh-status-hosts">{hosts.length} 台主机</span>
        </footer>
      }
      temporary={tabs.flatMap((tab) =>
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
      )}
      hosts={hosts}
      directory={directory.data}
      statuses={byHost}
      pending={pending}
      recent={recent}
      selected={settings ? undefined : currentHost?.id}
      settings={Boolean(settings)}
      onSelect={(host) => fromDirectory(() => chooseHost(host))}
      onConnect={(host) => fromDirectory(() => void connect(host))}
      onAction={(action) => fromDirectory(() => setHostAction(action))}
      onQuick={() => fromDirectory(() => setQuickTarget(""))}
      onSettings={() => fromDirectory(() => openSetting(lastSetting ?? "grants"))}
      commandRef={commandButton}
      onCommands={() => fromDirectory(() => openCommands(drawerButton.current ?? commandButton.current))}
    />
  );

  const reviewAllowed =
    active &&
    !drawer &&
    !transfers &&
    !palette &&
    !execHost &&
    !settings &&
    !hostAction &&
    !importOpen &&
    quickTarget === undefined &&
    Boolean(openingFiles || (currentTab && !currentTab.quick && !currentTab.file));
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
            {settingsPage && (
              <section
                hidden={!settings}
                className="ssh-settings-view"
                data-section={settingsPage}
                aria-label="SSH 设置"
              >
                <header>
                  <h1>设置</h1>
                  <Button icon={List} onClick={returnFromSettings}>
                    {currentTab && (currentTab.file || currentTab.quick || currentStatus?.state === "connected")
                      ? "返回会话"
                      : "返回主机"}
                  </Button>
                </header>
                <nav aria-label="SSH 设置分类">
                  {settingsPages.map((page) => (
                    <Button
                      key={page}
                      variant="ghost"
                      aria-current={settings === page}
                      onClick={() => {
                        setRouteTargets(undefined);
                        openSetting(page);
                      }}
                    >
                      {settingsLabels[page]}
                    </Button>
                  ))}
                </nav>
                <div className="ssh-settings-content">{settingsContent}</div>
              </section>
            )}
            {!settings && !currentTab && hostOverview(currentHost)}
            {tabs.map(workspaceTab)}
          </div>
        </main>
      </div>
      {narrow && (
        <SlideDrawer
          open={active && drawer === "open"}
          variant="navigation"
          onClose={closeDirectory}
          onClosed={() => {
            setDrawer(null);
            const action = afterDirectoryClose.current;
            afterDirectoryClose.current = null;
            if (active && narrow) action?.();
          }}
          title="主机目录"
          returnFocusRef={drawerButton}
          testId="ssh-sidebar-drawer"
          closeLabel="关闭主机目录"
          keepMounted
        >
          {sidebar}
        </SlideDrawer>
      )}
      <DialogPresence>
        {(presentation) =>
          palette && (
            <Dialog {...presentation} title="SSH 命令" onClose={() => showPalette(false)} dismissOnBackdrop>
              <SearchBox value={commandQuery} onChange={setCommandQuery} placeholder="搜索命令或主机" />
              <ul className="ssh-command-results">
                {commandResults.map(({ label, run }, index) => (
                  <li key={index}>
                    <ContentButton
                      variant="navigation"
                      onClick={() => {
                        showPalette(false);
                        run();
                      }}
                    >
                      {label}
                    </ContentButton>
                  </li>
                ))}
              </ul>
              {!commandResults.length && <p>没有匹配项</p>}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          transfers && (
            <Dialog
              {...presentation}
              wide
              title="传输中心"
              onClose={() => showTransfers(false)}
              actions={
                <Button variant="primary" onClick={() => showTransfers(false)}>
                  完成
                </Button>
              }
            >
              {desktop ? (
                <TransferCenter onOrigin={openTransferOrigin} />
              ) : (
                <p>请在文件视图上传或下载。传输队列仅在桌面应用可用。</p>
              )}
            </Dialog>
          )
        }
      </DialogPresence>
      {desktop && (
        <HostImportDialog
          key={engine.vaultId}
          open={importOpen}
          returnFocusRef={importInvoker}
          resolveReturnFocus={() => drawerButton.current ?? commandButton.current}
          onClose={() => setImportOpen(false)}
          onResult={async ({ imported, groups }) => {
            const pending = groups.state === "pending";
            setImportResult({
              text: pending ? `已保存 ${imported.length} 台主机，分组待补齐。` : `已导入 ${imported.length} 台主机。`,
              pending,
            });
            await refresh();
          }}
        />
      )}
      {reviewAllowed && trust && (
        <DialogPresence key={trust.promptId}>
          {(presentation) =>
            dismissed !== trust.promptId && (
              <HostKeyDialog
                presentation={presentation}
                key={trust.promptId}
                prompt={trust}
                resolveReturnFocus={() =>
                  root.current?.querySelector<HTMLElement>(
                    '[data-testid="ssh-session-tab"][aria-selected="true"], .ssh-sidebar-toggle button',
                  ) ?? null
                }
                targetUser={currentHost ? connectionTarget(challenge, currentHost)?.user : undefined}
                changed={challenge?.state === "key-changed"}
                onClose={() => setDismissed(trust.promptId)}
                onReview={() => openReview(trust)}
                onRefresh={refetchConnections}
                {...(challenge?.state === "waiting" && {
                  onCancel: () => {
                    if (openingFiles) openingFiles.controller.abort();
                    else if (challenge?.purpose === "shell") {
                      void engine
                        .call(
                          "ssh.hostKey.decide",
                          { attemptId: trust.attemptId, promptId: trust.promptId, hop: trust.hop, accept: false },
                          { write: true },
                        )
                        .then(
                          () => refetchConnections(),
                          (cause: unknown) => setError(message(cause)),
                        );
                    } else void disconnect(trust.target.id).catch((cause) => setError(message(cause)));
                    setDismissed(trust.promptId);
                  },
                })}
              />
            )
          }
        </DialogPresence>
      )}
      {unlockHostId && (
        <UnlockCredentials
          onClose={() => setUnlockHostId(undefined)}
          onUnlocked={() => {
            setUnlockHostId(undefined);
            void hostQuery.refetch();
            void connect({ id: unlockHostId }, true);
          }}
        />
      )}
      {reviewAllowed && auth && (
        <DialogPresence key={auth.promptId}>
          {(presentation) =>
            dismissed !== auth.promptId && (
              <AuthenticationDialog
                presentation={presentation}
                key={auth.promptId}
                prompt={auth}
                round={rounds.get(`${auth.attemptId}:${auth.hop}`)?.round}
                onClose={() => setDismissed(auth.promptId)}
                onAnswered={refetchConnections}
              />
            )
          }
        </DialogPresence>
      )}
      <DialogPresence>
        {(presentation) =>
          (hostAction?.kind === "create" || hostAction?.kind === "edit") && (
            <HostEditorDialog
              presentation={presentation}
              key={latestHost?.id ?? "new"}
              editing={latestHost}
              hosts={hosts}
              directory={directory.data}
              routeMode={hostAction.kind === "edit" && hostAction.route ? "parent" : "address"}
              {...(hostAction.kind === "create" && { createDraft: hostDraft, onKeepDraft: setHostDraft })}
              onClose={() => setHostAction(null)}
              onSaved={async (id, connectAfterSave, warning) => {
                if (hostAction.kind === "create") setHostDraft(undefined);
                await hostApplied(id);
                if (connectAfterSave) await connect({ id });
                if (warning) setError(warning);
              }}
              onTemporary={connectTemporary}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          latestHost &&
          (hostAction?.kind === "copy" || hostAction?.kind === "remove") && (
            <HostRecordActionDialog
              presentation={presentation}
              action={hostAction.kind}
              host={latestHost}
              hosts={hosts}
              onClose={() => setHostAction(null)}
              onApplied={hostApplied}
              onEdit={(host) => setHostAction({ kind: "edit", host })}
              onRefresh={refresh}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          quickTarget !== undefined && (
            <QuickConnectionDialog
              presentation={presentation}
              initial={quickTarget}
              onClose={() => setQuickTarget(undefined)}
              onStarted={(session) => {
                setQuickTarget(undefined);
                openTab({ id: session.id, hostId: session.hostId, quick: session });
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          execHost && (
            <Dialog
              {...presentation}
              wide
              title="执行远程命令"
              onClose={() => {
                if (!runningExec) setExecHost(undefined);
              }}
              error={execError}
            >
              <form
                className="hu-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run();
                }}
              >
                <Field label={t.exec}>
                  <input
                    aria-label={t.exec}
                    placeholder="uname -a"
                    value={cmd}
                    onChange={(event) => setCmd(event.currentTarget.value)}
                  />
                </Field>
                <div className="ssh-workspace-controls">
                  {runningExec && (
                    <Button disabled={runningExec.stopping} onClick={() => void cancelExec()}>
                      {runningExec.stopping ? "正在等待退出" : "取消远程命令"}
                    </Button>
                  )}
                  <Button variant="primary" type="submit" icon={Play} disabled={!cmd.trim() || Boolean(runningExec)}>
                    {t.run}
                  </Button>
                </div>
              </form>
              {jobs.data?.map(({ jobId, state }) => (
                <div key={jobId} className="ssh-workspace-controls">
                  <code>{jobId}</code>
                  <span>{state}</span>
                  {["connecting", "ready", "dispatching", "running"].includes(state) && (
                    <Button
                      onClick={() =>
                        void engine.call("ssh.jobs.cancel", { jobId }, { write: true }).then(
                          () => jobs.refetch(),
                          (cause: unknown) => setExecError(message(cause)),
                        )
                      }
                    >
                      取消外部作业
                    </Button>
                  )}
                </div>
              ))}
              {result && (
                <div className="ssh-exec-result" role="status">
                  <code>$ {result.command}</code>{" "}
                  <Badge tone={result.value.exitCode === 0 ? "success" : "neutral"}>{execStatus(result.value)}</Badge>
                  {result.value.stdout.truncated && (
                    <p>标准输出已截断，跳过 {result.value.stdout.skippedBytes} 字节。</p>
                  )}
                  {result.value.stderr.truncated && (
                    <p>标准错误已截断，跳过 {result.value.stderr.skippedBytes} 字节。</p>
                  )}
                  <h4>标准输出</h4>
                  <pre data-testid="exec-output">{result.value.stdout.text}</pre>
                  {result.value.stderr.text && (
                    <>
                      <h4>标准错误</h4>
                      <pre data-testid="exec-stderr">{result.value.stderr.text}</pre>
                    </>
                  )}
                </div>
              )}
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}
