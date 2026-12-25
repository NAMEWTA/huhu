import {
  ActionMenuButton,
  type ActionMenuEntry,
  DialogPresence,
  Button,
  Dialog,
  IconButton,
  Select,
  type TabMenuAction,
} from "@huhu/ui";
import { type PrepareTerminalHandoff, type TerminalInput } from "@huhu/ui/terminal";
import { Maximize, Minimize, Settings2 } from "lucide-react";
import { terminalToken, queryKey, randomUuidV4, useEngine, useQueryClient } from "@huhu/workbench";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  MAX_WORKSPACE_PANES,
  splitTree,
  type ChangeWorkbenchWorkspaceRun,
  type WorkspaceLayout,
  type WorkspaceRun,
  type WorkspaceRunPane,
} from "../shared/workspace.js";
import { LAYOUT_LABELS } from "./WorkspaceLayout.js";
import { WorkspaceCanvas } from "./WorkspaceCanvas.js";
import { WorkspacePaneTools } from "./WorkspacePaneTools.js";
import { AttachedFiles } from "./FileWorkspace.js";
import { FileColumnResize } from "./FileColumnResize.js";
import type { FileSession } from "../shared/files.js";
import type { ConnectionStatus } from "../shared/trust.js";
import { MonitorSidebar } from "./MonitorSidebar.js";
import { MovableSshTerminal, terminalHost } from "./SshTerminalWindow.js";
import {
  deviceDefaults,
  saveDevicePreferences,
  useDevicePreferences,
  type DevicePreferences,
} from "./device-preferences.js";
import { AuthenticationDialog } from "./AuthenticationDialog.js";
import { TerminalActions } from "./TerminalActions.js";
import { RecordTerminal } from "./TerminalRecordings.js";
import { ReconnectSchedule } from "./ReconnectSchedule.js";
import { broadcastTerminalKey, currentBroadcastTargets, type TerminalTarget } from "./terminal-broadcast.js";

const PHASES: Record<WorkspaceRunPane["phase"], string> = {
  reconnect: "等待重连",
  connecting: "连接中",
  trust: "等待主机密钥确认",
  authentication: "等待交互认证",
  ready: "已连接",
  failed: "连接失败",
  ended: "会话已结束",
};

