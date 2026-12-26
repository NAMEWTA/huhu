import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  AdjustableSeparator,
  AnchoredPopover,
  CopyFeedbackButton,
  Disclosure,
  Badge,
  Button,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  IconButton,
  Segmented,
  SlideDrawer,
} from "@huhu/ui";
import {
  ArrowLeftRight,
  Info,
  Maximize,
  Minimize,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Terminal,
  Unplug,
  X,
} from "lucide-react";
import {
  useWorkbenchTimeZone,
  terminalToken,
  host as desktopHost,
  queryKey,
  useCapability,
  useEngine,
  useQueryClient,
} from "@huhu/workbench";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { FileSession } from "../shared/files.js";
import type { ForwardRun } from "../shared/forwarding.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { ConnectionHop, ConnectionStatus } from "../shared/trust.js";
import { MAX_WORKSPACE_PANES } from "../shared/workspace.js";
import { AttachedFiles } from "./FileWorkspace.js";
import { connectionPanelLayout, defaultConnectionPanelWidth } from "./device-preferences.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import { SshTrafficSurface } from "./use-forwarding-traffic.js";
import { MonitorSidebar } from "./MonitorSidebar.js";
import { TransferCenter } from "./TransferCenter.js";
import { ActionMenu, ConnectionDot } from "./HostSidebar.js";
import { resolveRoute } from "./HostOverview.js";
import { MovableSshTerminal } from "./SshTerminalWindow.js";
import { RecordTerminal } from "./TerminalRecordings.js";
import type { Host } from "./host-record.js";
import { t } from "./i18n.js";

export type WorkView = "terminal" | "files" | "split";
export type SessionView = WorkView | "overview";
export const sessionLabels = { terminal: "Shell", split: "并排", files: "SFTP", overview: "主机概况" } as const;
const sessionViews = (["terminal", "split", "files"] as const).map((value) => ({ value, label: sessionLabels[value] }));
export type ResumeSession = { connection: string; view: WorkView; shellId?: string };

export interface Shell {
  id: string;
  name: string;
  state: "running" | "ended";
  source?: "external";
}

export function runningConnectionShells(shells: readonly Shell[], workspaceShells?: ReadonlySet<string>) {
  return shells.filter(
    ({ id, source, state }) => source !== "external" && state === "running" && !workspaceShells?.has(id),
  );
}

const routeStages: Record<ConnectionHop["stage"], string> = {
  dialing: "拨号",
  trust: "核对指纹",
  authenticating: "认证中",
  answering: "等待回答",
  forwarding: "打开跳板连接",
  proxy: "建立首段出站代理",
  connected: "已就绪",
  failed: "失败",
};

/** 连接抽屉的页签顺序取自确认原型 app/mod-ssh.js 的 drawerTabs：文件 | 隧道 | 监控 | 传输。 */
type PanelTab = "files" | "tunnels" | "monitor" | "transfers";
const panelTabs: { value: PanelTab; label: string }[] = [
  { value: "files", label: "文件" },
  { value: "tunnels", label: "隧道" },
  { value: "monitor", label: "监控" },
  { value: "transfers", label: "传输" },
];

/** 主动取消与认证失败、端口不通都以 failed 状态到达：取消只在消息里体现，拒绝主机指纹仍按安全警告呈现。 */
export const connectionCancelled = (status: ConnectionStatus | undefined) =>
  status?.state === "failed" && status.message.includes("已取消") && !status.message.includes("拒绝");

