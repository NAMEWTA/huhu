import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { FolderOpen, Plus } from "lucide-react";
import { DialogPresence, Button, IconButton, Dialog, EmptyState, Field, TabStrip, stripTabId, type TerminalControl } from "@huhu/ui";
import { terminalToken, CapabilityError, createRequestId, host, useCapability, useEngine } from "@huhu/workbench";
import type { MachineTerminalView, TargetPaneTerminal } from "../shared/machines.js";
import { leaves, movePane, replacePane, sessionPlacement, type ManagedLaunchReceipt, type PaneDrop, type PaneLeaf, type SpaceLayout, type WorkspaceTarget, type WorkspaceView } from "../shared/workspace-layout.js";
import { emptyAgentSettings } from "../shared/index.js";
import type { Worktree } from "../engine/project-worktrees.js";
import { LaunchMenu, type LaunchFormSelection, type LaunchDestination, type LaunchOptions } from "./LaunchMenu.js";
import { CheckoutLaunch } from "./WorkspaceWorktrees.js";
import { SessionMarker } from "./SessionMarker.js";
import type { Activity } from "../shared/workbench-agents.js";
import { AgentIcon } from "./AgentIcon.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { readSpaceFocus, rememberSpaceFocus } from "./space-navigation.js";
import { useWorkspaceTabs } from "./WorkspaceTabs.js";
import { detachPane, locatePane, paneCheckout, resolveSavedFocus, workspaceTabLabel, type PaneContext } from "./pane-tools.js";
import { ScopedTerminal } from "./ScopedTerminal.js";
import { ParkedWorkspaceNotice } from "./ParkedWorkspaceNotice.js";
import { hasPane, WorkspaceCanvas, type WorkspaceSession } from "./WorkspaceCanvas.js";
import { describeCloseResults, WorkspaceCloseDialog, type ClosePreview, type CloseSelection } from "./WorkspaceCloseDialog.js";
import type { WorkspaceCloseResult } from "../engine/workspace-layout.js";

type Scope = { spaceId: string; spaceRevision: number };
export type TargetLaunchRequest = Scope & LaunchDestination & { baseVersion: number; id: string; provider: string; name?: string; template?: string; options: LaunchOptions };
type LaunchForm = LaunchDestination & { trigger: HTMLElement | null; baseVersion: number; spaceRevision: number; split: Extract<WorkspaceTarget, { kind: "leaf" }> | null; template?: string | undefined };
type CloseRequest = Scope & { baseVersion: number; selection: CloseSelection; controls: Record<string, string> };
type Closing = { input: CloseRequest; preview: ClosePreview };
type TerminalStatus = TargetPaneTerminal;
type TerminalInventory = { ready: boolean; terminals: TerminalStatus[] };
type ParkedTerminal = MachineTerminalView & { cwd?: string; generation: string };