export function WorkspaceRunView({
  run,
  shown,
  connections,
  hosts,
  onTrust,
  onOpenFiles,
  onCloseRun,
  onMove,
}: {
  run: WorkspaceRun;
  shown: boolean;
  connections: readonly ConnectionStatus[];
  hosts: readonly { hostId: string; name: string }[];
  onTrust: (prompt: NonNullable<WorkspaceRunPane["prompt"]>, accept: boolean) => Promise<void>;
  onOpenFiles: (session: FileSession) => void | Promise<void>;
  onCloseRun(): Promise<boolean>;
  onMove(moving: boolean): void;
}) {
  const engine = useEngine();
  const { endpoint } = engine;
  const qc = useQueryClient();
  const {
    paneTools,
    paneToolSize,
    paneToolOrder,
    paneToolsMovable,
    groupVerticalTabs,
    collapseVerticalGroups,
    showPaneFiles,
    paneFilePosition,
    tabs,
  } = useDevicePreferences();
  const [deciding, setDeciding] = useState<Record<string, boolean>>({});
  const [authentication, setAuthentication] = useState<string>();
  const [active, setActive] = useState(run.panes[0]?.paneId);
  const [maximized, setMaximized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [splitHost, setSplitHost] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; label: string }>();
  const renameForm = useId();
  const [layoutError, setLayoutError] = useState("");
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState("");
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const desktop = terminalHost();
  const [preparations, setPreparations] = useState<Record<string, PrepareTerminalHandoff | undefined>>({});
  const [moving, setMoving] = useState(false);
  const [detached, setDetached] = useState(false);
  const root = useRef<HTMLElement>(null);
  const [restoreFocus, setRestoreFocus] = useState(false);
  const [inputs, setInputs] = useState<Record<string, TerminalInput>>({});
  const [broadcast, setBroadcast] = useState<TerminalTarget[]>([]);
  const [inputCallbacks] = useState(() => new Map<string, (input: TerminalInput | undefined) => void>());
  const [showFiles, setShowFiles] = useState(showPaneFiles && paneTools !== "hidden");
  const [fileWidth, setFileWidth] = useState(380);
  const [fileWidthPreview, setFileWidthPreview] = useState<number>();
  const [showMonitor, setShowMonitor] = useState(false);
  const [dock, setDock] = useState<"left" | "right">("right");
  const activePane = run.panes.find(({ paneId }) => paneId === active) ?? run.panes[0];
  const activeIndex = run.panes.indexOf(activePane!);
  const canMove = Boolean(
    activePane &&
    run.panes.length > 1 &&
    run.panes.every(
      ({ phase, sessionId, paneId }) => phase === "ready" && sessionId && preparations[sessionId] && !locked[paneId],
    ),
  );
  const awaitingInput = activePane?.phase === "ready" && Boolean(activePane.sessionId && !inputs[activePane.sessionId]);
  useLayoutEffect(() => {
    // The destination can close before the terminal bridge returns input control.
    if (!restoreFocus || !shown || detached || awaitingInput) return;
    root.current
      ?.querySelector<HTMLElement>('[data-active="true"] .xterm-helper-textarea')
      ?.focus({ preventScroll: true });
    setRestoreFocus(false);
  }, [restoreFocus, shown, detached, awaitingInput]);

  async function moveWorkspace() {
    if (!desktop || !activePane || !canMove || saving || moving) return;
    const handoffId = randomUuidV4();
    const unlisten = desktop.onSshWorkspaceDetached((id) => {
      if (id === handoffId) setDetached(true);
    });
    onMove(true);
    setMoving(true);
    setLayoutError("");
    try {
      const prepared = await Promise.all(
        run.panes.map(({ sessionId }) => preparations[sessionId!]!(handoffId, run.panes.length)),
      );
      if (prepared.some((ready) => !ready)) throw new Error("原工作区未能授权全部分栏，请重试。");
      const focus = await desktop.openSshWorkspaceWindow({
        vaultId: engine.vaultId,
        runId: run.id,
        layoutRevision: run.layoutRevision ?? run.id,
        focusedPaneId: activePane.paneId,
        maximized,
        handoffId,
      });
      if (focus) setActive(focus);
    } catch (error) {
      setLayoutError(error instanceof Error ? error.message : "无法打开 SSH 工作区窗口。");
    } finally {
      unlisten();
      setDetached(false);
      setMoving(false);
      onMove(false);
      setRestoreFocus(true);
    }
  }
  const remainingHosts = hosts.filter(
    ({ hostId }) => hostId.startsWith("host-owned-") && !run.panes.some((pane) => pane.hostId === hostId),
  );
  const canSplit =
    !saving && activePane?.phase !== "reconnect" && remainingHosts.some(({ hostId }) => hostId === splitHost);
  const query = queryKey(engine.vaultId, "ssh.workspace.runs.list", {});
  function setDeviceLayout(patch: Partial<DevicePreferences>, message = "已保存本机布局。") {
    try {
      saveDevicePreferences(patch);
      setDeviceNotice(message);
      return true;
    } catch {
      setDeviceNotice("无法保存本机布局，请检查设备存储。");
      return false;
    }
  }
  async function apply(change: ChangeWorkbenchWorkspaceRun["change"], revision = run.layoutRevision ?? run.id) {
    if (saving || moving) return false;
    setSaving(true);
    setLayoutError("");
    try {
      const next = await engine.call<WorkspaceRun>(
        "ssh.workspace.runs.changeLayout",
        { id: run.id, expectedLayoutRevision: revision, change },
        { write: true },
      );
      if (change.action === "split") {
        const added = next.panes.find(({ hostId }) => hostId === change.hostId);
        if (added) setActive(added.paneId);
      }
      qc.setQueryData<WorkspaceRun[]>(query, (value) => value?.map((item) => (item.id === next.id ? next : item)));
      return true;
    } catch (error) {
      setLayoutError(error instanceof Error ? error.message : "无法保存分栏布局。");
      return false;
    } finally {
      await qc.invalidateQueries({ queryKey: query });
      setSaving(false);
    }
  }
  async function cancelPaneReconnect(paneId: string) {
    try {
      await engine.call(
        "ssh.workspace.runs.cancelPaneReconnect",
        { id: run.id, generation: run.generation, paneId },
        { write: true },
      );
      await qc.invalidateQueries({ queryKey: query });
    } catch (error) {
      setLayoutError(error instanceof Error ? error.message : "无法取消分栏自动重连。");
    }
  }
  function relayout(layout: WorkspaceLayout, paneIds = run.panes.map(({ paneId }) => paneId)) {
    void apply({ action: "layout", layout, paneIds });
  }
  function swap(from: string, to: string) {
    const ids = run.panes.map(({ paneId }) => paneId);
    const first = ids.indexOf(from);
    const second = ids.indexOf(to);
    if (first < 0 || second < 0 || first === second) return;
    [ids[first], ids[second]] = [ids[second]!, ids[first]!];
    relayout(run.layout, ids);
  }
  function split(axis: "row" | "column") {
    if (!activePane || !canSplit) return;
    setMaximized(false);
    void apply({ action: "split", hostId: splitHost, paneId: activePane.paneId, axis });
  }
  function tabActions(pane: WorkspaceRunPane, order: readonly string[]): TabMenuAction[] {
    const { paneId, label } = pane;
    const index = order.indexOf(paneId);
    const next = order[index + 1];
    const previous = order[index - 1];
    return [
      { label: "重命名标签", disabled: saving, run: () => setRenaming({ id: paneId, label }) },
      {
        label: locked[paneId] ? "解除输入锁定" : "锁定输入",
        disabled: pane.phase !== "ready",
        run: () => setLocked((current) => ({ ...current, [paneId]: !current[paneId] })),
      },
      {
        label: "与前一标签交换",
        disabled: saving || !previous,
        run: () => {
          if (previous) swap(paneId, previous);
        },
      },
      {
        label: "与后一标签交换",
        disabled: saving || !next,
        run: () => {
          if (next) swap(paneId, next);
        },
      },
    ];
  }
  const tree = run.layout.kind === "custom" ? run.layout.tree : undefined;
  const paneMenu: ActionMenuEntry[] = [
    ...(activePane
      ? ([
          {
            label: "与前一分栏交换",
            disabled: saving || activeIndex < 1,
            run: () => swap(activePane.paneId, run.panes[activeIndex - 1]!.paneId),
          },
          {
            label: "与后一分栏交换",
            disabled: saving || activeIndex >= run.panes.length - 1,
            run: () => swap(activePane.paneId, run.panes[activeIndex + 1]!.paneId),
          },
          {
            label: "关闭活动分栏",
            danger: true,
            disabled: saving || run.panes.length < 2,
            run: () => void apply({ action: "close", paneId: activePane.paneId }),
          },
        ] satisfies ActionMenuEntry[])
      : []),
    ...(tree?.kind === "split"
      ? ([
          "separator",
          {
            label: "切换分割方向",
            disabled: saving,
            run: () => relayout({ kind: "custom", tree: { ...tree, axis: tree.axis === "row" ? "column" : "row" } }),
          },
          {
            label: "缩小首个分区",
            disabled: saving || tree.firstPercent <= 10,
            run: () =>
              relayout({ kind: "custom", tree: { ...tree, firstPercent: Math.max(10, tree.firstPercent - 5) } }),
          },
          {
            label: "放大首个分区",
            disabled: saving || tree.firstPercent >= 90,
            run: () =>
              relayout({ kind: "custom", tree: { ...tree, firstPercent: Math.min(90, tree.firstPercent + 5) } }),
          },
        ] satisfies ActionMenuEntry[])
      : []),
    ...(activePane && run.panes.length < MAX_WORKSPACE_PANES && remainingHosts.length > 0
      ? (["separator", { label: "分割活动分栏…", run: () => setSplitting(true) }] satisfies ActionMenuEntry[])
      : []),
    ...(run.panes.length > 1
      ? ([
          "separator",
          desktop
            ? { label: "将工作区移至新窗口", disabled: !canMove || moving || saving, run: () => void moveWorkspace() }
            : { label: "将工作区移至新窗口（Web 端暂不支持）", disabled: true, run: () => undefined },
        ] satisfies ActionMenuEntry[])
      : []),
    ...(showFiles ? ([{ label: "收起文件面板", run: () => setShowFiles(false) }] satisfies ActionMenuEntry[]) : []),
  ];
  const visiblePanes =
    shown && !detached
      ? run.panes.filter(
          (pane) =>
            (!(maximized || run.layout.kind === "tabs") || pane.paneId === activePane?.paneId) &&
            pane.phase === "ready" &&
            pane.sessionId,
        )
      : [];
  const targetInputs = visiblePanes.map((pane) => ({
    id: pane.paneId,
    label: pane.label,
    sessionId: pane.sessionId!,
    send: locked[pane.paneId] ? undefined : inputs[pane.sessionId!],
  }));
  const liveBroadcast = currentBroadcastTargets(broadcast, targetInputs);
  const broadcastLost = broadcast.length > 0 && liveBroadcast.length === 0;
  useLayoutEffect(() => {
    if (broadcastLost) setBroadcast([]);
  }, [broadcastLost]);
  function inputCallback(sessionId: string) {
    let send = inputCallbacks.get(sessionId);
    if (!send) {
      send = (input) =>
        setInputs((current) => {
          if (current[sessionId] === input) return current;
          const next = { ...current };
          if (input) next[sessionId] = input;
          else delete next[sessionId];
          return next;
        });
      inputCallbacks.set(sessionId, send);
    }
    return send;
  }
  const attachedFiles = shown && !detached && showFiles && activePane && (
    <div key="attached-files" className="ssh-workspace-attached-files">
      {activePane.phase === "ready" && activePane.sessionId ? (
        <AttachedFiles
          key={activePane.sessionId}
          hostId={activePane.hostId}
          shellId={activePane.sessionId}
          onOpen={onOpenFiles}
          title={`活动分栏文件 · ${activePane.label}`}
          followDirectory
        />
      ) : (
        <p role="status">{activePane.label}的连接尚未就绪</p>
      )}
    </div>
  );
  return (
    <section
      ref={root}
      className="ssh-workspace-run-layout"
      data-testid="ssh-workspace-run"
      data-run-id={run.id}
      data-generation={run.generation}
      data-layout-revision={run.layoutRevision ?? run.id}
      aria-label="工作区分栏"
      inert={!shown}
    >
      {detached && <p role="status">工作区已移至新窗口。关闭该窗口可移回。</p>}
      <div hidden={detached} inert={moving}>
        <div className="ssh-run-bar">
          <span className="ssh-run-generation">连接代次 {run.generation}</span>
          <label className="ssh-run-layout">
            运行布局
            <Select
              value={run.layout.kind}
              disabled={saving}
              onChange={(event) => {
                const kind = event.currentTarget.value as WorkspaceLayout["kind"];
                relayout(kind === "custom" ? { kind, tree: splitTree(run.panes.length) } : { kind });
              }}
            >
              {Object.entries(LAYOUT_LABELS).map(([kind, label]) => (
                <option value={kind} key={kind}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <div className="ssh-run-actions">
            {activePane && (
              <IconButton
                controlSize="compact"
                icon={maximized ? Minimize : Maximize}
                label={maximized ? "还原分栏" : "最大化活动分栏"}
                onClick={() => setMaximized(!maximized)}
              />
            )}
            <IconButton
              controlSize="compact"
              icon={Settings2}
              label="本机布局偏好…"
              onClick={() => setPreferencesOpen(true)}
            />
            <ActionMenuButton label="分栏操作" entries={paneMenu} />
          </div>
        </div>
        {layoutError && <p role="alert">{layoutError}</p>}
        {!preferencesOpen && <div role="status">{deviceNotice}</div>}
        {shown && (
          <TerminalActions targets={targetInputs} activeTargetId={activePane?.paneId} onBroadcast={setBroadcast} />
        )}
        {liveBroadcast.length > 0 && (
          <div className="ssh-workspace-controls">
            <span role="status">键入广播中 · {liveBroadcast.map(({ label }) => label).join("、")}</span>
            <Button type="button" onClick={() => setBroadcast([])}>
              停止键入广播
            </Button>
          </div>
        )}
        <div
          className="ssh-workspace-file-layout"
          data-file-position={attachedFiles ? paneFilePosition : "below"}
          style={{ "--ssh-file-panel-width": `${fileWidthPreview ?? fileWidth}px` } as CSSProperties}
        >
          {paneFilePosition === "left" && attachedFiles && (
            <>
              {attachedFiles}
              <FileColumnResize
                label="文件面板"
                width={fileWidthPreview ?? fileWidth}
                preview={setFileWidthPreview}
                save={setFileWidth}
                panelSide="left"
              />
            </>
          )}
          <div key="terminal" className={showMonitor ? "ssh-monitor-grid" : undefined} data-dock={dock}>
            <div className={showMonitor ? "ssh-monitor-terminal" : undefined}>
              <WorkspaceCanvas
                layout={run.layout}
                panes={run.panes}
                active={activePane?.paneId}
                maximized={maximized}
                tabs={tabs}
                groupVerticalTabs={groupVerticalTabs}
                collapseVerticalGroups={collapseVerticalGroups}
                connections={connections}
                layoutRevision={run.layoutRevision ?? run.id}
                resizingDisabled={saving || moving}
                onActive={setActive}
                onSwap={swap}
                onResize={async (tree, revision) => {
                  await apply(
                    {
                      action: "layout",
                      layout: { kind: "custom", tree },
                      paneIds: run.panes.map(({ paneId }) => paneId),
                    },
                    revision,
                  );
                }}
                tabActions={tabActions}
                onCloseTabs={(ids) =>
                  ids.length === run.panes.length ? onCloseRun() : apply({ action: "closeMany", paneIds: [...ids] })
                }
                render={(pane, visible) => {
                  const prompt = pane.prompt;
                  const decidingKey = prompt ? `${prompt.attemptId}:${prompt.hop}` : "";
                  async function decide(accept: boolean) {
                    if (!prompt) return;
                    setDeciding((state) => ({ ...state, [decidingKey]: true }));
                    try {
                      await onTrust(prompt, accept);
                    } finally {
                      setDeciding((state) => ({ ...state, [decidingKey]: false }));
                    }
                  }
                  return (
                    <article
                      className="ssh-workspace-run-pane"
                      data-testid="ssh-workspace-run-pane"
                      data-pane-id={pane.paneId}
                      data-session-id={pane.sessionId}
                      data-phase={pane.phase}
                      key={pane.paneId}
                      aria-label={pane.label}
                    >
                      <header className="ssh-workspace-controls">
                        <strong>{pane.label}</strong>
                        <span role="status">{PHASES[pane.phase]}</span>
                        {pane.reconnect && (
                          <>
                            <ReconnectSchedule progress={pane.reconnect} />
                            <Button type="button" onClick={() => void cancelPaneReconnect(pane.paneId)}>
                              取消自动重连
                            </Button>
                          </>
                        )}
                        {pane.phase === "ready" && (
                          <Button
                            aria-pressed={Boolean(locked[pane.paneId])}
                            onClick={() =>
                              setLocked((current) => ({ ...current, [pane.paneId]: !current[pane.paneId] }))
                            }
                          >
                            {locked[pane.paneId] ? "解除输入锁定" : "锁定输入"}
                          </Button>
                        )}
                        {pane.phase === "ready" && pane.sessionId && <RecordTerminal shellId={pane.sessionId} />}
                      </header>
                      {pane.error && <p role="alert">{pane.error.message}</p>}
                      {prompt && (
                        <div className="ssh-workspace-trust">
                          <p>
                            第 {prompt.hop + 1} 跳主机密钥{" "}
                            <code>
                              {prompt.keyType} {prompt.fingerprint}
                            </code>
                          </p>
                          <div className="ssh-workspace-controls">
                            <Button disabled={saving || deciding[decidingKey]} onClick={() => void decide(true)}>
                              信任并连接
                            </Button>
                            <Button disabled={saving || deciding[decidingKey]} onClick={() => void decide(false)}>
                              拒绝密钥
                            </Button>
                          </div>
                        </div>
                      )}
                      {pane.authPrompt && (
                        <Button onClick={() => setAuthentication(pane.authPrompt?.promptId)}>继续交互认证</Button>
                      )}
                      {shown && pane.authPrompt && (
                        <DialogPresence key={pane.authPrompt.promptId}>
                          {(presentation) =>
                            pane.authPrompt &&
                            authentication === pane.authPrompt.promptId && (
                              <AuthenticationDialog
                                presentation={presentation}
                                key={authentication}
                                prompt={pane.authPrompt}
                                onClose={() => setAuthentication(undefined)}
                                onAnswered={() => setAuthentication(undefined)}
                              />
                            )
                          }
                        </DialogPresence>
                      )}
                      {pane.phase === "ready" && (
                        <WorkspacePaneTools
                          label={pane.label}
                          visible={shown && visible}
                          position={paneTools}
                          size={paneToolSize}
                          order={paneToolOrder}
                          movable={paneToolsMovable}
                          onMove={(dock) =>
                            setDeviceLayout(
                              { paneTools: dock },
                              `已将工具栏移至分栏${dock === "top" ? "上方" : "下方"}。`,
                            )
                          }
                          onStatus={setDeviceNotice}
                          onFiles={() => {
                            setActive(pane.paneId);
                            setShowFiles(true);
                          }}
                          onMonitor={() => {
                            setActive(pane.paneId);
                            setShowMonitor(true);
                          }}
                        >
                          {pane.sessionId && (
                            <div key="terminal" className="ssh-workspace-terminal">
                              <MovableSshTerminal
                                key={pane.sessionId}
                                name={pane.label}
                                visible={shown && visible}
                                disabled={moving}
                                attachWhenHidden={Boolean(desktop)}
                                ariaLabel={`${pane.label} 终端`}
                                baseUrl={endpoint.baseUrl}
                                token={terminalToken(endpoint)}
                                sessionId={pane.sessionId}
                                observe={Boolean(locked[pane.paneId])}
                                onTerminalHandoff={(prepare) =>
                                  setPreparations((current) =>
                                    current[pane.sessionId!] === prepare
                                      ? current
                                      : { ...current, [pane.sessionId!]: prepare },
                                  )
                                }
                                onTerminalInput={inputCallback(pane.sessionId)}
                                onTerminalKey={(keys) => {
                                  if (document.visibilityState === "visible")
                                    broadcastTerminalKey(liveBroadcast, pane.paneId, keys);
                                }}
                              />
                            </div>
                          )}
                        </WorkspacePaneTools>
                      )}
                    </article>
                  );
                }}
              />
            </div>
            {showMonitor &&
              (activePane?.phase === "ready" && activePane.sessionId ? (
                <MonitorSidebar
                  key={activePane.sessionId}
                  hostId={activePane.hostId}
                  shellId={activePane.sessionId}
                  name={activePane.label}
                  shown={shown}
                  dock={dock}
                  onDock={setDock}
                  onClose={() => setShowMonitor(false)}
                />
              ) : (
                <aside className="ssh-monitor-side hu-stack" aria-label="活动分栏监控">
                  <p role="status">活动分栏的原连接已关闭或尚未就绪。</p>
                  <Button onClick={() => setShowMonitor(false)}>关闭监控</Button>
                </aside>
              ))}
          </div>
          {paneFilePosition === "right" && attachedFiles && (
            <FileColumnResize
              label="文件面板"
              width={fileWidthPreview ?? fileWidth}
              preview={setFileWidthPreview}
              save={setFileWidth}
              panelSide="right"
            />
          )}
          {paneFilePosition !== "left" && attachedFiles}
        </div>
        <DialogPresence>
          {(presentation) =>
            preferencesOpen &&
            shown && (
              <Dialog {...presentation} wide title="本机布局偏好" onClose={() => setPreferencesOpen(false)}>
                <div className="ssh-run-preferences">
                  <div className="ssh-run-preference-row">
                    <label className="hu-field">
                      分栏工具栏位置
                      <Select
                        value={paneTools}
                        onChange={(event) =>
                          setDeviceLayout({ paneTools: event.currentTarget.value as DevicePreferences["paneTools"] })
                        }
                      >
                        <option value="top">上方</option>
                        <option value="bottom">下方</option>
                        <option value="hidden">隐藏</option>
                      </Select>
                    </label>
                    <label className="hu-field">
                      工具栏顺序
                      <Select
                        value={paneToolOrder}
                        onChange={(event) =>
                          setDeviceLayout({
                            paneToolOrder: event.currentTarget.value as DevicePreferences["paneToolOrder"],
                          })
                        }
                      >
                        <option value="files-first">文件、监控</option>
                        <option value="monitor-first">监控、文件</option>
                      </Select>
                    </label>
                    <label className="hu-field">
                      工具栏尺寸
                      <Select
                        value={paneToolSize}
                        onChange={(event) =>
                          setDeviceLayout({
                            paneToolSize: event.currentTarget.value as DevicePreferences["paneToolSize"],
                          })
                        }
                      >
                        <option value="small">小</option>
                        <option value="medium">中</option>
                        <option value="large">大</option>
                      </Select>
                    </label>
                  </div>
                  <div className="ssh-run-preference-row">
                    <label className="hu-field">
                      工作区标签方向
                      <Select
                        value={tabs}
                        onChange={(event) =>
                          setDeviceLayout({ tabs: event.currentTarget.value === "left" ? "left" : "top" })
                        }
                      >
                        <option value="top">上方</option>
                        <option value="left">左侧</option>
                      </Select>
                    </label>
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={groupVerticalTabs}
                        disabled={tabs !== "left"}
                        onChange={(event) => setDeviceLayout({ groupVerticalTabs: event.currentTarget.checked })}
                      />
                      纵向标签按同目标分组
                    </label>
                  </div>
                  <div>
                    <Button
                      onClick={() =>
                        setDeviceLayout(
                          {
                            paneTools: deviceDefaults.paneTools,
                            paneToolOrder: deviceDefaults.paneToolOrder,
                            paneToolSize: deviceDefaults.paneToolSize,
                            paneToolsMovable: deviceDefaults.paneToolsMovable,
                          },
                          "已恢复工具栏默认布局。",
                        )
                      }
                    >
                      恢复工具栏默认布局
                    </Button>
                  </div>
                  <div role="status">{deviceNotice}</div>
                </div>
              </Dialog>
            )
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            splitting &&
            shown &&
            activePane && (
              <Dialog
                {...presentation}
                title="分割活动分栏"
                onClose={() => setSplitting(false)}
                actions={
                  <>
                    <Button onClick={() => setSplitting(false)}>取消</Button>
                    <Button
                      disabled={!canSplit}
                      onClick={() => {
                        setSplitting(false);
                        split("row");
                      }}
                    >
                      左右分割活动分栏
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!canSplit}
                      onClick={() => {
                        setSplitting(false);
                        split("column");
                      }}
                    >
                      上下分割活动分栏
                    </Button>
                  </>
                }
              >
                <label className="hu-field">
                  新分栏主机
                  <Select
                    value={remainingHosts.some(({ hostId }) => hostId === splitHost) ? splitHost : ""}
                    disabled={saving || activePane.phase === "reconnect"}
                    onChange={(event) => setSplitHost(event.currentTarget.value)}
                  >
                    <option value="">请选择主机</option>
                    {remainingHosts.map(({ hostId, name }) => (
                      <option key={hostId} value={hostId}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </label>
              </Dialog>
            )
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            renaming &&
            shown && (
              <Dialog
                {...presentation}
                title="重命名标签"
                onClose={() => setRenaming(undefined)}
                actions={
                  <Button type="submit" form={renameForm} disabled={!renaming.label.trim() || saving}>
                    保存名称
                  </Button>
                }
              >
                <form
                  id={renameForm}
                  method="post"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!renaming.label.trim() || saving) return;
                    setRenaming(undefined);
                    void apply({ action: "rename", paneId: renaming.id, label: renaming.label });
                  }}
                >
                  <label className="hu-field">
                    标签名称
                    <input
                      name="label"
                      value={renaming.label}
                      maxLength={100}
                      required
                      onChange={(event) => setRenaming({ ...renaming, label: event.currentTarget.value })}
                    />
                  </label>
                </form>
              </Dialog>
            )
          }
        </DialogPresence>
      </div>
    </section>
  );
}