export function ConnectionProgress({
  host,
  hosts,
  status,
  pending,
  actions,
}: {
  host: Host;
  hosts: readonly Host[];
  status: ConnectionStatus | undefined;
  pending: boolean;
  actions: ReactNode;
}) {
  const { zone } = useWorkbenchTimeZone();
  const { chain, error: routeError } = resolveRoute(hosts, host.id);
  const established = new Map(status?.route?.map((hop) => [hop.id, hop]));
  const display = chain.length ? chain : [host];
  const log = (status?.route ?? [])
    .flatMap((hop, index) => hop.timeline.map(({ at, stage }) => ({ at, stage, index })))
    .sort((a, b) => a.at.localeCompare(b.at));
  const cancelled = connectionCancelled(status);
  const failed = !cancelled && (status?.state === "failed" || status?.state === "key-changed" || Boolean(routeError));
  const failure = status?.state === "failed" ? status.message : routeError;
  return (
    <div className="ssh-progress">
      <section className="hu-card ssh-progress-card" data-testid="ssh-connection-progress">
        <header className="ssh-card-heading">
          <div>
            <h2>
              {pending
                ? "正在连接"
                : cancelled
                  ? "已取消"
                  : failure || status?.state === "key-changed"
                    ? "连接失败"
                    : "已断开"}{" "}
              · {host.name}
            </h2>
            <p className="muted">服务端 → {display.map(({ name }) => name).join(" → ")}</p>
          </div>
          <div className="ssh-workspace-controls">{actions}</div>
        </header>
        <ol className="ssh-progress-hops" aria-label="逐跳进度">
          {display.map((item, index) => {
            const hop = established.get(item.id);
            return (
              <li key={item.id}>
                <ConnectionDot
                  tone={
                    hop?.stage === "connected"
                      ? "on"
                      : hop?.stage === "failed"
                        ? cancelled
                          ? "idle"
                          : "off"
                        : hop
                          ? "busy"
                          : "idle"
                  }
                />
                <div>
                  <strong>{item.name}</strong>{" "}
                  <code>
                    {item.user}@{hostEndpoint(item)}
                  </code>
                  <div>{hop ? (cancelled && hop.stage === "failed" ? "已取消" : routeStages[hop.stage]) : "等待"}</div>
                </div>
                <Badge>{item.id === host.id ? "目标" : `第 ${index + 1} 跳`}</Badge>
              </li>
            );
          })}
        </ol>
        {failure && (
          <p role={cancelled ? "status" : "alert"} className={cancelled ? "hu-callout" : "hu-callout danger"}>
            {status?.state === "failed" && status.server && `第 ${(status.hop ?? 0) + 1} 跳 · ${status.server.name} · `}
            {failure}
          </p>
        )}
        {status?.state === "key-changed" && (
          <div className="hu-callout danger" role="alert">
            <p>
              第 {status.prompt.hop + 1} 跳 · {status.prompt.server.name} 的主机指纹发生变化
            </p>
            {status.prompt.recorded.map((fingerprint) => (
              <p key={fingerprint}>
                原指纹 <code>{fingerprint}</code>
              </p>
            ))}
            <p>
              新指纹 <code>{status.prompt.fingerprint}</code>
            </p>
          </div>
        )}
        <Disclosure key={failed ? "failed" : "progress"} label="连接日志" count={log.length} defaultOpen={failed}>
          <ol className="ssh-connection-log">
            {log.map(({ at, stage, index }, row) => (
              <li key={row}>
                <time dateTime={at}>{formatVaultInstant(at, zone, { seconds: true })}</time> 第 {index + 1} 跳 ·{" "}
                {cancelled && stage === "failed" ? "已取消" : routeStages[stage]}
              </li>
            ))}
          </ol>
        </Disclosure>
      </section>
    </div>
  );
}

/**
 * Esc 逐层退出：浮层与正在编辑的输入框先响应，工作区只在它们之外还原最大化。
 * 终端自己的隐藏输入框不拦截还原最大化。
 */
