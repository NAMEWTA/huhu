import { DisclosureSummary, Badge, Button, CrossfadeSwitch, Dialog, EmptyState, IconButton, Segmented, SlideDrawer } from "@huhu/ui";
import { ArrowLeftRight, Maximize, Minimize, PanelRight, Plus, Terminal, Unplug, X } from "lucide-react";
import { terminalToken, host as desktopHost, queryKey, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { FileSession } from "../shared/files.js";
import type { ForwardRun } from "../shared/forwarding.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { ConnectionHop, ConnectionStatus } from "../shared/trust.js";
import { MAX_WORKSPACE_PANES } from "../shared/workspace.js";
import { AttachedFiles } from "./FileWorkspace.js";
import { FileColumnResize } from "./FileColumnResize.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import { MonitorSidebar } from "./MonitorSidebar.js";
import { TransferCenter } from "./TransferCenter.js";
import { ActionMenu, ConnectionDot } from "./HostSidebar.js";
import { resolveRoute } from "./HostOverview.js";
import { MovableSshTerminal } from "./SshTerminalWindow.js";
import { RecordTerminal } from "./TerminalRecordings.js";
import type { Host } from "./host-record.js";
import { t } from "./i18n.js";

export type WorkView = "terminal" | "files" | "split";
export type SessionView = WorkView | "monitor" | "overview";
export const sessionLabels = { terminal: "终端", files: "文件 · SFTP", split: "并排", monitor: "监控", overview: "主机概况" } as const;
const sessionViews = (Object.keys(sessionLabels) as SessionView[]).map((value) => ({ value, label: sessionLabels[value] }));
export type ResumeSession = { connection: string; view: WorkView; shellId?: string };

export interface Shell {
  id: string;
  name: string;
  state: "running" | "ended";
  source?: "external";
}

export function runningConnectionShells(shells: readonly Shell[], workspaceShells?: ReadonlySet<string>) {
  return shells.filter(({ id, source, state }) => source !== "external" && state === "running" && !workspaceShells?.has(id));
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
export const connectionCancelled = (status: ConnectionStatus | undefined) => status?.state === "failed" && status.message.includes("已取消") && !status.message.includes("拒绝");

export function ConnectionProgress({ host, hosts, status, pending, actions }: { host: Host; hosts: readonly Host[]; status: ConnectionStatus | undefined; pending: boolean; actions: ReactNode }) {
  const { chain, error: routeError } = resolveRoute(hosts, host.id);
  const established = new Map(status?.route?.map((hop) => [hop.id, hop]));
  const display = chain.length ? chain : [host];
  const log = (status?.route ?? []).flatMap((hop, index) => hop.timeline.map(({ at, stage }) => ({ at, stage, name: hop.name, index }))).sort((a, b) => a.at.localeCompare(b.at));
  const cancelled = connectionCancelled(status);
  const failure = status?.state === "failed" ? status.message : routeError;
  return (
    <div className="ssh-progress">
      <section className="hu-card ssh-progress-card" data-testid="ssh-connection-progress">
        <header className="ssh-card-heading">
          <div>
            <h2>
              {pending ? "正在连接" : cancelled ? "已取消" : failure || status?.state === "key-changed" ? "连接失败" : "已断开"} · {host.name}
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
                <ConnectionDot tone={hop?.stage === "connected" ? "on" : hop?.stage === "failed" ? (cancelled ? "idle" : "off") : hop ? "busy" : "idle"} />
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
        <details>
          <DisclosureSummary>连接日志（{log.length}）</DisclosureSummary>
          <ol className="ssh-connection-log">
            {log.map(({ at, stage, name, index }, row) => (
              <li key={row}>
                <time dateTime={at}>{new Date(at).toLocaleTimeString()}</time> 第 {index + 1} 跳 · {name} · {cancelled && stage === "failed" ? "已取消" : routeStages[stage]}
              </li>
            ))}
          </ol>
        </details>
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
  return (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) && !focused.classList.contains("xterm-helper-textarea");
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
  const [width, setWidth] = useState(380);
  const [preview, setPreview] = useState<number>();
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
  const [narrow, setNarrow] = useState(false);
  const connected = status?.state === "connected";
  const mode = (connected || view === "terminal" || view === "split" ? view : undefined) ?? (narrow ? "terminal" : "split");
  const inline = mode === "files" || mode === "split" || mode === "monitor";
  const inDrawer = narrow && !inline;
  const panelOpen = inline || (inDrawer && drawer);
  const terminalVisible = mode === "terminal" || mode === "split";
  const running = connected ? runningConnectionShells(shells.data ?? [], workspaceShells).filter(({ id }) => workspaceShells || order.includes(id)) : [];
  const panes = [...running].sort((a, b) => (order.indexOf(a.id) + 1 || Number.MAX_SAFE_INTEGER) - (order.indexOf(b.id) + 1 || Number.MAX_SAFE_INTEGER));
  const selected = panes.find(({ id }) => id === focused)?.id ?? panes.at(-1)?.id;
  const max = panes.some(({ id }) => id === maximized) ? maximized : undefined;
  const route = ["服务端", ...(status?.route?.map(({ name }) => name) ?? [host.name])];
  const tunnelCount = forwards.data?.filter((run) => run.connection?.id === status?.connectionId && run.state === "running").length ?? 0;

  const generation = status?.connectionId ?? status?.attemptId;
  const currentPosition = useRef(onPosition);
  useLayoutEffect(() => {
    currentPosition.current = onPosition;
  });
  useLayoutEffect(() => {
    if (connected) currentPosition.current?.(mode, selected);
  }, [connected, generation, mode, selected]);

  function changeView(next: SessionView) {
    showDrawer(false);
    if (next === "monitor") setPanelTab("monitor");
    else if (next === "files" || next === "split") setPanelTab("files");
    setView(next);
  }

  useLayoutEffect(() => {
    if (!resume || resume.connection !== generation) return;
    if (resume.shellId) {
      focus(resume.shellId);
      maximize(undefined);
    }
    changeView(resume.view);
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

  useEffect(() => {
    const root = workspace.current?.closest(".ssh-workbench");
    if (!root) return;
    const measure = () => {
      if (root.clientWidth || active) setNarrow(root.clientWidth <= 900);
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
      const shell = await engine.call<Shell>("ssh.shells.open", { hostId: host.id }, { write: true, signal: controller.signal });
      if (controller.signal.aborted) {
        await engine.call("ssh.shells.close", { id: shell.id }, { write: true });
        return;
      }
      setOrder([...panes.map(({ id }) => id), shell.id]);
      focus(shell.id);
      maximize(undefined);
      setDirection(nextDirection);
      if (panes.length && !terminalVisible) changeView("terminal");
      qc.setQueryData<Shell[]>(queryKey(engine.vaultId, "ssh.shells.list", { hostId: host.id }), (current) => [...(current ?? []).filter(({ id }) => id !== shell.id), shell]);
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
        const affected = runningConnectionShells(current, workspaceShells).filter(({ id }) => !shellId || shellId === id);
        if (shellId && !affected.length) {
          setEnding(undefined);
          await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.shells.list"] });
          return;
        }
        if (!approved && affected.length) {
          const connection = status?.connectionId ?? status?.attemptId;
          setEnding({ ...(shellId && { shellId }), ...(connection && { connection }), ids: affected.map(({ id }) => id) });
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
    <aside id={panelId} className="ssh-session-panel" data-in-drawer={inDrawer || undefined} aria-label="SSH 面板" hidden={!inDrawer && !panelOpen}>
      {mode === "split" && <FileColumnResize label="面板" panelSide="right" panelMin={290} width={preview ?? width} preview={setPreview} save={setWidth} />}
      <div className="ssh-panel-heading">
        <Segmented<PanelTab>
          label={inDrawer ? "面板页签" : "右侧面板"}
          value={panelTab}
          onChange={(tab) => {
            setPanelTab(tab);
            if (mode === "monitor" && tab !== "monitor") setView("files");
            if (mode === "files" && tab === "monitor") setView("monitor");
          }}
          options={panelTabs}
        />
        {!inDrawer && (
          <IconButton
            icon={X}
            label="收起面板"
            onClick={() => {
              changeView("terminal");
              panelButton.current?.focus();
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
              <div className="ssh-panel-scroll" data-panel="files" data-file-session-id={connected ? files?.fileSessionId : undefined}>
                {connected && shellReady ? (
                  <AttachedFiles key={status.connectionId ?? status.attemptId} hostId={host.id} shellId={selected ?? null} onOpen={onFiles} onSession={setFiles} onSftpReady={setSftpReady} followDirectory compact />
                ) : (
                  <EmptyState title={connected ? "正在绑定文件会话…" : "连接已断开，文件操作已停用"} />
                )}
              </div>
            ),
          },
          {
            key: "tunnels",
            node: <div className="ssh-panel-scroll">{tunnels}</div>,
          },
          ...(panelOpen && panelTab === "monitor"
            ? [
                {
                  key: "monitor",
                  node: (
                    <div className="ssh-panel-scroll" data-panel="monitor">
                      {connected && selected ? (
                        <MonitorSidebar key={selected} hostId={host.id} shellId={selected} name={panes.find(({ id }) => id === selected)?.name ?? host.name} shown={active} />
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
                      {desktop ? <TransferCenter onOrigin={onTransferOrigin} /> : <EmptyState title="浏览器文件传输" hint="在「文件」页签上传和下载。桌面应用提供传输队列、断点续传和批量传输。" />}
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
      style={{ "--ssh-panel-width": `${preview ?? width}px` } as CSSProperties}
      data-panel={mode === "split"}
      data-view={mode}
      data-connection={connected ? generation : undefined}
      onKeyDownCapture={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (innerLayerOpen(event.currentTarget.ownerDocument)) return;
        if (max) {
          maximize(undefined);
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <header className="ssh-session-bar">
        <div className="ssh-session-identity">
          <ConnectionDot tone={connected ? "on" : "off"} />
          <strong>{host.name}</strong>
          <code>
            {host.user}@{hostEndpoint(host)}
          </code>
          <Badge tone={connected ? "success" : "danger"}>{connected ? "已连接" : "已断开"}</Badge>
        </div>
        <ol className="ssh-session-route" aria-label="实际连接路径">
          {route.map((label, index) => (
            <li key={index}>{label}</li>
          ))}
        </ol>
        <div className="ssh-session-actions" data-control-toolbar>
          <ActionMenu
            label="分栏"
            actions={[
              { label: "向右分栏", disabled: !connected || Boolean(openingShell) || panes.length >= MAX_WORKSPACE_PANES, run: () => void openShell("right") },
              { label: "向下分栏", disabled: !connected || Boolean(openingShell) || panes.length >= MAX_WORKSPACE_PANES, run: () => void openShell("down") },
              { label: "切换分栏方向", disabled: panes.length < 2, run: () => setDirection(direction === "right" ? "down" : "right") },
            ]}
          >
            {(open) => (
              <Button
                icon={Plus}
                aria-haspopup="menu"
                onClick={(event) => open(event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowDown") return;
                  event.preventDefault();
                  open(event.currentTarget);
                }}
              >
                分栏
              </Button>
            )}
          </ActionMenu>
          <Button
            ref={panelButton}
            icon={PanelRight}
            aria-expanded={panelOpen}
            aria-pressed={panelOpen}
            aria-controls={panelId}
            onClick={() => {
              if (inDrawer && mode === "terminal") showDrawer(!drawer);
              else changeView(inline ? "terminal" : narrow ? "files" : "split");
            }}
          >
            面板
          </Button>
          <Button
            variant="ghost"
            icon={Unplug}
            disabled={endingBusy}
            onClick={
              connected
                ? (event) => {
                    endTrigger.current = event.currentTarget;
                    void endSession();
                  }
                : onReconnect
            }
          >
            {connected ? "断开" : "重新连接"}
          </Button>
          <ActionMenu
            label="会话操作"
            actions={[
              { label: "执行远程命令…", disabled: !connected, run: onExec },
              { label: "主机概况", disabled: !connected, run: () => changeView("overview") },
              ...(desktop ? [{ label: "传输中心", run: onTransfers }] : []),
              { label: "编辑主机…", run: onEdit },
            ]}
          />
        </div>
        <span className="ssh-session-leases">
          终端 {panes.length} · 文件 {connected && files ? 1 : 0} · 隧道 {tunnelCount}
        </span>
      </header>
      {connected && (
        <div className="ssh-session-views">
          <Segmented<SessionView> label="会话视图" value={mode} onChange={changeView} options={sessionViews} />
        </div>
      )}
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
      {connected && mode === "overview" && overview}
      <div className="ssh-session-body" hidden={connected && mode === "overview"}>
        <div className="ssh-terminal-grid" hidden={connected && !terminalVisible} data-direction={direction} data-count={panes.length} data-maximized={Boolean(max)}>
          {!panes.length && (
            <EmptyState
              icon={Terminal}
              title={connected ? "没有打开的终端" : "连接已断开"}
              action={
                connected ? (
                  <Button icon={Plus} variant="primary" loading={Boolean(openingShell)} onClick={() => void openShell()}>
                    打开新终端
                  </Button>
                ) : undefined
              }
            />
          )}
          {panes.map(({ id, name }) => (
            <section key={id} className="ssh-terminal-pane" data-session-id={id} aria-label={name} hidden={Boolean(max && max !== id)} data-focused={selected === id} onFocusCapture={() => focus(id)} onPointerDownCapture={() => focus(id)}>
              <MovableSshTerminal
                name={name}
                visible={active && terminalVisible && (!max || max === id)}
                baseUrl={endpoint.baseUrl}
                token={terminalToken(endpoint)}
                sessionId={id}
                observe={!connected}
                ariaLabel={t.terminalLabel}
                toolbar={(move) => (
                  <div className="ssh-terminal-heading">
                    <Terminal size={13} aria-hidden />
                    <strong>{name}</strong>
                    <RecordTerminal shellId={id} />
                    {move}
                    {panes.length > 1 && <IconButton controlSize="compact" icon={ArrowLeftRight} label={`交换 ${name}`} onClick={() => swap(id)} />}
                    <IconButton controlSize="compact" icon={max === id ? Minimize : Maximize} label={`${max === id ? "还原" : "最大化"} ${name}`} onClick={() => maximize(max === id ? undefined : id)} />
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
          <SlideDrawer open={active && drawer && mode === "terminal"} title="SSH 面板" side="right" variant="panel" panelWidth={preview ?? width} returnFocusRef={panelButton} onClose={() => showDrawer(false)} keepMounted>
            <div className="ssh-panel-slot" ref={drawerSlot} />
          </SlideDrawer>
        )}
      </div>
      <Dialog
        open={active && !!ending}
        title={ending?.shellId ? "关闭正在运行的终端？" : "断开 SSH 连接？"}
        {...(ending ? { description: `此操作会结束 ${ending.ids.length} 个正在运行的终端。` } : {})}
        testId="ssh-end-session"
        initialFocusRef={keepTerminal}
        returnFocusRef={endTrigger}
        resolveReturnFocus={() => panelButton.current}
        busy={endingBusy}
        error={endingBusy ? null : error || null}
        onClose={() => setEnding(undefined)}
        actions={
          <>
            <Button ref={keepTerminal} disabled={endingBusy} onClick={() => setEnding(undefined)}>
              继续使用
            </Button>
            <Button variant="danger" loading={endingBusy} onClick={() => void endSession(ending?.shellId, true)}>
              {ending?.shellId ? "关闭终端" : "断开并结束终端"}
            </Button>
          </>
        }
      >
        <p className="ssh-session-target">
          {host.name} · {host.user}@{hostEndpoint(host)} · {ending?.shellId ? panes.find(({ id }) => id === ending.shellId)?.name : "此主机的所有普通终端"}
        </p>
      </Dialog>
    </div>
  );
}
