import { LaunchMenu, type LaunchOptions } from "./LaunchMenu.js";
import type { PlanSummary } from "@huhu/contracts";
import { Badge, Button, Dialog, EmptyState, Field, IconButton, TabStrip, TerminalView, stripTabId, type StripTab, type TerminalControl } from "@huhu/ui";
import { Archive, ChevronDown, ChevronRight, Folder, FolderOpen, History, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  AutomationPlanLink,
  CapabilityError,
  createRequestId,
  host,
  onOpenAgentSessionRequest,
  queryKey,
  registerExitParticipant,
  useCapability,
  useEngine,
  useModuleIcons,
  useQueryClient,
  type ExitRequest,
  type ModuleProps,
} from "@huhu/workbench";
import { emptyAgentSettings, type AgentSettingsFile } from "../shared/index.js";
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { HistoryPanel, type HistoryAction, type HistorySelection } from "./history/HistoryPanel.js";
import { ReviewPanel } from "./ReviewPanel.js";
import { HcRuntimeStatus } from "./HcRuntimeStatus.js";
import { HcMachinesDialog } from "./HcMachinesDialog.js";
import { ProtectedLaunchDialog } from "./ProtectedLaunchDialog.js";
import { SpaceDirectoryNotice } from "./SpaceDirectoryNotice.js";
import { WorkspaceFilesDialog } from "./WorkspaceFilesDialog.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { WorkspaceCanvas, type WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import { WorkspaceCloseDialog, type CloseSelection, type ClosePreview } from "./WorkspaceCloseDialog.js";
import {
  leaves,
  movePane,
  moveTab,
  replacePane,
  sessionPlacement,
  type PaneDrop,
  type PaneLeaf,
  type SpaceLayout,
  type WorkspaceLaunchView,
  type WorkspaceTarget,
  type WorkspaceView,
} from "../shared/workspace-layout.js";
import { AgentIcon } from "./AgentIcon.js";
import { t } from "./i18n.js";

interface Detected {
  id: string;
  displayName: string;
  installed: boolean;
}

interface LaunchIntent {
  space: Space;
  view: WorkspaceView;
  target: WorkspaceTarget;
  navigation: number;
  id: string;
  trigger?: HTMLButtonElement;
}
type ViewSelection = { tab: string; leaf: string; zoom: string | null };
type HistoryLocation = { spaceId: string; sessionId: string; terminalId: string; tab: string; leaf: string };
type LaunchParameters = LaunchOptions & { history?: HistorySelection & { action: HistoryAction } };

type LaunchRecovery = {
  intent: Omit<LaunchIntent, "trigger">;
  provider: string;
  options: LaunchParameters;
  outcome: "unknown" | "not-created";
};

type CloseRequest = { spaceId: string; baseVersion: number; selection: CloseSelection; controls: Record<string, string>; observers: string[] };
type CloseDialog = { request: CloseRequest; preview: ClosePreview; navigation: number; settle(result: boolean): void };