function innerLayerOpen(doc: Document) {
  if (doc.querySelector("dialog[open], .hu-anchored-popover[data-open]")) return true;
  const focused = doc.activeElement;
  return (
    (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
    !focused.classList.contains("xterm-helper-textarea")
  );
}

export function ConnectionWorkspace({
  host,
  status,
  active,
  tunnels,
  onDisconnect,
  onReconnect,
  workspaceShells,
  onFiles,
  onTransfers,
  onTransferOrigin,
  onExec,
  overview,
  sidebarToggle,
  resume,
  onPosition,
  onEdit,
}: {
  host: Host;
  status: ConnectionStatus | undefined;
  active: boolean;
  tunnels: ReactNode;
  onDisconnect(ids: readonly string[]): void | Promise<void>;
  onReconnect(): void;
  workspaceShells: ReadonlySet<string> | undefined;
  onFiles(session: FileSession): void | Promise<void>;
  onTransfers(): void;
  onTransferOrigin(location: TransferLocation): void;
  onExec(): void;
  overview: ReactNode;
  sidebarToggle?: ReactNode;
  resume?: ResumeSession | undefined;
  onPosition?(view: SessionView, selected: string | undefined): void;
  onEdit(): void;
}) {
  const engine = useEngine();
  const desktop = Boolean(desktopHost());
  const qc = useQueryClient();
  const endpoint = engine.endpoint;
  const shells = useCapability<Shell[]>("ssh.shells.list", { hostId: host.id });
  const forwards = useCapability<ForwardRun[]>("ssh.forwarding.runs.list", {});
  const [order, setOrder] = useState<string[]>([]);
  const [focused, focus] = useState<string>();
  const [maximized, maximize] = useState<string>();
  const [direction, setDirection] = useState<"right" | "down">("right");
  const [view, setView] = useState<SessionView>();
  const [drawer, showDrawer] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("files");
  const [preferredWidth, setWidth] = useState(defaultConnectionPanelWidth);
  const [available, setAvailable] = useState(Number.POSITIVE_INFINITY);
  const [infoAnchor, setInfoAnchor] = useState<HTMLButtonElement | null>(null);
  const [infoOpen, showInfo] = useState(false);
  const infoId = useId();
  const [files, setFiles] = useState<FileSession>();
  const [sftpReady, setSftpReady] = useState(false);
  // 先等初始终端就绪再绑定文件会话：附属文件面板按活动终端绑定，少一次无终端会话的先开后关。
  const [shellReady, setShellReady] = useState(false);
  const [error, setError] = useState("");
  const [ending, setEnding] = useState<{ shellId?: string; connection?: string; ids: string[] }>();
  const [endingBusy, setEndingBusy] = useState(false);
  const endRequest = useRef(false);
  const keepTerminal = useRef<HTMLButtonElement>(null);
  const endTrigger = useRef<HTMLButtonElement>(null);
  const opening = useRef<AbortController | null>(null);
  const [openingShell, setOpeningShell] = useState<AbortController>();
  const initialConnection = useRef<string>(undefined);
  const workspace = useRef<HTMLDivElement>(null);
  const panelButton = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { narrow, min, max: widthLimit, width } = connectionPanelLayout(available, preferredWidth);
  const connected = status?.state === "connected";
  const preferred = (connected ? view : undefined) ?? "split";
  const mode = narrow && preferred === "split" && !drawer ? "terminal" : preferred;
  const inDrawer = narrow && mode !== "files";
  const panelOpen = mode === "files" || mode === "split";
  const terminalVisible = mode === "terminal" || mode === "split";
  const address = host.user + "@" + hostEndpoint(host);
  const running = connected
    ? runningConnectionShells(shells.data ?? [], workspaceShells).filter(
        ({ id }) => workspaceShells || order.includes(id),
      )
    : [];
  const panes = [...running].sort(
    (a, b) =>
      (order.indexOf(a.id) + 1 || Number.MAX_SAFE_INTEGER) - (order.indexOf(b.id) + 1 || Number.MAX_SAFE_INTEGER),
  );
  const selected = panes.find(({ id }) => id === focused)?.id ?? panes.at(-1)?.id;
  const max = panes.some(({ id }) => id === maximized) ? maximized : undefined;
  const route = ["服务端", ...(status?.route?.map(({ name }) => name) ?? [host.name])];
  const tunnelCount =
    forwards.data?.filter((run) => run.connection?.id === status?.connectionId && run.state === "running").length ?? 0;

  const generation = status?.connectionId ?? status?.attemptId;
  const currentPosition = useRef(onPosition);
  useLayoutEffect(() => {
    currentPosition.current = onPosition;
  });
  useLayoutEffect(() => {
    if (connected) currentPosition.current?.(mode, selected);
  }, [connected, generation, mode, selected]);

  function changeView(next: SessionView) {
    showDrawer(narrow && next === "split");
    if (next === "files" || next === "split") setPanelTab("files");
    setView(next);
  }

  useLayoutEffect(() => {
    if (!resume || resume.connection !== generation) return;
    if (resume.shellId) {
      focus(resume.shellId);
      maximize(undefined);
    }
    showDrawer(false);
    setPanelTab("files");
    setView(resume.view);
  }, [resume, generation]);

  // 保持附属文件会话及其目录、编辑草稿的 React 所有者不变。抽屉只接收面板的 DOM 容器。
  const dock = useRef<HTMLDivElement>(null);
  const drawerSlot = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const home = dock.current;
    const slot = drawerSlot.current;
    const node = surface.current;
    if (!inDrawer || !home || !slot || !node) return;
    slot.appendChild(node);
    return () => {
      home.appendChild(node);
    };
  }, [inDrawer]);

  useLayoutEffect(() => {
    const root = workspace.current;
    if (!root || !active) return;
    const measure = () => {
      const size = root.clientWidth;
      if (!size) return;
      setAvailable(size);
      if (!connectionPanelLayout(size).narrow) showDrawer(false);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [active]);

  async function openShell(nextDirection = direction) {
    if (!connected || opening.current || panes.length >= MAX_WORKSPACE_PANES) return;
    const controller = new AbortController();
    opening.current = controller;
    setOpeningShell(controller);
    setError("");
    try {
      const shell = await engine.call<Shell>(
        "ssh.shells.open",
        { hostId: host.id },
        { write: true, signal: controller.signal },
      );
      if (controller.signal.aborted) {
        await engine.call("ssh.shells.close", { id: shell.id }, { write: true });
        return;
      }
      setOrder([...panes.map(({ id }) => id), shell.id]);
      focus(shell.id);
      maximize(undefined);
      setDirection(nextDirection);
      if (panes.length && !terminalVisible) changeView("terminal");
      qc.setQueryData<Shell[]>(queryKey(engine.vaultId, "ssh.shells.list", { hostId: host.id }), (current) => [
        ...(current ?? []).filter(({ id }) => id !== shell.id),
        shell,
      ]);
      await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      opening.current = null;
      setOpeningShell(undefined);
    }
  }

  useEffect(() => {
    if (!active || !connected || !shells.data || !workspaceShells) return;
    if (initialConnection.current === generation) return;
    initialConnection.current = generation;
    setShellReady(false);
    setFiles(undefined);
    setSftpReady(false);
    if (running.length === 0) void openShell().finally(() => setShellReady(true));
    else setShellReady(true);
  });

  useEffect(() => () => opening.current?.abort(), []);

  async function endSession(shellId?: string, approved = false) {
    if (endRequest.current) return;
    if (approved && ending?.connection !== (status?.connectionId ?? status?.attemptId)) {
      setEnding(undefined);
      setError("连接已变化，请重新核对当前终端。");
      return;
    }
    endRequest.current = true;
    setEndingBusy(true);
    setError("");
    try {
      if (!approved || shellId) {
        const current = await engine.call<Shell[]>("ssh.shells.list", { hostId: host.id });
        const affected = runningConnectionShells(current, workspaceShells).filter(
          ({ id }) => !shellId || shellId === id,
        );
        if (shellId && !affected.length) {
          setEnding(undefined);
          await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
          return;
        }
        if (!approved && (affected.length || (!shellId && files?.state === "ready"))) {
          const connection = status?.connectionId ?? status?.attemptId;
          setEnding({
            ...(shellId && { shellId }),
            ...(connection && { connection }),
            ids: affected.map(({ id }) => id),
          });
          return;
        }
      }
      if (shellId) {
        await engine.call("ssh.shells.close", { id: shellId }, { write: true });
        await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
      } else await onDisconnect(ending?.ids ?? []);
      setEnding(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      endRequest.current = false;
      setEndingBusy(false);
    }
  }

  function swap(id: string) {
    const ids = panes.map((pane) => pane.id);
    const from = ids.indexOf(id);
    const to = (from + 1) % ids.length;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    setOrder(ids);
  }

  const panelContent = (
    <aside
      id={panelId}
      className="ssh-session-panel"
      data-in-drawer={inDrawer || undefined}
      aria-label="SSH 面板"
      hidden={!inDrawer && !panelOpen}
    >
      {mode === "split" && !inDrawer && (
        <div className="ssh-panel-resizer">
          <AdjustableSeparator
            label="调整面板宽度"
            controls={panelId}
            value={width}
            min={min}
            max={widthLimit}
            step={16}
            edge="end"
            onChange={setWidth}
            onReset={() => setWidth(min)}
          />
        </div>
      )}
      <div className="ssh-panel-heading">
        <Segmented<PanelTab>
          label={inDrawer ? "面板页签" : "右侧面板"}
          value={panelTab}
          onChange={setPanelTab}
          options={panelTabs}
        />
        {!inDrawer && (
          <IconButton
            icon={X}
            label="收起面板"
            onClick={() => {
              changeView("terminal");
              workspace.current?.querySelector<HTMLButtonElement>('.ssh-session-bar [role="tab"]')?.focus();
            }}
          />
        )}
      </div>
      <CrossfadeSwitch
        activeKey={panelTab}
        className="ssh-panel-transition"
        panes={[
          {
            key: "files",
            node: (
              <div
                className="ssh-panel-scroll"
                data-panel="files"
                data-file-session-id={connected ? files?.fileSessionId : undefined}
              >
                {connected && shellReady ? (
                  <AttachedFiles
                    key={status.connectionId ?? status.attemptId}
                    hostId={host.id}
                    shellId={selected ?? null}
                    onOpen={onFiles}
                    onSession={setFiles}
                    onSftpReady={setSftpReady}
                    previewActive={active && panelOpen && panelTab === "files"}
                    followDirectory
                    compact
                  />
                ) : (
                  <EmptyState title={connected ? "正在绑定文件会话…" : "连接已断开，文件操作已停用"} />
                )}
              </div>
            ),
          },
          {
            key: "tunnels",
            node: (
              <SshTrafficSurface.Provider value={active && panelOpen && panelTab === "tunnels"}>
                <div className="ssh-panel-scroll">{tunnels}</div>
              </SshTrafficSurface.Provider>
            ),
          },
          ...(panelOpen && panelTab === "monitor"
            ? [
                {
                  key: "monitor",
                  node: (
                    <div className="ssh-panel-scroll" data-panel="monitor">
                      {connected && selected ? (
                        <MonitorSidebar
                          key={selected}
                          hostId={host.id}
                          shellId={selected}
                          name={panes.find(({ id }) => id === selected)?.name ?? host.name}
                          shown={active}
                        />
                      ) : (
                        <EmptyState title={connected ? "没有可监控的终端" : "连接已断开，监控已停用"} />
                      )}
                    </div>
                  ),
                },
              ]
            : []),
          ...(panelOpen && panelTab === "transfers"
            ? [
                {
                  key: "transfers",
                  node: (
                    <div className="ssh-panel-scroll" data-panel="transfers">
                      {desktop ? (
                        <TransferCenter onOrigin={onTransferOrigin} />
                      ) : (
                        <EmptyState
                          title="浏览器文件传输"
                          hint="在「文件」页签上传和下载。桌面应用提供传输队列、断点续传和批量传输。"
                        />
                      )}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      <footer className="ssh-panel-footer" hidden={panelTab !== "files"}>
        <span>{connected && sftpReady ? "SFTP 子系统可用" : "SFTP 尚未就绪"}</span>
        {desktop && (
          <Button variant="ghost" controlSize="compact" onClick={onTransfers}>
            传输中心
          </Button>
        )}
      </footer>
    </aside>
  );

  return (
    <div
      className="ssh-connection-workspace"
      ref={workspace}
      style={{ "--ssh-panel-width": `${width}px` } as CSSProperties}
      data-panel={mode === "split" && !inDrawer}
      data-view={mode}
      data-connection={connected ? generation : undefined}
      onKeyDownCapture={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (
          innerLayerOpen(event.currentTarget.ownerDocument) ||
          (event.target instanceof Element && event.target.closest('[role="separator"][data-resizing]'))
        )
          return;
        if (max) {
          maximize(undefined);
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <header className="ssh-session-bar" data-control-toolbar>
        {sidebarToggle}
        <ConnectionDot tone={connected ? "on" : "off"} label={connected ? "已连接" : "已断开"} />
        <div className="ssh-session-identity" title={host.name + " · " + address}>
          <strong>{host.name}</strong>
          <code>
            {host.user} · {host.port}
          </code>
          <span>{connected ? "已连接" : "已断开"}</span>
        </div>
        {connected && (
          <div className="ssh-view-switch">
            <Segmented<SessionView>
              label="会话视图"
              value={mode}
              onChange={(next) => {
                if (narrow && next === "split") {
                  const tabs = workspace.current?.querySelectorAll<HTMLButtonElement>('.ssh-view-switch [role="tab"]');
                  panelButton.current = tabs?.[sessionViews.findIndex(({ value }) => value === next)] ?? null;
                }
                changeView(next);
              }}
              options={sessionViews}
            />
          </div>
        )}
        <IconButton
          icon={Info}
          label="连接信息"
          aria-expanded={infoOpen}
          aria-controls={infoOpen ? infoId : undefined}
          onClick={(event) => {
            setInfoAnchor(event.currentTarget);
            showInfo(!infoOpen);
          }}
        />
        <AnchoredPopover
          id={infoId}
          role="group"
          aria-label="连接信息"
          variant="panel"
          align="end"
          anchor={infoAnchor}
          returnFocus={infoAnchor}
          open={active && infoOpen}
          onOpenChange={showInfo}
        >
          <div className="hu-stack ssh-session-info">
            <strong>
              {host.name} · {connected ? "已连接" : "已断开"}
            </strong>
            <div className="ssh-workspace-controls">
              <code>{address}</code>
              <CopyFeedbackButton label="复制连接地址" value={address} writeText={desktopHost()?.copyText} />
            </div>
            <ol className="ssh-session-route" aria-label="实际连接路径">
              {route.map((label, index) => (
                <li key={index}>{label}</li>
              ))}
            </ol>
            <span className="ssh-session-leases">
              终端 {panes.length} · 文件 {connected && files ? 1 : 0} · 隧道 {tunnelCount}
            </span>
            <Button
              disabled={!connected}
              onClick={() => {
                showInfo(false);
                changeView("overview");
              }}
            >
              主机概况
            </Button>
          </div>
        </AnchoredPopover>
        <ActionMenu
          label="会话操作"
          actions={[
            {
              label: "向右分栏",
              disabled: !connected || Boolean(openingShell) || panes.length >= MAX_WORKSPACE_PANES,
              run: () => void openShell("right"),
            },
            {
              label: "向下分栏",
              disabled: !connected || Boolean(openingShell) || panes.length >= MAX_WORKSPACE_PANES,
              run: () => void openShell("down"),
            },
            {
              label: "切换分栏方向",
              disabled: panes.length < 2,
              run: () => setDirection(direction === "right" ? "down" : "right"),
            },
            { label: "执行远程命令…", disabled: !connected, run: onExec },
            ...(desktop ? [{ label: "传输中心", run: onTransfers }] : []),
            { label: "编辑主机…", run: onEdit },
          ]}
        />
        <IconButton
          icon={connected ? Unplug : RefreshCw}
          label={connected ? "断开连接" : "重新连接"}
          disabled={endingBusy}
          onClick={
            connected
              ? (event) => {
                  endTrigger.current = event.currentTarget;
                  void endSession();
                }
              : onReconnect
          }
        />
      </header>
      {error && (
        <p className="hu-callout danger" role="alert">
          {error}
        </p>
      )}
      {openingShell && (
        <div className="ssh-workspace-controls">
          <span role="status">正在打开终端…</span>
          <Button onClick={() => openingShell.abort()}>取消打开终端</Button>
        </div>
      )}
      {connected && mode === "overview" && <SshTrafficSurface.Provider value={active}>{overview}</SshTrafficSurface.Provider>}
      <div className="ssh-session-body" hidden={connected && mode === "overview"}>
        <div
          className="ssh-terminal-grid"
          hidden={connected && !terminalVisible}
          data-direction={direction}
          data-count={panes.length}
          data-maximized={Boolean(max)}
        >
          {!panes.length && (
            <EmptyState
              icon={Terminal}
              title={connected ? "没有打开的终端" : "连接已断开"}
              action={
                connected ? (
                  <Button
                    icon={Plus}
                    variant="primary"
                    loading={Boolean(openingShell)}
                    onClick={() => void openShell()}
                  >
                    打开新终端
                  </Button>
                ) : undefined
              }
            />
          )}
          {panes.map(({ id, name }) => (
            <section
              key={id}
              className="ssh-terminal-pane"
              data-session-id={id}
              aria-label={name}
              hidden={Boolean(max && max !== id)}
              data-focused={selected === id}
              onFocusCapture={() => focus(id)}
              onPointerDownCapture={() => focus(id)}
            >
              <MovableSshTerminal
                name={name}
                visible={active && terminalVisible && (!max || max === id)}
                baseUrl={endpoint.baseUrl}
                token={terminalToken(endpoint)}
                sessionId={id}
                observe={!connected}
                ariaLabel={t.terminalLabel}
                toolbar={(move, input) => (
                  <div className="ssh-terminal-heading">
                    <Terminal size={13} aria-hidden />
                    <strong title={name}>{name}</strong>
                    <IconButton
                      controlSize="compact"
                      icon={RotateCcw}
                      label="清空终端输出（Ctrl+L）"
                      disabled={!input?.sendKeys}
                      onClick={() => input?.sendKeys?.("\u000c")}
                    />
                    <IconButton
                      controlSize="compact"
                      icon={PanelRight}
                      label="切换文件面板"
                      aria-expanded={panelOpen}
                      aria-controls={panelId}
                      onClick={(event) => {
                        panelButton.current = event.currentTarget;
                        changeView(panelOpen ? "terminal" : "split");
                      }}
                    />
                    <RecordTerminal shellId={id} />
                    {move}
                    {panes.length > 1 && (
                      <IconButton
                        controlSize="compact"
                        icon={ArrowLeftRight}
                        label={`交换 ${name}`}
                        onClick={() => swap(id)}
                      />
                    )}
                    <IconButton
                      controlSize="compact"
                      icon={max === id ? Minimize : Maximize}
                      label={`${max === id ? "还原" : "最大化"} ${name}`}
                      onClick={() => maximize(max === id ? undefined : id)}
                    />
                    <IconButton
                      controlSize="compact"
                      icon={X}
                      label={`关闭 ${name}`}
                      disabled={endingBusy}
                      onClick={(event) => {
                        endTrigger.current = event.currentTarget;
                        void endSession(id);
                      }}
                    />
                  </div>
                )}
              />
            </section>
          ))}
        </div>
        <div className="ssh-panel-dock" ref={dock}>
          <div className="ssh-panel-surface" ref={surface}>
            {panelContent}
          </div>
        </div>
        {inDrawer && (
          <SlideDrawer
            open={active && panelOpen}
            title="SSH 面板"
            side="right"
            variant="panel"
            panelWidth={Math.min(preferredWidth, 340)}
            returnFocusRef={panelButton}
            onClose={() => showDrawer(false)}
            keepMounted
          >
            <div className="ssh-panel-slot" ref={drawerSlot} />
          </SlideDrawer>
        )}
      </div>
      <Dialog
        open={active && !!ending}
        title={ending?.shellId ? "关闭正在运行的终端？" : "断开 SSH 连接？"}
        {...(ending && {
          description: [
            ending.ids.length ? `此操作会结束 ${ending.ids.length} 个正在运行的终端。` : "",
            !ending.shellId && files?.state === "ready" ? "断开会关闭本连接的文件会话，正在进行的传输可能中断。" : "",
          ].join(""),
        })}
        testId="ssh-end-session"
        initialFocusRef={keepTerminal}
        returnFocusRef={endTrigger}
        resolveReturnFocus={() =>
          workspace.current?.querySelector<HTMLButtonElement>('.ssh-session-bar [role="tab"][aria-selected="true"]') ??
          null
        }
        busy={endingBusy}
        error={endingBusy ? null : error || null}
        onClose={() => setEnding(undefined)}
        actions={
          <>
            <Button ref={keepTerminal} disabled={endingBusy} onClick={() => setEnding(undefined)}>
              继续使用
            </Button>
            <Button variant="danger" loading={endingBusy} onClick={() => void endSession(ending?.shellId, true)}>
              {ending?.shellId ? "关闭终端" : ending?.ids.length ? "断开并结束终端" : "确认断开"}
            </Button>
          </>
        }
      >
        <p className="ssh-session-target">
          {host.name} · {host.user}@{hostEndpoint(host)} ·{" "}
          {ending?.shellId ? panes.find(({ id }) => id === ending.shellId)?.name : "此主机的所有普通终端"}
        </p>
      </Dialog>
    </div>
  );
}