function openLink(url: string) {
  const external = host()?.openExternal;
  if (external) void external(url).catch(() => undefined);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export function TargetWorkspaceCanvas({
  scope,
  view,
  onView,
  busy,
  beginWrite,
  onNotice,
  onOpenSettings,
  onReview,
  machine,
  spaceName,
  rootDirectory,
  worktrees,
  requestedLaunch,
  clearRequestedLaunch,
  launchButton,
  recoveries,
  onRecovery,
  connected,
  connectionName,
  requestedSession,
  onPaneFocus,
  onPaneContext,
  checkoutRoot,
  checkoutUnavailable,
  checkoutLanding,
  onOpenLink,
  onLaunchReadiness,
  activeSessions,
  activities,
}: {
  scope: Scope;
  view: WorkspaceView;
  onView(view: WorkspaceView): void;
  busy: boolean;
  beginWrite(): ((confirmed: boolean) => void) | undefined;
  onNotice(message: string | null): void;
  onOpenSettings(): void;
  onReview(): void;
  machine: string;
  spaceName: string;
  rootDirectory: string;
  worktrees?: readonly Worktree[] | undefined;
  requestedLaunch?: { name?: string } | undefined;
  clearRequestedLaunch(): void;
  launchButton: RefObject<HTMLButtonElement | null>;
  recoveries: TargetLaunchRequest[];
  onRecovery(input: TargetLaunchRequest, keep: boolean): void;
  connected: boolean;
  connectionName?: string | undefined;
  onPaneFocus?(sessionId: string): void;
  onPaneContext?(context: PaneContext | undefined): void;
  checkoutRoot?: string | undefined;
  checkoutUnavailable?: boolean;
  checkoutLanding?: Worktree | undefined;
  requestedSession?: { id: string; request: string; retainNavigationFocus?: boolean } | undefined;
  onOpenLink?(link: string): void;
  onLaunchReadiness(spaceId: string | undefined): void;
  activeSessions?: { count: number; open(): void };
  activities?: ReadonlyMap<string, Activity>;
}) {
  const engine = useEngine();
  const idBase = useId();
  const [restored] = useState(() => resolveSavedFocus(view.layout, readSpaceFocus(engine.vaultId, scope.spaceId)));
  const [tabId, setTab] = useState(restored?.tab);
  const [focus, setFocus] = useState<Record<string, string>>(() => (restored ? { [restored.tab]: restored.leaf } : {}));
  const [zoomByTab, setZoom] = useState<Record<string, string | null>>({});
  const [focusTarget, setFocusTarget] = useState<string>();
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  const [settled, setSettled] = useState<string[]>([]);
  const [launcher, setLauncher] = useState<LaunchForm>();
  const [moving, setMoving] = useState<{ tab: string; version: number; pane: PaneLeaf }>();
  const [terminals, setTerminals] = useState<Record<string, TerminalStatus>>({});
  const [parked, setParked] = useState<ParkedTerminal[]>([]);
  const [parkPreview, setParkPreview] = useState<ParkedTerminal>();
  const [controls, setControls] = useState<Record<string, TerminalControl | undefined>>({});
  const [closing, setClosing] = useState<Closing>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [rename, setRename] = useState<{ id: string; name: string }>();
  const trigger = useRef<HTMLElement | null>(null);
  const resolvedRequest = useRef<string | undefined>(undefined);
  const settledAttention = useRef(new Map<string, Map<string, string>>());
  const root = useRef<HTMLElement>(null);
  const { spaceId, spaceRevision } = scope;
  const templates = useCapability<{ name: string; description: string; error?: string }[]>("homecli.sessions.templates", scope, { enabled: !!launcher && connected });

  const waitingTabs = view.layout.tabs
    .filter(({ id, pane }) => {
      const baseline = settledAttention.current.get(id);
      return (
        settled.includes(id) &&
        leaves(pane).some(({ sessionId }) => {
          const attention = sessionId && terminals[sessionId]?.attention;
          return !!attention && typeof sessionId === "string" && baseline?.get(sessionId) !== attention;
        })
      );
    })
    .map(({ id }) => id);
  const settledTabs = settled.filter((id) => !waitingTabs.includes(id));
  const tabs = view.layout.tabs.filter(({ id }) => !settledTabs.includes(id));
  const tab = tabs.find(({ id }) => id === tabId) ?? tabs.find(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId !== null)) ?? tabs[0];
  const active = tab && (leaves(tab.pane).find(({ id }) => id === focus[tab.id]) ?? leaves(tab.pane)[0]);
  useEffect(() => {
    if (tab && active) rememberSpaceFocus(engine.vaultId, spaceId, { tab: tab.id, leaf: active.id, sessionId: active.sessionId });
  }, [engine.vaultId, spaceId, tab?.id, active?.id, active?.sessionId]);
  const terminal = parkPreview ? (parked.find(({ id }) => id === parkPreview.id) ?? parkPreview) : active?.sessionId ? terminals[active.sessionId] : undefined;
  const activeDirectory = terminal?.cwd;
  const activeGeneration = terminal?.generation;
  const activeSession = parkPreview?.id ?? active?.sessionId;
  const activeLeaf = parkPreview ? `preview:${parkPreview.id}` : active?.id;
  const paneChanged = useRef(onPaneContext);
  useLayoutEffect(() => {
    paneChanged.current = onPaneContext;
  }, [onPaneContext]);
  useLayoutEffect(() => {
    paneChanged.current?.(activeLeaf ? { leaf: activeLeaf, sessionId: activeSession ?? null, cwd: activeDirectory, generation: activeGeneration } : undefined);
  }, [activeLeaf, activeSession, activeDirectory, activeGeneration]);
  const requestedPane = requestedSession && locatePane(view.layout, requestedSession.id)?.leaf;
  const zoom = tab ? (zoomByTab[tab.id] ?? null) : null;
  const connectionKey = connected ? `${connectionName ?? machine}:${spaceRevision}` : null;
  const [verifiedKey, setVerifiedKey] = useState<string | null>(null);
  const [lastConnectionKey, rememberConnection] = useState(connectionKey);
  if (lastConnectionKey !== connectionKey) {
    rememberConnection(connectionKey);
    setVerifiedKey(null);
    setControls({});
    setParked([]);
  }
  const verified = connectionKey !== null && verifiedKey === connectionKey;
  const editable = view.writable && verified && !busy && !closing;
  const canLaunch = editable && !checkoutUnavailable;
  useLayoutEffect(() => {
    onLaunchReadiness(canLaunch ? spaceId : undefined);
    return () => onLaunchReadiness(undefined);
  }, [canLaunch, spaceId, onLaunchReadiness]);
  const parkedVerified = !!(parkPreview && verified && parked.some(({ id, generation }) => id === parkPreview.id && generation === parkPreview.generation));
  const version = view.version;
  const sessions: WorkspaceSession[] = [...new Set(view.layout.tabs.flatMap(({ pane }) => leaves(pane).flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))))]
    .map((id) => terminals[id] ?? { id, label: "原终端", address: "", machineId: null, connection: "unknown" as const })
    .map((item) => ({
      id: item.id,
      spaceId,
      provider: item.provider ?? "shell",
      name: item.label,
      terminalId: item.address || null,
      ...(item.cwd && { cwd: item.cwd }),
      state: item.connection === "ended" ? "exited" : item.connection === "invalid" ? "invalid" : verified && item.connection === "live" ? "running" : "unknown",
      error: item.connection === "invalid" ? "原进程已失效" : "待核对",
      ...(item.exitCode !== undefined && { exitCode: item.exitCode }),
    }));

  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    const refresh = async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await engine.call<TerminalInventory>("homecli.layout.terminals", { spaceId, spaceRevision }, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setTerminals((previous) => Object.fromEntries(result.terminals.map((row) => [row.id, row.connection === "unknown" ? { ...previous[row.id], ...row } : row])));
          setVerifiedKey(result.ready ? connectionKey : null);
          if (!result.ready) setControls({});
        }
      } catch {
        if (!controller.signal.aborted) {
          setVerifiedKey(null);
          setControls({});
        }
        // Keep the last verified view during a relay interruption.
      } finally {
        checking = false;
      }
    };
    void refresh();
    const timer = connectionKey !== null ? setInterval(() => void refresh(), 3000) : undefined;
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [connectionKey, engine, spaceId, spaceRevision, version]);

  useEffect(() => {
    if (!connectionKey) return;
    const controller = new AbortController();
    void engine
      .call<ParkedTerminal[]>("homecli.layout.parked", { spaceId, spaceRevision }, { signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) setParked(items);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [connectionKey, engine, spaceId, spaceRevision, view.version]);

  const focusPlacedPane = useCallback(() => {
    if (!focusTarget) return;
    const pane = root.current?.querySelector<HTMLElement>(`[data-pane-id="${CSS.escape(focusTarget)}"]:not([hidden])`);
    if (!pane || pane.closest("[inert], [hidden]")) return;
    if (pane.ownerDocument.querySelector("dialog[data-testid='launch-menu'][open]")) return;
    (pane.querySelector<HTMLElement>(".xterm-helper-textarea") ?? pane).focus({ preventScroll: true });
    if (pane.contains(pane.ownerDocument.activeElement)) setFocusTarget(undefined);
  }, [focusTarget]);
  useEffect(focusPlacedPane, [focusPlacedPane, view]);

  useEffect(() => {
    if (!waitingTabs.length) return;
    for (const id of waitingTabs) settledAttention.current.delete(id);
    setSettled((items) => items.filter((id) => !waitingTabs.includes(id)));
  }, [waitingTabs]);

  function select(id: string) {
    settledAttention.current.delete(id);
    setParkPreview(undefined);
    setSettled((items) => items.filter((item) => item !== id));
    setLauncher(undefined);
    setTab(id);
  }

  async function perform(work: () => Promise<void>) {
    const finish = beginWrite();
    if (!finish) return;
    let confirmed = false;
    setError(undefined);
    setNotice(undefined);
    onNotice(null);
    try {
      await work();
      confirmed = true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      try {
        onView(await engine.call<WorkspaceView>("homecli.layout.get", scope));
      } catch {
        /* Keep the last accepted layout. */
      }
    } finally {
      finish(confirmed);
    }
  }

  const versioned = { ...scope, baseVersion: view.version };
  const defaultTarget: WorkspaceTarget = tab && active && !active.sessionId ? { kind: "leaf", tab: tab.id, leaf: active.id } : { kind: "tab" };

  function focusTerminal(workspace: WorkspaceView, id: string) {
    onView(workspace);
    const location = locatePane(workspace.layout, id);
    if (!location) return;
    select(location.tab);
    setFocus((items) => ({ ...items, [location.tab]: location.leaf }));
    setFocusTarget(location.leaf);
  }

  useEffect(() => {
    if (!requestedSession || resolvedRequest.current === requestedSession.request) return;
    const location = locatePane(view.layout, requestedSession.id);
    if (location) {
      resolvedRequest.current = requestedSession.request;
      select(location.tab);
      setZoom((items) => (items[location.tab] && items[location.tab] !== location.leaf ? { ...items, [location.tab]: null } : items));
      setFocus((items) => ({ ...items, [location.tab]: location.leaf }));
      setFocusTarget(location.leaf);
    } else {
      const terminal = parked.find(({ id }) => id === requestedSession.id);
      if (terminal) {
        resolvedRequest.current = requestedSession.request;
        setParkPreview(terminal);
      }
    }
  }, [requestedSession, parked, view.layout]);

  function chooseLaunch(target: WorkspaceTarget, trigger: HTMLElement | null, template?: string) {
    if (checkoutUnavailable || !editable) return;
    const split = target.kind === "leaf" && target.direction ? target : tab && active?.sessionId ? { kind: "leaf" as const, tab: tab.id, leaf: active.id } : null;
    const pane = target.kind === "leaf" && tab?.id === target.tab ? leaves(tab.pane).find(({ id }) => id === target.leaf) : undefined;
    const cwd = pane?.sessionId ? terminals[pane.sessionId]?.cwd : undefined;
    const selected = cwd ? paneCheckout(rootDirectory, cwd, worktrees) : undefined;
    if (selected?.unavailable || (pane?.sessionId && !cwd)) {
      setError("原分栏的工作树目录待核对");
      return;
    }
    setLauncher({ trigger, target, baseVersion: view.version, spaceRevision, split, checkoutRoot: selected ? selected.checkoutRoot : checkoutRoot, template });
  }

  useEffect(() => {
    if (!requestedLaunch || !canLaunch) return;
    if (!requestedLaunch.name) setParkPreview(undefined);
    chooseLaunch({ kind: "tab" }, requestedLaunch.name ? null : launchButton.current, requestedLaunch.name);
    clearRequestedLaunch();
  }, [requestedLaunch, canLaunch]);

  function submit({ provider, target, checkoutRoot, options: { name, template, ...options } }: LaunchFormSelection) {
    if (!launcher || busy) return;
    launch({ spaceId, spaceRevision: launcher.spaceRevision, baseVersion: launcher.baseVersion, target, checkoutRoot, provider, options, id: `hc-terminal-${createRequestId()}`, ...(name && { name }), ...(template && { template }) });
  }

  function launch(request: TargetLaunchRequest) {
    if (!editable) return;
    void perform(async () => {
      setLauncher(undefined);
      onRecovery(request, true);
      const { id } = request;
      try {
        const result = await engine.call<{ terminal: MachineTerminalView; receipt: ManagedLaunchReceipt; workspace: WorkspaceView; live: boolean }>("homecli.workspaces.launch", request, { write: true });
        onRecovery(request, false);
        const terminal = { ...result.terminal, cwd: result.receipt.checkoutRoot, generation: result.receipt.processGeneration, provider: request.provider };
        setTerminals((items) => ({ ...items, [id]: { ...terminal, connection: result.live ? "live" : "ended" } }));
        focusTerminal(result.workspace, id);
        if (!sessionPlacement(result.workspace.layout, id)) {
          setNotice(result.live ? `原终端 ${result.receipt.address} 已核对。可将它保留到工作区。` : `原终端 ${result.receipt.address} 已退出。`);
          if (result.live) {
            setParked((items) => [...items.filter((item) => item.id !== id), terminal]);
            setParkPreview(terminal);
          }
        }
      } catch (error) {
        if (error instanceof CapabilityError && error.code !== "RUN_UNKNOWN" && error.code !== "INTERNAL") onRecovery(request, false);
        throw error;
      }
    });
  }

  function save(layout: SpaceLayout, baseVersion = view.version, after?: () => void) {
    void perform(async () => {
      onView(await engine.call<WorkspaceView>("homecli.layout.save", { ...scope, baseVersion, layout }, { write: true }));
      after?.();
    });
  }

  function move(source: { tab: string; pane: PaneLeaf; version: number }, leaf: string, direction: PaneDrop) {
    setMoving(undefined);
    if (!tab || source.version !== view.version) return;
    const target = { tab: tab.id, leaf };
    const changed = movePane(view.layout, { tab: source.tab, leaf: source.pane.id }, target, direction, `split-${createRequestId()}`);
    if (changed !== view.layout) save(changed, source.version, () => setFocus((items) => ({ ...items, [target.tab]: source.pane.id })));
  }

  function paneAction(id: string, operation: { kind: "interrupt" } | { kind: "rename"; name: string }) {
    const controlId = controls[id]?.id;
    if (!controlId) return;
    void perform(async () => {
      await engine.call("homecli.layout.paneAction", { ...scope, sessionId: id, controlId, operation }, { write: true });
      if (operation.kind === "interrupt") onNotice("已向原进程发送中断。");
      const result = await engine.call<TerminalInventory>("homecli.layout.terminals", scope);
      setTerminals((previous) => Object.fromEntries(result.terminals.map((row) => [row.id, row.connection === "unknown" ? { ...previous[row.id], ...row } : row])));
      setVerifiedKey(result.ready ? connectionKey : null);
      if (!result.ready) setControls({});
    });
  }

  function rememberControl(id: string, control: TerminalControl | undefined) {
    setControls((previous) => (previous[id]?.id === control?.id && previous[id]?.canInput === control?.canInput ? previous : { ...previous, [id]: control }));
  }

  async function applyClose(input: CloseRequest, terminate: boolean, confirmation?: string) {
    const { results, ...saved } = await engine.call<WorkspaceCloseResult>("homecli.layout.close", { ...input, terminate, ...(confirmation && { confirmation }) }, { write: true });
    onView(saved);
    onNotice(terminate ? describeCloseResults(results) || "已收起视图，保留受保护的终端。" : "已收起视图，原终端可从「全部会话」接回。");
  }

  function requestClose(selection: CloseSelection, from?: HTMLElement | null) {
    if (!editable) return false;
    trigger.current = from ?? trigger.current ?? (document.activeElement as HTMLElement | null);
    const controlIds = Object.fromEntries(Object.entries(controls).flatMap(([id, lease]) => (lease?.canInput ? [[id, lease.id]] : [])));
    const input = { ...versioned, selection, controls: controlIds };
    void perform(async () => {
      const preview = await engine.call<ClosePreview>("homecli.layout.closePreview", input);
      if (selection.kind === "pane" || preview.terminals.some(({ state }) => state !== "ended")) setClosing({ input, preview });
      else await applyClose(input, false);
    });
    return false;
  }

  function park(leaf: string) {
    if (!tab) return;
    const sessionId = leaves(tab.pane).find(({ id }) => id === leaf)?.sessionId;
    if (!sessionId) return;
    const controlId = controls[sessionId]?.id;
    if (!controlId) return;
    void perform(async () => {
      onView(await engine.call<WorkspaceView>("homecli.layout.place", { ...versioned, sessionId, controlId, position: { kind: "park", tab: tab.id, leaf } }, { write: true }));
      setNotice("原终端已收起，进程继续运行。");
    });
  }

  function keep() {
    if (!parkPreview || !parkedVerified || !editable) return;
    const controlId = controls[parkPreview.id]?.id;
    if (!controlId) return;
    const sessionId = parkPreview.id;
    void perform(async () =>
      focusTerminal(
        await engine.call<WorkspaceView>(
          "homecli.layout.place",
          {
            ...versioned,
            sessionId,
            controlId,
            position: { kind: "keep", target: defaultTarget, placementId: createRequestId() },
          },
          { write: true },
        ),
        sessionId,
      ),
    );
  }

  const tabTools = useWorkspaceTabs(JSON.stringify([engine.vaultId, spaceId, spaceRevision]), view.layout, editable && !moving, (layout) => save(layout));
  function title({ pane, id }: SpaceLayout["tabs"][number]) {
    const selected = leaves(pane).find((item) => item.id === focus[id]);
    return tabTools.name(id) ?? workspaceTabLabel(pane, (id) => terminals[id]?.label ?? "目标终端", selected?.sessionId);
  }

  if (tab && !visited.has(tab.id)) setVisited(new Set([...visited, tab.id]));
  const cached = view.layout.tabs.filter(({ id }) => id !== tab?.id && visited.has(id)).flatMap(({ pane }) => leaves(pane));
  if (moving && !cached.some(({ id }) => id === moving.pane.id)) cached.push(moving.pane);
  const activePane = tab;
  return (
    <section ref={root} className="homecli-target-canvas" aria-label="目标终端画布">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!busy &&
        recoveries.map((recovery) => (
          <div key={recovery.id} className="hu-callout" data-testid="workspace-launch-recovery">
            <p role="status">
              启动结果待核对 · {recovery.name ?? recovery.template ?? recovery.provider} · {recovery.checkoutRoot ?? rootDirectory}
            </p>
            <Button disabled={!editable} onClick={() => launch(recovery)}>
              核对原启动
            </Button>
          </div>
        ))}
      <div
        className="homecli-tabs"
        {...tabTools.gestures}
        hidden={!tabs.some(({ pane }) => hasPane(pane)) && !settledTabs.some((id) => view.layout.tabs.some((item) => item.id === id))}
        onContextMenuCapture={(event) => {
          trigger.current = (event.target as HTMLElement).closest("[data-strip-tab]");
        }}
        onPointerDownCapture={(event) => {
          const close = (event.target as HTMLElement).closest(".hu-tabstrip-close");
          if (close) trigger.current = close.parentElement?.querySelector("[data-strip-tab]") ?? null;
        }}
        onKeyDownCapture={(event) => {
          trigger.current = (event.target as HTMLElement).closest("[data-strip-tab]");
        }}
      >
        <TabStrip
          idBase={idBase}
          label="目标工作区标签"
          appearance="framed"
          testId="homecli-workspace-tabstrip"
          tabs={tabs
            .filter(({ pane }) => hasPane(pane))
            .map((item) => ({
              id: item.id,
              label: title(item),
              icon: <AgentIcon id={sessions.find(({ id }) => id === leaves(item.pane)[0]?.sessionId)?.provider ?? "shell"} size={14} />,
            }))}
          activeId={parkPreview || !tab || !hasPane(tab.pane) ? null : tab.id}
          onActivate={select}
          {...(editable && !moving && { onClose: (ids: readonly string[]) => requestClose({ kind: "tabs", ids: [...ids] }) })}
          extraActions={(item) => [
            ...tabTools.actions(item.id),
            {
              label: "收起标签",
              run: () => {
                const pane = view.layout.tabs.find(({ id }) => id === item.id)?.pane;
                const attention = new Map<string, string>();
                if (pane)
                  for (const leaf of leaves(pane)) {
                    const id = leaf.sessionId;
                    const state = id && terminals[id]?.attention;
                    if (id && state) attention.set(id, state);
                  }
                settledAttention.current.set(item.id, attention);
                setSettled((items) => [...items, item.id]);
              },
            },
          ]}
          actions={
            <>
              <IconButton icon={Plus} label="新建目标工作区标签" disabled={!editable || checkoutUnavailable} onClick={(event) => chooseLaunch({ kind: "tab" }, event.currentTarget)} />
              {settledTabs.some((id) => view.layout.tabs.some((item) => item.id === id)) && (
                <WorkbenchMenu label={`已收起 ${settledTabs.length} 个标签`}>
                  {(close) =>
                    view.layout.tabs
                      .filter(({ id }) => settledTabs.includes(id))
                      .map((item) => (
                        <Button
                          role="menuitem"
                          tabIndex={-1}
                          variant="ghost"
                          key={item.id}
                          onClick={() => {
                            close();
                            select(item.id);
                          }}
                        >
                          {title(item)}
                        </Button>
                      ))
                  }
                </WorkbenchMenu>
              )}
            </>
          }
        />
      </div>
      {tabTools.dialog}
      {checkoutLanding && (
        <CheckoutLaunch
          worktree={checkoutLanding}
          compact={Boolean(parkPreview || (activePane && hasPane(activePane.pane)))}
          disabled={!editable}
          unavailable={checkoutUnavailable}
          onLaunch={(trigger) => chooseLaunch({ kind: "tab" }, trigger)}
        />
      )}
      <DialogPresence afterClose={focusPlacedPane}>
        {(presentation) =>
          launcher ? (
            <LaunchMenu
              presentation={presentation}
              trigger={launcher.trigger}
              machine={machine}
              space={spaceName}
              root={rootDirectory}
              destination={launcher}
              split={launcher.split}
              worktrees={worktrees}
              templates={templates.data}
              templateError={templates.error?.message}
              preferredTemplate={launcher.template}
              remoteScope={{ spaceId, spaceRevision: launcher.spaceRevision }}
              settings={emptyAgentSettings()}
              onLaunch={submit}
              onOpenSettings={() => {
                setLauncher(undefined);
                onOpenSettings();
              }}
              onClose={() => setLauncher(undefined)}
            />
          ) : null
        }
      </DialogPresence>
      {parkPreview && (
        <div className="homecli-target-terminal" aria-label={parkPreview.label}>
          <div className="row">
            <Button onClick={() => setParkPreview(undefined)}>关闭预览</Button>
            <Button disabled={!parkedVerified || !editable || !controls[parkPreview.id]?.canInput} onClick={keep}>
              保留到工作区
            </Button>
          </div>
          <ScopedTerminal
            workspace={{ id: spaceId, revision: spaceRevision }}
            baseUrl={engine.endpoint.baseUrl}
            token={terminalToken(engine.endpoint)}
            sessionId={parkPreview.id}
            paused={!parkedVerified}
            ariaLabel={parkPreview.label}
            scrollbackSearch
            onOpenLink={onOpenLink ?? openLink}
            onTerminalControl={(control) => rememberControl(parkPreview.id, control)}
          />
        </div>
      )}
      {activePane && hasPane(activePane.pane) && !parkPreview ? (
        <div className="homecli-workspace-panel" id={`${idBase}-panel`} role="tabpanel" aria-labelledby={stripTabId(idBase, activePane.id)} hidden={!!parkPreview || !tab}>
          <WorkspaceCanvas
            workspace={{ id: spaceId, revision: spaceRevision }}
            pane={activePane.pane}
            remote
            visible={!!tab && !parkPreview}
            active={active?.id ?? null}
            terminalFocus={requestedSession && requestedPane && !requestedSession.retainNavigationFocus ? { leaf: requestedPane, request: requestedSession.request } : undefined}
            zoom={leaves(activePane.pane).some(({ id }) => id === zoom) ? zoom : null}
            cached={cached}
            retained={moving?.pane ?? null}
            sessions={sessions}
            worktrees={worktrees}
            endpoint={engine.endpoint}
            editable={editable}
            launchable={editable}
            showReview={false}
            onFocus={(leaf, sessionId) => {
              if (sessionId) onPaneFocus?.(sessionId);
              if (tab) setFocus((items) => (items[tab.id] === leaf ? items : { ...items, [tab.id]: leaf }));
            }}
            onRequest={(trigger, leaf, direction) => {
              if (!tab) return;
              if (moving && direction) move(moving, leaf, direction);
              else chooseLaunch({ kind: "leaf", tab: tab.id, leaf, ...(direction && { direction }) }, trigger);
            }}
            onMoveStart={(pane) => {
              if (tab) setMoving({ tab: tab.id, pane, version: view.version });
            }}
            onDetach={(leaf) => {
              const id = createRequestId();
              const layout = detachPane(view.layout, moving?.tab ?? tab?.id ?? "", leaf, id);
              setMoving(undefined);
              if (!layout || !editable || (moving && moving.version !== view.version)) return;
              save(layout, view.version, () => {
                select(id);
                setFocusTarget(leaf.id);
              });
            }}
            onMoveDrop={(leaf, direction) => {
              if (moving) move(moving, leaf, direction);
            }}
            onHoverTab={(id) => {
              if (moving && tab?.id !== id) select(id);
            }}
            onMoveCancel={() => {
              if (moving) {
                select(moving.tab);
                setFocusTarget(moving.pane.id);
              }
              setMoving(undefined);
            }}
            onSwap={(source, target) => {
              if (!tab) return;
              const pane = leaves(tab.pane).find(({ id }) => id === source);
              if (pane) move({ tab: tab.id, pane, version: view.version }, target, "center");
            }}
            onResize={(divider, ratio) => {
              if (tab) save({ tabs: view.layout.tabs.map((item) => (item.id === tab.id ? { ...item, pane: replacePane(item.pane, divider, (part) => (part.kind === "split" ? { ...part, ratio } : part)) } : item)) });
            }}
            onZoom={(id) => {
              if (tab) setZoom((items) => ({ ...items, [tab.id]: zoom === id ? null : id }));
            }}
            onClose={(leaf) => {
              if (tab && editable) void perform(() => applyClose({ ...versioned, selection: { kind: "pane", tab: tab.id, leaf }, controls: {} }, false));
            }}
            onTerminate={(leaf, from) => {
              if (tab) requestClose({ kind: "pane", tab: tab.id, leaf }, from);
            }}
            onPark={park}
            onOpenLink={onOpenLink ?? openLink}
            canControl={(id) => {
              const leaf = leaves(activePane.pane).find((item) => item.id === id);
              return !!(leaf?.sessionId && controls[leaf.sessionId]?.canInput);
            }}
            onTerminalLost={(id) => {
              rememberControl(id, undefined);
              setTerminals((items) => (items[id] ? { ...items, [id]: { ...items[id], connection: "unknown" } } : items));
            }}
            onTerminalControl={(id, control) => {
              const leaf = [...leaves(activePane.pane), ...cached].find((item) => item.id === id);
              if (leaf?.sessionId) rememberControl(leaf.sessionId, control);
            }}
            onInterrupt={(id) => paneAction(id, { kind: "interrupt" })}
            onReview={onReview}
            onRename={(id) => setRename({ id, name: terminals[id]?.label ?? "" })}
            status={(session) => {
              if (session.state === "invalid") return <SessionMarker activity="ended" label="原进程已失效" text />;
              if (session.state === "exited") return <SessionMarker activity="ended" text />;
              if (session.state !== "running") return <SessionMarker activity="unknown" text />;
              const attention = terminals[session.id]?.attention;
              const activity = activities?.get(session.id) ?? (attention?.startsWith("blocked:") ? "action" : attention?.startsWith("done:") ? "done" : "running");
              return <SessionMarker activity={activity} text />;
            }}
          />
        </div>
      ) : !parkPreview && !checkoutLanding ? (
        <div className="homecli-workspace-empty">
          {activeSessions || settledTabs.length ? (
            <ParkedWorkspaceNotice {...(activeSessions && { count: activeSessions.count, onOpen: activeSessions.open })} disabled={!connected} />
          ) : (
            <EmptyState
              icon={FolderOpen}
              title="这个 Space 还没有终端"
              hint="Space 已保存。可以在这个目录启动 Agent CLI 或 Shell。"
              action={
                <Button icon={Plus} disabled={!editable || checkoutUnavailable} onClick={(event) => chooseLaunch({ kind: "tab" }, event.currentTarget)}>
                  启动第一个会话
                </Button>
              }
            />
          )}
        </div>
      ) : null}
      <DialogPresence>
        {(presentation) =>
          rename ? (
            <Dialog
              {...presentation}
              title="重命名分栏"
              onClose={() => setRename(undefined)}
              actions={
                <Button
                  variant="primary"
                  disabled={!rename.name.trim()}
                  onClick={() => {
                    paneAction(rename.id, { kind: "rename", name: rename.name.trim() });
                    setRename(undefined);
                  }}
                >
                  保存
                </Button>
              }
            >
              <Field label="分栏名称">
                <input aria-label="分栏名称" value={rename.name} onChange={(event) => setRename({ ...rename, name: event.currentTarget.value })} />
              </Field>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          closing && (
            <WorkspaceCloseDialog
              presentation={presentation}
              kind={closing.input.selection.kind}
              preview={closing.preview}
              sessions={sessions}
              busy={busy}
              trigger={trigger}
              onCancel={() => setClosing(undefined)}
              onConfirm={(terminate) =>
                void perform(async () => {
                  try {
                    await applyClose(closing.input, terminate, closing.preview.confirmation);
                  } finally {
                    setClosing(undefined);
                  }
                })
              }
            />
          )
        }
      </DialogPresence>
    </section>
  );
}