function openTerminalLink(url: string) {
  const external = host()?.openExternal;
  if (external) void external(url).catch(() => undefined);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export function AgentCliModule({ onNavigate, registerLeaveGuard, active: workspaceActive = true }: ModuleProps) {
  const engine = useEngine();
  const modules = useModuleIcons();
  const qc = useQueryClient();
  const spaces = useCapability<Space[]>("agent.spaces.list", {});
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [collapsedSpaces, setCollapsedSpaces] = useState<ReadonlySet<string>>(() => new Set());
  const treeId = useId();
  const tabsId = useId();
  const closeTrigger = useRef<HTMLElement | null>(null);
  const closeWaiting = useRef(false);
  const closeResolution = useRef<((result: boolean) => void) | null>(null);
  const focusByTab = useRef(new Map<string, ViewSelection>());
  const [recentTabs, setRecentTabs] = useState<string[]>([]);
  const [settledTabs, setSettledTabs] = useState<ReadonlySet<string>>(() => new Set());
  const settledSignals = useRef(new Map<string, Map<string, number>>());
  const [hiddenSpaces, setHiddenSpaces] = useState<ReadonlySet<string>>(() => new Set());
  const [requestedSession, setRequestedSession] = useState<{ spaceId: string; sessionId: string; exact?: HistoryLocation } | null>(null);
  const [menu, setMenu] = useState<LaunchIntent | null>(null);
  const [environmentIntent, setEnvironmentIntent] = useState<LaunchIntent | null>(null);
  const [recoveries, setRecoveries] = useState<Record<string, LaunchRecovery | null>>({});
  const [selections, setSelections] = useState<Record<string, ViewSelection | null>>({});
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const [closing, setClosing] = useState<CloseDialog | null>(null);
  const [moveSource, setMoveSource] = useState<{ spaceId: string; tab: string; leaf: PaneLeaf; version: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const writeReceipt = useRef<Promise<boolean> | null>(null);
  const navigation = useRef(0);
  const [spaceForm, setSpaceForm] = useState<{ id?: string; revision?: number; name: string; folder: string } | null>(null);
  const [spaceDelete, setSpaceDelete] = useState<Space | null>(null);
  const [spaceError, setSpaceError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(true); // 原型：会话历史在桌面宽度下常驻右侧
  const [showFiles, setShowFiles] = useState(false);
  const [filesDestination, setFilesDestination] = useState<Space | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [terminalControls, setTerminalControls] = useState(() => new Map<string, TerminalControl>());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const availableSpaces = spaces.data ?? [];
  const visibleSpaces = availableSpaces.filter(({ id }) => !hiddenSpaces.has(id));
  const space = visibleSpaces.find((s) => s.id === spaceId) ?? visibleSpaces[0] ?? null;
  const boundSpace = spaceCanLaunch(space);
  const sessions = useCapability<Session[]>("agent.sessions.list", {}, { enabled: Boolean(space) });
  const workspace = useCapability<WorkspaceView>("agent.workspace.get", { spaceId: space?.id }, { enabled: Boolean(space) });
  const detected = useCapability<Detected[]>("agent.catalog.detect", {});
  const agentSettings = useCapability<{ settings: AgentSettingsFile }>("agent.settings.get", {});
  const core = useCapability<{ state: string; version: string | null }>("agent.core.status", {});
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("agent.") });
  useEffect(() => {
    if (showFiles || !filesDestination) return;
    ++navigation.current;
    setSpaceId(filesDestination.id);
    setActive(null);
    setMoveSource(null);
    setFilesDestination(null);
    void qc.invalidateQueries({ predicate: (query) => query.queryKey[0] === engine.vaultId && String(query.queryKey[1]).startsWith("agent.") });
  }, [engine.vaultId, filesDestination, qc, showFiles]);
  const view = workspace.data;
  const recovery = space ? recoveries[space.id] : null;
  const inSpace = space ? selections[space.id] : null;
  const tabOrder = view?.layout.tabs ?? [];
  const visibleTabs = tabOrder.filter(({ id }) => !settledTabs.has(id));
  const tab = visibleTabs.find(({ id }) => id === inSpace?.tab) ?? visibleTabs.find(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId !== null)) ?? visibleTabs[0];
  const openLeaves = tab ? leaves(tab.pane) : [];
  const remembered = tab?.id === inSpace?.tab ? inSpace : tab && focusByTab.current.get(tab.id);
  const currentLeaf = openLeaves.find(({ id }) => id === remembered?.leaf) ?? openLeaves[0];
  const currentPaneTarget: WorkspaceTarget | null = tab && currentLeaf ? { kind: "leaf", tab: tab.id, leaf: currentLeaf.id, ...(currentLeaf.sessionId && { direction: "right" }) } : null;
  const moving = moveSource?.spaceId === space?.id ? moveSource : null;
  const zoom = openLeaves.find(({ id }) => id === remembered?.zoom)?.id ?? null;
  const editable = Boolean(view?.writable && !busy && !workspace.isFetching && !workspace.isError);
  useEffect(() => {
    if (tab) setRecentTabs((prior) => [tab.id, ...prior.filter((id) => id !== tab.id)].slice(0, 3));
  }, [tab?.id]);
  const cached = recentTabs.filter((id) => id !== tab?.id).flatMap((id) => {
    const previous = tabOrder.find((entry) => entry.id === id);
    return previous ? leaves(previous.pane) : [];
  }).slice(0, 8);

  useEffect(() => {
    const check = (request: ExitRequest) => {
      if (request.signal.aborted) return false;
      const pending = writeReceipt.current;
      return pending ? request.waitForUser(pending) : true;
    };
    const exit = registerExitParticipant(check);
    const leave = registerLeaveGuard?.(check);
    return () => {
      leave?.();
      exit();
    };
  }, [registerLeaveGuard]);

  useEffect(() => {
    if (!moving) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || writeReceipt.current) return;
      event.preventDefault();
      setMoveSource(null);
      setSelections((previous) => ({ ...previous, [moving.spaceId]: { tab: moving.tab, leaf: moving.leaf.id, zoom: null } }));
      setActive(moving.leaf.sessionId);
      setFocusTarget(moving.leaf.id);
    };
    const onBlur = () => cancelMove();
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("blur", onBlur);
    };
  }, [moving]);

  useLayoutEffect(() => {
    if (!focusTarget || !workspaceActive) return;
    const pane = document.querySelector<HTMLElement>(`[data-pane-id="${CSS.escape(focusTarget)}"]`);
    if (pane && !pane.hidden) {
      (pane.querySelector<HTMLElement>(".xterm-helper-textarea") ?? pane).focus();
      setFocusTarget(null);
    }
  }, [focusTarget, tab, workspaceActive]);

  const dismissMenu = (restore = true) => {
    setMenu(null);
    if (restore && menu?.trigger?.isConnected) menu.trigger.focus();
  };

  useEffect(
    () =>
      onOpenAgentSessionRequest((request) => {
        if (request.vaultId !== engine.vaultId) return;
        ++navigation.current;
        setRequestedSession(request);
        setSpaceId(request.spaceId);
        setMenu(null);
        setMoveSource(null);
        setError(null);
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && ["agent.sessions.list", "agent.workspace.get"].includes(String(q.queryKey[1])) });
      }),
    [engine.vaultId, qc],
  );

  useEffect(() => {
    if (!requestedSession || spaces.isFetching || !spaces.data) return;
    if (!spaces.data.some(({ id }) => id === requestedSession.spaceId)) {
      setError("原会话的工作区已不可用");
      setRequestedSession(null);
      return;
    }
    if (space?.id !== requestedSession.spaceId || sessions.isFetching || workspace.isFetching || !sessions.isSuccess || !workspace.isSuccess) return;
    const session = sessions.data?.find(({ id, spaceId }) => id === requestedSession.sessionId && spaceId === requestedSession.spaceId);
    const exact = requestedSession.exact;
    if (exact) {
      const placement = view && sessionPlacement(view.layout, exact.sessionId);
      if (session?.state === "running" && session.terminalId === exact.terminalId && placement?.tab === exact.tab && placement.leaf === exact.leaf) {
        setActive(exact.sessionId);
        setSelections((previous) => ({ ...previous, [exact.spaceId]: { tab: exact.tab, leaf: exact.leaf, zoom: null } }));
        setFocusTarget(exact.leaf);
      } else setError("原会话的分栏已变化，请从历史重新查询");
    } else if (!session) setError("未找到原会话。可以重连后从任务重试定位。");
    else {
      setActive(session.id);
      const placement = view && sessionPlacement(view.layout, session.id);
      if (placement) {
        setSelections((previous) => ({ ...previous, [space.id]: { ...placement, zoom: null } }));
        setFocusTarget(placement.leaf);
      }
    }
    setRequestedSession(null);
  }, [requestedSession, spaces.data, spaces.isFetching, space?.id, sessions.data, sessions.isSuccess, sessions.isFetching, view, workspace.isSuccess, workspace.isFetching]);

  function beginWrite() {
    let settle!: (confirmed: boolean) => void;
    writeReceipt.current = new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    setBusy(true);
    return (confirmed: boolean) => {
      writeReceipt.current = null;
      setBusy(false);
      settle(confirmed);
    };
  }

  async function rememberWorkspace(saved: WorkspaceView) {
    const key = queryKey(engine.vaultId, "agent.workspace.get", { spaceId: saved.spaceId });
    await qc.cancelQueries({ queryKey: key, exact: true });
    qc.setQueryData<WorkspaceView>(key, (previous) => (previous && previous.version > saved.version ? previous : saved));
    void qc.invalidateQueries({ queryKey: key, exact: true });
  }

  function startTarget(target: WorkspaceTarget, event?: MouseEvent<HTMLButtonElement>): LaunchIntent | null {
    if (!space || !boundSpace || !view || !editable || writeReceipt.current) return null;
    const intent: LaunchIntent = { space, view, target, navigation: navigation.current, id: createRequestId() };
    return event ? { ...intent, trigger: event.currentTarget } : intent;
  }

  async function launch(intent: LaunchIntent, provider: string, options: LaunchParameters = {}) {
    if (writeReceipt.current) return;
    const { space, target, id } = intent;
    const stay = () => navigation.current === intent.navigation;
    const finish = beginWrite();
    let confirmed = false;
    setMenu(null);
    setError(null);
    try {
      const { history, ...settings } = options;
      const capability = history ? "agent.history.workspaceLaunch" : settings.environment ? "agent.workspace.launchProtected" : "agent.workspace.launch";
      const result = await engine.call<WorkspaceLaunchView>(capability, { spaceId: space.id, spaceRevision: space.revision, baseVersion: intent.view.version, requestId: id, target, provider, ...settings, ...history }, { write: true });
      setRecoveries((previous) => (previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous));
      await rememberWorkspace(result.workspace);
      confirmed = result.placement !== null;
      if (stay()) {
        setActive(result.sessionId);
        if (result.placement) {
          const { tab, leaf } = result.placement;
          setSelections((previous) => ({ ...previous, [space.id]: { tab, leaf, zoom: null } }));
          setFocusTarget(leaf);
        } else setError("会话已启动，原分栏暂时无法使用。可从当前 Space 的 Agents 列表继续。");
      }
    } catch (e) {
      const outcome = e instanceof CapabilityError ? (e.code === "RUN_UNKNOWN" || e.code === "INTERNAL" ? "unknown" : e.details?.["reason"] === "confirmed_not_created" ? "not-created" : null) : "unknown";
      if (outcome) {
        setRecoveries((previous) => ({
          ...previous,
          [space.id]: { intent: { space, target, id, view: intent.view, navigation: intent.navigation }, provider, options, outcome },
        }));
      } else {
        setRecoveries((previous) => (previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous));
      }
      if (stay()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      finish(confirmed);
      void refresh();
    }
  }

  function planHistory(selection: HistorySelection, action: HistoryAction) {
    const newTab = startTarget({ kind: "tab" });
    const current = currentPaneTarget && startTarget(currentPaneTarget);
    if (!newTab) return null;
    const options = { history: { ...selection, action } };
    return {
      tab: () => launch(newTab, selection.provider, options),
      ...(current && { pane: () => launch(current, selection.provider, options) }),
      paneLabel: currentLeaf?.sessionId ? "在当前分栏右侧打开" : "在当前空分栏打开",
    };
  }

  async function locateHistory(selection: HistorySelection) {
    if (!space) return;
    const startedAt = navigation.current;
    const result = await engine.call<HistoryLocation>("agent.history.locate", { spaceId: space.id, ...selection });
    if (navigation.current !== startedAt) return;
    ++navigation.current;
    setRequestedSession({ spaceId: result.spaceId, sessionId: result.sessionId, exact: result });
    setSpaceId(result.spaceId);
    setShowHistory(false);
    setMenu(null);
    setMoveSource(null);
    setError(null);
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && ["agent.sessions.list", "agent.workspace.get"].includes(String(q.queryKey[1])) });
  }
  // Ctrl+T（macOS ⌘T）：新建普通终端。只在本模块激活时生效；终端获得焦点时不拦截（Claude Code 的 TUI 自己用 Ctrl+T）
  const newShell = useRef<() => void>(() => undefined);
  newShell.current = () => {
    const intent = startTarget({ kind: "tab" });
    if (intent) void launch(intent, "shell");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "t") return;
      if (e.target instanceof Element && e.target.closest(".xterm")) return;
      e.preventDefault();
      newShell.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  async function act(cap: string, id: string) {
    setError(null);
    try {
      await engine.call(cap, { id }, { write: true });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const allSessions = sessions.data ?? [];
  const sessionsBySpace = new Map<string, Session[]>();
  for (const session of allSessions) {
    const group = sessionsBySpace.get(session.spaceId);
    if (group) group.push(session);
    else sessionsBySpace.set(session.spaceId, [session]);
  }
  const list = space ? (sessionsBySpace.get(space.id) ?? []) : [];
  // 定期在真实 Core 中核对待确认启动和运行中的会话。
  const anyRunning = allSessions.some((s) => s.state === "running" || s.state === "launching" || s.state === "unknown");
  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(() => void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "agent.sessions.list" }), 5000);
    return () => clearInterval(id);
  }, [anyRunning, engine.vaultId, qc]);
  const currentSession = active ?? currentLeaf?.sessionId;
  useEffect(() => {
    if (!view || !settledTabs.size) return;
    const wake = view.layout.tabs.filter(({ id, pane }) => settledTabs.has(id) && leaves(pane).some(({ sessionId }) => list.some((session) =>
      session.id === sessionId && session.waiting?.active && settledSignals.current.get(id)?.get(session.id) !== (session.waiting.n ?? 0),
    )));
    if (wake.length) setSettledTabs((prior) => new Set([...prior].filter((id) => !wake.some((entry) => entry.id === id))));
  }, [list, settledTabs, view]);
  const cur = list.find((s) => s.id === currentSession) ?? null;
  const preview = cur && (!view || !sessionPlacement(view.layout, cur.id)) ? cur : null;
  const reviewControl = preview ? terminalControls.get(`preview:${preview.id}`) : currentLeaf?.sessionId === currentSession && currentLeaf ? terminalControls.get(currentLeaf.id) : undefined;

  function updateTerminalControl(viewId: string, control: TerminalControl | undefined) {
    setTerminalControls((previous) => {
      const next = new Map(previous);
      if (control) next.set(viewId, control);
      else next.delete(viewId);
      return next;
    });
  }

  const stateBadge = (s: Session) => (
    <Badge tone={s.state === "running" ? "success" : s.state === "exited" ? "neutral" : s.state === "failed" ? "danger" : "warning"}>
      {s.state === "running" ? t.running : s.state === "exited" ? t.exited : s.state === "failed" ? t.failed : "待核实"}
    </Badge>
  );

  function tabFocus(tabId: string, leafId: string, sessionId: string | null, zoomId: string | null = null) {
    if (!space) return;
    focusByTab.current.set(tabId, { tab: tabId, leaf: leafId, zoom: zoomId });
    setSelections((previous) => {
      const remembered = previous[space.id];
      if (remembered?.tab === tabId && remembered.leaf === leafId && remembered.zoom === zoomId) return previous;
      return { ...previous, [space.id]: { tab: tabId, leaf: leafId, zoom: zoomId } };
    });
    setActive(sessionId);
  }

  type Destination = { tab: string; leaf: PaneLeaf };

  async function commitWorkspace(operation: () => Promise<WorkspaceView>, onSaved?: (view: WorkspaceView) => Destination | null) {
    if (writeReceipt.current) return false;
    const generation = navigation.current;
    const finish = beginWrite();
    let confirmed = false;
    setError(null);
    try {
      const view = await operation();
      await rememberWorkspace(view);
      confirmed = true;
      if (navigation.current === generation && onSaved) {
        const focus = onSaved(view);
        setActive(focus?.leaf.sessionId ?? null);
        setSelections((previous) => ({ ...previous, [view.spaceId]: focus ? { tab: focus.tab, leaf: focus.leaf.id, zoom: null } : null }));
        setFocusTarget(focus?.leaf.id ?? null);
      }
      return true;
    } catch (e) {
      if (navigation.current === generation) setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      finish(confirmed);
      void refresh();
    }
  }

  function edit(basis: WorkspaceView, layout: SpaceLayout, focus?: Destination, spaceRevision?: number) {
    return commitWorkspace(
      () => engine.call<WorkspaceView>("agent.workspace.save", { spaceId: basis.spaceId, baseVersion: basis.version, layout, ...(spaceRevision === undefined ? {} : { spaceRevision }) }, { write: true }),
      focus ? () => focus : undefined,
    );
  }

  function placePreview(target: WorkspaceTarget) {
    if (!view || !space || !preview || preview.spaceId !== space.id || !editable) return;
    const id = preview.id;
    const control = terminalControls.get(`preview:${id}`);
    void commitWorkspace(
      () => engine.call<WorkspaceView>("agent.workspace.place", {
        spaceId: view.spaceId, baseVersion: view.version, sessionId: id,
        ...(control?.canInput && { controlId: control.id }), position: { kind: "keep", target, placementId: createRequestId() },
      }, { write: true }),
      (saved) => {
        const placement = sessionPlacement(saved.layout, id);
        const entry = saved.layout.tabs.find(({ id }) => id === placement?.tab);
        const leaf = entry && leaves(entry.pane).find(({ id }) => id === placement?.leaf);
        return leaf && placement ? { tab: placement.tab, leaf } : null;
      },
    );
  }

  function parkPane(leafId: string) {
    if (!view || !tab || !editable) return;
    const leaf = openLeaves.find(({ id }) => id === leafId);
    const control = terminalControls.get(leafId);
    if (!leaf?.sessionId || !control?.canInput) return;
    void commitWorkspace(() => engine.call<WorkspaceView>("agent.workspace.place", {
      spaceId: view.spaceId, baseVersion: view.version, sessionId: leaf.sessionId, controlId: control.id,
      position: { kind: "park", tab: tab.id, leaf: leafId },
    }, { write: true }), nextCloseFocus);
  }

  function nextCloseFocus(saved: WorkspaceView): Destination | null {
    const keep = saved.layout.tabs.find(({ id }) => id === tab?.id && !settledTabs.has(id))
      ?? saved.layout.tabs.find(({ id }) => !settledTabs.has(id));
    if (!keep) return null;
    const leavesInTab = leaves(keep.pane);
    const preferred = keep.id === tab?.id ? currentLeaf?.id : focusByTab.current.get(keep.id)?.leaf;
    return { tab: keep.id, leaf: leavesInTab.find(({ id }) => id === preferred) ?? leavesInTab[0]! };
  }

  function hideSpace(id: string) {
    ++navigation.current;
    setHiddenSpaces((prior) => new Set([...prior, id]));
    setActive(null);
    setSpaceId(null);
    setMoveSource(null);
    dismissMenu(false);
  }

  async function applyClose(request: CloseRequest, terminate: boolean, confirmation?: string) {
    const saved = await commitWorkspace(
      () => engine.call<WorkspaceView>("agent.workspace.close", { ...request, terminate, ...(confirmation && { confirmation }) }, { write: true }),
      nextCloseFocus,
    );
    if (saved && request.selection.kind === "space") hideSpace(request.spaceId);
    return saved;
  }

  function cancelClose() {
    closeResolution.current?.(false);
    closeResolution.current = null;
    setClosing(null);
  }

  useEffect(() => () => closeResolution.current?.(false), []);
  useEffect(() => {
    if (!workspaceActive) {
      ++navigation.current;
      cancelClose();
      setMoveSource(null);
    }
  }, [workspaceActive]);
  useEffect(() => {
    if (closing && closing.navigation !== navigation.current) cancelClose();
  }, [closing, active, space?.id]);

  async function requestClose(selection: CloseSelection, trigger?: HTMLElement | null) {
    if (!view || !editable || closeWaiting.current) return false;
    closeWaiting.current = true;
    const begun = navigation.current;
    closeTrigger.current = trigger ?? document.activeElement as HTMLElement | null;
    const controls: Record<string, string> = {};
    const observers: string[] = [];
    for (const { pane } of view.layout.tabs) for (const leaf of leaves(pane)) {
      if (!leaf.sessionId) continue;
      const control = terminalControls.get(leaf.id);
      if (control?.canInput) controls[leaf.sessionId] = control.id;
      else if (openLeaves.includes(leaf) && list.some((session) => session.id === leaf.sessionId && session.state === "running")) observers.push(leaf.sessionId);
    }
    const request: CloseRequest = { spaceId: view.spaceId, baseVersion: view.version, selection, controls, observers };
    try {
      const preview = await engine.call<ClosePreview>("agent.workspace.closePreview", request);
      if (begun !== navigation.current) return false;
      if (!preview.terminals.some(({ action, ownership, state }) => action === "terminate" || ownership === "task" || state === "unknown")) {
        const saved = await applyClose(request, false);
        if (saved && preview.terminals.some(({ action }) => action === "hide")) setNotice("已收起观察视图，原终端继续运行。");
        return saved;
      }
      return await new Promise<boolean>((settle) => {
        closeResolution.current = settle;
        setClosing({ request, preview, navigation: begun, settle });
      });
    } catch (error) {
      if (begun === navigation.current) setError(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      closeWaiting.current = false;
    }
  }

  async function confirmClose(terminate: boolean) {
    if (!closing || closeResolution.current !== closing.settle || writeReceipt.current) return;
    const { request, preview, settle } = closing;
    const result = await applyClose(request, terminate, preview.confirmation);
    if (result && (!terminate || preview.terminals.some(({ action }) => action === "hide"))) setNotice("保留的终端可从 Agents 继续查看。");
    closeResolution.current = null;
    setClosing(null);
    settle(result);
  }

  function expandSpace(id: string, expanded: boolean) {
    setCollapsedSpaces((previous) => {
      if (previous.has(id) !== expanded) return previous;
      const next = new Set(previous);
      if (expanded) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectSpace(id: string) {
    ++navigation.current;
    setHiddenSpaces((prior) => new Set([...prior].filter((space) => space !== id)));
    setSpaceId(id);
    setActive(null);
    setRequestedSession(null);
    cancelClose();
    setMoveSource(null);
    setShowReview(false);
    dismissMenu(false);
    setError(null);
    expandSpace(id, true);
  }

  function openExisting(session: Session) {
    if (session.spaceId !== space?.id || !view) {
      selectSpace(session.spaceId);
      setRequestedSession({ spaceId: session.spaceId, sessionId: session.id });
      return;
    }
    ++navigation.current;
    setRequestedSession(null);
    setShowReview(false);
    cancelClose();
    dismissMenu(false);
    setError(null);
    expandSpace(session.spaceId, true);
    setActive(session.id);
    const placement = sessionPlacement(view.layout, session.id);
    if (placement) {
      setSettledTabs((prior) => new Set([...prior].filter((id) => id !== placement.tab)));
      tabFocus(placement.tab, placement.leaf, session.id, zoom === placement.leaf ? zoom : null);
    }
  }

  function moveTo(leaf: string, direction: PaneDrop) {
    if (!view || !tab || !moving || writeReceipt.current) return;
    const restoreSource = () => {
      const source = view.layout.tabs.find(({ id }) => id === moving.tab);
      if (!source || !leaves(source.pane).some(({ id, sessionId }) => id === moving.leaf.id && sessionId === moving.leaf.sessionId)) return;
      tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
      setFocusTarget(moving.leaf.id);
    };
    if (moving.version !== view.version) {
      setError("工作区布局已更新，请重新选择要移动的分栏。");
      restoreSource();
      setMoveSource(null);
      return;
    }
    const next = movePane(view.layout, { tab: moving.tab, leaf: moving.leaf.id }, { tab: tab.id, leaf }, direction, createRequestId());
    if (next === view.layout) return;
    const generation = navigation.current;
    void edit(view, next, { tab: tab.id, leaf: moving.leaf }).then((saved) => {
      if (!saved && navigation.current === generation) restoreSource();
      setMoveSource(null);
    });
  }

  function cancelMove() {
    if (!moving || writeReceipt.current) return;
    setMoveSource(null);
    tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
    setFocusTarget(moving.leaf.id);
  }

  function settleTab(id: string) {
    const entry = tabOrder.find((tab) => tab.id === id);
    const members = new Set(entry ? leaves(entry.pane).map(({ sessionId }) => sessionId) : []);
    settledSignals.current.set(id, new Map(list.flatMap((session) => session.waiting?.active && members.has(session.id) ? [[session.id, session.waiting.n ?? 0] as const] : [])));
    setSettledTabs((prior) => new Set([...prior, id]));
    if (id === tab?.id) setActive(null);
    setNotice("标签已收起，原终端继续运行。");
  }

  function selectTab(id: string) {
    settledSignals.current.delete(id);
    const destination = tabOrder.find((entry) => entry.id === id);
    if (!destination) return false;
    setSettledTabs((prior) => prior.has(id) ? new Set([...prior].filter((entry) => entry !== id)) : prior);
    setShowReview(false);
    setRequestedSession(null);
    dismissMenu(false);
    const previous = focusByTab.current.get(id);
    const leavesInTab = leaves(destination.pane);
    const target = leavesInTab.find(({ id }) => id === previous?.leaf) ?? leavesInTab[0]!;
    tabFocus(id, target.id, target.sessionId, previous?.zoom ?? null);
    return true;
  }

  function reorderTab(id: string, direction: -1 | 1) {
    const index = tabOrder.findIndex((entry) => entry.id === id);
    const neighbor = tabOrder[index + direction];
    if (!view || !neighbor || moving) return;
    void edit(view, moveTab(view.layout, id, neighbor.id));
  }

  function tabDisplay(entry: SpaceLayout["tabs"][number]): StripTab {
    const leavesInTab = leaves(entry.pane);
    const selected = entry.id === tab?.id ? currentLeaf : leavesInTab.find(({ id }) => id === focusByTab.current.get(entry.id)?.leaf) ?? leavesInTab[0];
    const session = list.find(({ id }) => id === selected?.sessionId);
    const label = session?.name ?? (selected?.sessionId ? "原会话" : "空分栏");
    return { id: entry.id, label, ...(session && {
      icon: <span className="agent-tab-icon">
        <AgentIcon id={session.provider} name={session.name} />
        {session.waiting?.active ? <Badge tone="warning" data-testid="session-waiting">{t.needsYou}</Badge> : stateBadge(session)}
      </span>,
      title: `${label} · ${session.terminalId ?? "待核对"}`,
    }) };
  }

  return (
    <div className={`hu-module-layout agent-layout${showHistory && boundSpace ? " agent-history-open" : ""}`} data-testid="agent-cli-module">
      <aside className="agent-spaces" aria-label={t.spaces}>
        <div className="agent-sidebar-head">
          <span>Spaces</span>
          <span className="row">
            {space ? <IconButton icon={Pencil} label="编辑 Space" data-testid="space-edit" onClick={() => setSpaceForm({ id: space.id, revision: space.revision, name: space.name, folder: space.root })} /> : null}
            {space ? <IconButton icon={Archive} label="隐藏 Space" onClick={() => hideSpace(space.id)} /> : null}
            {space ? <IconButton icon={X} label="关闭 Space" disabled={!editable} onClick={(event) => void requestClose({ kind: "space" }, event.currentTarget)} /> : null}
            <IconButton icon={Plus} label="新建 Space" onClick={() => setSpaceForm({ name: "", folder: "" })} />
          </span>
        </div>
        <div className="agent-space-list">
          {visibleSpaces.map((owner) => {
            const expanded = !collapsedSpaces.has(owner.id);
            const groupId = `${treeId}-${owner.id}`;
            const group = sessionsBySpace.get(owner.id) ?? [];
            return (
              <section key={owner.id}>
                <div className="agent-space-row">
                  <IconButton icon={expanded ? ChevronDown : ChevronRight} label={`${expanded ? "收起" : "展开"} ${owner.name}`} aria-expanded={expanded} aria-controls={groupId} onClick={() => expandSpace(owner.id, !expanded)} />
                  <button type="button" className="agent-space-item" data-testid="agent-space-item" data-space-id={owner.id} aria-pressed={space?.id === owner.id} title={owner.root || undefined} onClick={() => selectSpace(owner.id)}>
                    <Folder size={15} aria-hidden />
                    <span>{owner.name}</span>
                  </button>
                </div>
                <div id={groupId} className="agent-space-sessions" role="group" aria-label={`${owner.name} 会话`} hidden={!expanded}>
                  {group.map((session) => (
                    <button
                      key={session.id}
                      type="button"
                      data-testid="space-session"
                      data-session-id={session.id}
                      title={session.name}
                      aria-current={session.id === currentSession ? "true" : undefined}
                      onClick={() => openExisting(session)}
                    >
                      <AgentIcon id={session.provider} name={session.name} />
                      <span className="agent-session-name">{session.name}</span>
                      {stateBadge(session)}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        {hiddenSpaces.size > 0 && <details className="agent-hidden-spaces">
          <summary>已隐藏 {hiddenSpaces.size}</summary>
          {availableSpaces.filter(({ id }) => hiddenSpaces.has(id)).map((entry) => <Button key={entry.id} onClick={() => selectSpace(entry.id)}>{entry.name}</Button>)}
        </details>}
        <button type="button" className="agent-create-space" data-testid="space-new" onClick={() => setSpaceForm({ name: "", folder: "" })}>
          <Plus size={14} aria-hidden />
          新建 Space
        </button>
        <HcMachinesDialog desktop={Boolean(host())} localSpaces={availableSpaces} onLocalSpace={selectSpace} />
        <HcRuntimeStatus desktop={Boolean(host())} />
        <div className="hu-v9-core-note" data-testid="core-status">
          <span className="shell-status-dot" />
          {t.coreStatus} · {core.data?.state === "connected" ? `${core.data.version} ${t.connected}` : core.data?.state === "idle" ? "未启动" : t.unavailable}
        </div>
      </aside>
      <section className="hu-v9-session-main">
        <header className="agent-space-header">
          <div>
            <FolderOpen size={16} aria-hidden />
            <strong>{space?.name ?? t.title}</strong>
            <span className="agent-cwd">{space?.root || "先选择一个工作目录"}</span>
          </div>
          <IconButton icon={Folder} label="工作区文件" disabled={!boundSpace} onClick={() => setShowFiles(true)} />
          <IconButton
            icon={History}
            label={showHistory && boundSpace ? t.history.close : t.history.open}
            aria-expanded={showHistory && boundSpace}
            data-testid="agent-history-toggle"
            disabled={!boundSpace}
            onClick={() => setShowHistory((open) => !open)}
          />
        </header>
        {space && boundSpace ? (
          <WorkspaceFilesDialog
            key={space.id}
            space={space}
            open={showFiles}
            writable={view?.writable === true}
            onClose={() => setShowFiles(false)}
            onSpace={(opened) => {
              setShowFiles(false);
              setFilesDestination(opened);
            }}
          />
        ) : null}
        {space ? <SpaceDirectoryNotice space={space} onBind={view?.writable ? () => setSpaceForm({ id: space.id, revision: space.revision, name: space.name, folder: "" }) : undefined} /> : null}
        {error ? (
          <div role="alert" className="hu-callout danger">
            <p>{error}</p>
          </div>
        ) : null}
        {recovery ? (
          <div className="hu-callout" role="status" data-testid="workspace-launch-recovery">
            <p>{recovery.outcome === "unknown" ? "启动结果待核实。可使用原请求找回终端。" : "确认尚未创建终端。可按原配置重试。"}</p>
            <Button disabled={busy} onClick={() => void launch({ ...recovery.intent, navigation: navigation.current }, recovery.provider, recovery.options)}>
              {recovery.outcome === "unknown" ? "核对原启动" : "重试原启动"}
            </Button>
          </div>
        ) : null}
        {!recovery
          ? list
              .filter(({ state }) => state === "unknown")
              .map((session) => (
                <div key={session.id} className="hu-callout" data-testid="workspace-persisted-launch-recovery">
                  <p role="status">{session.name} · 启动结果待核实</p>
                  <Button onClick={() => void act("agent.sessions.recover", session.id)}>核对原启动</Button>
                </div>
              ))
          : null}
        <div className="agent-tabs"
          onContextMenuCapture={(event) => { closeTrigger.current = (event.target as HTMLElement).closest("[data-strip-tab]"); }}
          onPointerDownCapture={(event) => {
            const close = (event.target as HTMLElement).closest(".hu-tabstrip-close");
            if (close) closeTrigger.current = close.parentElement?.querySelector("[data-strip-tab]") ?? null;
          }}
          onKeyDownCapture={(event) => {
            if (event.key === "Delete" || event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) closeTrigger.current = (event.target as HTMLElement).closest("[data-strip-tab]");
          }}>
          <TabStrip
            idBase={tabsId}
            label="工作区标签"
            tabs={visibleTabs.map(tabDisplay)}
            activeId={preview ? null : tab?.id ?? null}
            tabTestId="workspace-tab"
            onActivate={selectTab}
            {...(editable && !moving && { onClose: (ids: readonly string[]) => requestClose({ kind: "tabs", ids: [...ids] }, closeTrigger.current ?? document.activeElement as HTMLElement | null) })}
            extraActions={(entry) => {
              const index = tabOrder.findIndex(({ id }) => id === entry.id);
              return [
                { label: "收起标签", run: () => settleTab(entry.id) },
                { label: "左移标签", disabled: !editable || index <= 0, run: () => reorderTab(entry.id, -1) },
                { label: "右移标签", disabled: !editable || index >= tabOrder.length - 1, run: () => reorderTab(entry.id, 1) },
              ];
            }}
            testId="agent-workspace-tabstrip"
            actions={
              <>
                {tabOrder.some(({ id }) => settledTabs.has(id)) && <details className="agent-settled-tabs">
                  <summary>已收起 {tabOrder.filter(({ id }) => settledTabs.has(id)).length}</summary>
                  <div>{tabOrder.filter(({ id }) => settledTabs.has(id)).map((entry) => <Button key={entry.id} onClick={() => selectTab(entry.id)}>{tabDisplay(entry).label}</Button>)}</div>
                </details>}
                <IconButton icon={Plus} label={t.newTerminal} disabled={!editable || !boundSpace} aria-expanded={menu?.trigger?.getAttribute("aria-label") === t.newTerminal}
                  onClick={(event) => {
                    if (menu?.trigger === event.currentTarget) dismissMenu();
                    else setMenu(startTarget(currentLeaf && !currentLeaf.sessionId && currentPaneTarget ? currentPaneTarget : { kind: "tab" }, event));
                  }} />
              </>
            }
          />
        </div>
        {currentSession && modules.automations && onNavigate && <SessionPlanLinks sessionId={currentSession} onNavigate={onNavigate} />}
        {menu?.trigger ? (
          <LaunchMenu
            key={menu.id}
            trigger={menu.trigger}
            detected={detected.data ?? []}
            settings={agentSettings.data?.settings ?? emptyAgentSettings()}
            onLaunch={(provider, options) => void launch(menu, provider, options)}
            onOpenEnvironment={
              host()
                ? () => {
                    setEnvironmentIntent(menu);
                    setMenu(null);
                  }
                : undefined
            }
            onOpenSettings={() => (dismissMenu(false), onNavigate?.("settings", "agent-cli"))}
            onClose={dismissMenu}
          />
        ) : null}
        {environmentIntent ? (
          <ProtectedLaunchDialog
            spaceId={environmentIntent.space.id}
            spaceRevision={environmentIntent.space.revision}
            onClose={() => {
              setEnvironmentIntent(null);
              requestAnimationFrame(() => environmentIntent.trigger?.focus());
            }}
            onLaunch={(provider, environment) => {
              setEnvironmentIntent(null);
              void launch(environmentIntent, provider, { environment });
            }}
          />
        ) : null}
        {moving ? (
          <div className="agent-workspace-move" role="status">
            <span>拖到目标分栏的边缘或中心，也可以选择移动方向。</span>
            <Button
              disabled={busy}
              onClick={() => {
                setMoveSource(null);
                tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
                setFocusTarget(moving.leaf.id);
              }}
            >
              取消移动
            </Button>
          </div>
        ) : null}
        {workspace.isError ? (
          <div role="alert" className="hu-callout danger">
            <p>{workspace.error?.message ?? "工作区布局当前无法读取"}</p>
            <Button onClick={() => void Promise.all([workspace.refetch(), sessions.refetch()])}>重试</Button>
          </div>
        ) : null}
        {requestedSession && sessions.isError && !workspace.isError ? (
          <div role="alert" className="hu-callout danger">
            <p>暂时无法核对原会话。</p>
            <Button onClick={() => void Promise.all([workspace.refetch(), sessions.refetch()])}>重试定位</Button>
          </div>
        ) : null}
        {preview ? (
          <div className="agent-workspace-preview" data-testid="workspace-session-preview">
            <div className="agent-workspace-pane-header">
              <strong>{preview.name}</strong>
              {stateBadge(preview)}
              <IconButton icon={X} label="关闭预览" onClick={() => setActive(currentLeaf?.sessionId ?? null)} />
              <Button
                disabled={!editable || !boundSpace || !currentPaneTarget || preview.state !== "running" || !terminalControls.get(`preview:${preview.id}`)?.canInput}
                onClick={() => {
                  if (currentPaneTarget) placePreview(currentPaneTarget);
                }}
              >
                放入当前标签
              </Button>
              <Button disabled={!editable || preview.state !== "running" || !terminalControls.get(`preview:${preview.id}`)?.canInput} onClick={() => placePreview({ kind: "tab" })}>
                放入新标签
              </Button>
              {preview.state === "running" ? (
                <Button aria-expanded={showReview} data-testid="agent-review-toggle" onClick={() => setShowReview(!showReview)}>
                  {showReview ? t.review.close : t.review.open}
                </Button>
              ) : null}
            </div>
            {preview.state === "running" ? (
              <div className="agent-workspace-pane-body">
                <TerminalView
                  key={preview.id}
                  baseUrl={engine.endpoint.baseUrl}
                  token={engine.endpoint.token}
                  sessionId={preview.id}
                  visible={workspaceActive}
                  scrollbackSearch
                  onOpenLink={openTerminalLink}
                  ariaLabel={t.terminalLabel}
                  onTerminalControl={(control) => updateTerminalControl(`preview:${preview.id}`, control)}
                />
              </div>
            ) : (
              <EmptyState icon={FolderOpen} title={preview.state === "exited" ? t.exitedTitle(preview.exitCode ?? null) : (preview.error ?? t.failed)} />
            )}
          </div>
        ) : tab ? (
          <div className="agent-workspace-panel" role="tabpanel" aria-labelledby={stripTabId(tabsId, tab.id)}>
          <WorkspaceCanvas
            key={space?.id}
            pane={tab.pane}
            visible={workspaceActive}
            active={currentLeaf?.id ?? null}
            zoom={zoom}
            retained={moving?.leaf ?? null}
            cached={cached}
            sessions={list}
            endpoint={engine.endpoint}
            editable={editable}
            launchable={boundSpace}
            showReview={showReview && active === currentLeaf?.sessionId}
            status={stateBadge}
            onFocus={(leafId, sessionId) => {
              if (writeReceipt.current) ++navigation.current;
              tabFocus(tab.id, leafId, sessionId, zoom);
            }}
            onRequest={(event, leaf, direction) => {
              if (moving && direction) moveTo(leaf, direction);
              else if (menu?.trigger === event.currentTarget) dismissMenu();
              else setMenu(startTarget({ kind: "leaf", tab: tab.id, leaf, ...(direction ? { direction } : {}) }, event));
            }}
            onMoveStart={(leaf) => {
              if (!view) return;
              dismissMenu(false);
              setMoveSource({ spaceId: view.spaceId, tab: tab.id, leaf, version: view.version });
            }}
            onMoveDrop={moveTo}
            onHoverTab={(id) => { if (moving && id !== tab.id) selectTab(id); }}
            onMoveCancel={cancelMove}
            onSwap={(source, target) => {
              if (!view) return;
              const leaf = openLeaves.find(({ id }) => id === source);
              if (!leaf) return;
              const next = movePane(view.layout, { tab: tab.id, leaf: source }, { tab: tab.id, leaf: target }, "center", createRequestId());
              if (next !== view.layout) void edit(view, next, { tab: tab.id, leaf });
            }}
            onClose={(leafId, trigger) => void requestClose({ kind: "pane", tab: tab.id, leaf: leafId }, trigger)}
            onPark={parkPane}
            canControl={(leafId) => terminalControls.get(leafId)?.canInput === true}
            onOpenLink={openTerminalLink}
            onZoom={(leaf) => {
              const current = openLeaves.find(({ id }) => id === leaf);
              if (!current) return;
              ++navigation.current;
              tabFocus(tab.id, leaf, current.sessionId, zoom ? null : leaf);
              setFocusTarget(leaf);
            }}
            onResize={(id, ratio) => {
              if (!view) return;
              const tabs = view.layout.tabs.map((entry) => {
                if (entry.id !== tab.id) return entry;
                return { ...entry, pane: replacePane(entry.pane, id, (node) => (node.kind === "split" ? { ...node, ratio } : node)) };
              });
              void edit(view, { tabs });
            }}
            onReview={(sessionId) => {
              setShowReview(active !== sessionId || !showReview);
              setActive(sessionId);
            }}
            onTerminalControl={updateTerminalControl}
            onInterrupt={(id) => void act("agent.sessions.interrupt", id)}
          />
          </div>
        ) : !space || view ? (
          <EmptyState icon={FolderOpen} title={space ? "这个 Space 没有打开的标签" : "创建你的第一个 Space"} hint={space ? "使用新终端打开标签，或从 Agents 打开现有会话。" : "Space 绑定工作目录，隔离会话和历史。"} />
        ) : !workspace.isError ? (
          <p role="status" className="hu-hint-text">
            正在读取工作区…
          </p>
        ) : null}
        {showReview && cur && space ? <ReviewPanel key={cur.id} spaceId={space.id} sessionId={cur.id} running={cur.state === "running"} provider={cur.provider} control={reviewControl} /> : null}
        <footer className="agent-main-footer">
          <span>{space ? `${list.length} 个会话 · 当前 Space` : "尚无 Space"}</span>
          {notice && <span role="status">{notice}</span>}

        </footer>
      </section>
      {closing && closing.navigation === navigation.current ? (
        <WorkspaceCloseDialog
          kind={closing.request.selection.kind}
          preview={closing.preview}
          trigger={closeTrigger}
          busy={busy}
          onCancel={cancelClose}
          onConfirm={(terminate) => void confirmClose(terminate)}
        />
      ) : null}
      {spaceDelete ? (
        <Dialog
          open
          title={`删除 Space “${spaceDelete.name}”`}
          description="只删除 Space 配置，不会删除工作目录里的任何文件；已结束会话的历史记录保留。"
          error={spaceError}
          testId="space-delete-dialog"
          onClose={() => (setSpaceDelete(null), setSpaceError(null))}
          actions={
            <>
              <Button onClick={() => (setSpaceDelete(null), setSpaceError(null))}>取消</Button>
              <Button
                variant="danger"
                icon={Trash2}
                data-testid="space-delete-confirm"
                onClick={() =>
                  void (async () => {
                    setSpaceError(null);
                    try {
                      await engine.call("agent.spaces.delete", { id: spaceDelete.id }, { write: true });
                      ++navigation.current;
                      setSpaceDelete(null);
                      setSpaceId(null);
                      setActive(null);
                      setRequestedSession(null);
                      setMenu(null);
                      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
                    } catch (e) {
                      setSpaceError(e instanceof CapabilityError || e instanceof Error ? e.message : String(e));
                    }
                  })()
                }
              >
                删除 Space
              </Button>
            </>
          }
        >
          <p>{spaceDelete.root}</p>
        </Dialog>
      ) : null}
      {spaceForm ? (
        <Dialog
          open
          title={spaceForm.id ? "编辑 Space" : "新建 Space"}
          description="为 Agent CLI 选择工作目录。这里不会创建或删除磁盘文件。"
          error={spaceError}
          testId="space-dialog"
          onClose={() => (setSpaceForm(null), setSpaceError(null))}
          actions={
            <>
              {spaceForm.id && space?.id === spaceForm.id && <Button icon={Trash2} data-testid="space-delete" onClick={() => {
                setSpaceDelete(space);
                setSpaceForm(null);
              }}>删除 Space 配置</Button>}
              <Button onClick={() => (setSpaceForm(null), setSpaceError(null))}>取消</Button>
              <Button
                variant="primary"
                icon={Plus}
                disabled={!spaceForm.name.trim() || !spaceForm.folder.trim()}
                data-testid="space-save"
                onClick={() =>
                  void (async () => {
                    setSpaceError(null);
                    try {
                      const created = await engine.call<Space>(
                        "agent.spaces.save",
                        { name: spaceForm.name.trim(), root: spaceForm.folder.trim(), ...(spaceForm.id ? { id: spaceForm.id, expectedRevision: spaceForm.revision ?? 0 } : {}) },
                        { write: true },
                      );
                      ++navigation.current;
                      setSpaceForm(null);
                      setSpaceId(created.id);
                      setActive(null);
                      setRequestedSession(null);
                      setMenu(null);
                      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
                    } catch (e) {
                      setSpaceError(e instanceof CapabilityError || e instanceof Error ? e.message : String(e));
                    }
                  })()
                }
              >
                {spaceForm.id ? "保存 Space" : "创建 Space"}
              </Button>
            </>
          }
        >
          <Field label="Space 名称">
            <input aria-label="Space 名称" autoFocus value={spaceForm.name} placeholder="例如：HUHU 开发" onChange={(e) => setSpaceForm({ ...spaceForm, name: e.target.value })} />
          </Field>
          <Field label="工作目录">
            <div className="row">
              <input aria-label="工作目录" className="hu-flex-fill" value={spaceForm.folder} placeholder="/home/you/projects/huhu" onChange={(e) => setSpaceForm({ ...spaceForm, folder: e.target.value })} />
              {host()?.pickOpenPath ? (
                <Button
                  onClick={() =>
                    void host()
                      ?.pickOpenPath("directory")
                      .then((p) => p && setSpaceForm({ ...spaceForm, folder: p, name: spaceForm.name || (p.split(/[\\/]/).filter(Boolean).at(-1) ?? "") }))
                  }
                >
                  选择…
                </Button>
              ) : null}
            </div>
          </Field>
          <p className="hu-hint-text">当前 Space 新建的每个 CLI 都使用这个目录。</p>
        </Dialog>
      ) : null}
      {showHistory && boundSpace && space ? (
        <aside className="agent-history" aria-label="当前 Space 会话历史">
          <HistoryPanel
            key={space.id} // 切换 Space 时历史面板重新挂载：搜索框与筛选被清空（ACC-AG-05）
            space={space}
            writable={Boolean(view?.writable)}
            canLaunch={editable}
            planLaunch={planHistory}
            onLocate={locateHistory}
          />
        </aside>
      ) : null}
    </div>
  );
}

function SessionPlanLinks({ sessionId, onNavigate }: { sessionId: string; onNavigate: ModuleProps["onNavigate"] }) {
  const plans = useCapability<{ plans: PlanSummary[] }>("automations.plans.list", {
    source: { plugin: "agent-cli", object: { kind: "agent-session", id: sessionId } },
  });
  if (!plans.data?.plans.length) return null;
  return (
    <div className="hu-row" aria-label="原会话的状态观察">
      {plans.data.plans.map((plan) => (
        <AutomationPlanLink key={plan.planId} planId={plan.planId} onNavigate={onNavigate} label={`管理观察 · ${plan.title}`} />
      ))}
    </div>
  );
}
