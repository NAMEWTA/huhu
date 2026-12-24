import { ContentButton } from "@huhu/ui/controls";
import { LaunchMenu, type Detected, type LaunchOptions } from "./LaunchMenu.js";
import type { PlanListPageSchema } from "@huhu/contracts";
import { BrowserNavigation, useWebSelection } from "@huhu/workbench/web-location";
import {
  AdjustableSeparator,
  DialogPresence,
  Button,
  ChoiceSegmented,
  Dialog,
  EmptyState,
  Field,
  FormDialog,
  Hint,
  IconButton,
  SlideDrawer,
  TabStrip,
  stripTabId,
  useNarrowNavigation,
  type StripTab,
} from "@huhu/ui";
import { type CommitGraphSelection } from "@huhu/ui/git-history";
import { type TerminalControl } from "@huhu/ui/terminal";
import {
  Activity,
  ArrowLeft,
  Bell,
  FileText,
  FolderOpen,
  FolderTree,
  GitBranch,
  History,
  Monitor,
  PanelLeft,
  PanelLeftClose,
  PanelsTopLeft,
  Plus,
  Search,
  Server,
  SquareTerminal,
  PanelRight,
  GitCompare,
} from "lucide-react";
import {
  AutomationPlanLink,
  CapabilityError,
  createRequestId,
  host,
  onOpenAgentSessionRequest,
  queryKey,
  registerExitParticipant,
  requestOpenTask,
  useCapability,
  useEngine,
  useEngineEvents,
  useModuleIcons,
  useQueryClient,
  type ExitRequest,
  type ModuleProps,
} from "@huhu/workbench";
import { emptyAgentSettings, type AgentSettingsFile } from "../shared/index.js";
import {
  type CSSProperties,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Row as HistoryRow, Source as HistorySource } from "./history/catalog.js";
import {
  historyLaunchPlan,
  HistoryPanel,
  type HistoryAction,
  type HistoryMemory,
  type HistorySelection,
} from "./history/HistoryPanel.js";
import { ReviewPanel } from "./ReviewPanel.js";
import { HcRuntimeStatus } from "./HcRuntimeStatus.js";
import { HcMachinesDialog, machineStateLabel } from "./HcMachinesDialog.js";
import { SpaceDirectoryNotice } from "./SpaceDirectoryNotice.js";
import { WorkspaceFilesPanel, type WorkspaceFileBrowsing } from "./WorkspaceFilesPanel.js";
import {
  CheckoutLaunch,
  WorkspaceWorktrees,
  useProjectWorktrees,
  worktreeForDirectory,
  worktreeLabel,
} from "./WorkspaceWorktrees.js";
import type { RegisteredSpace, WorktreeLocation } from "../engine/project-worktrees.js";
import { AgentNavigation, useAgentTree, useLiveAgents, usePolling, type AgentSelection } from "./WorkbenchAgentTree.js";
import { ActiveResult, useAgentResults } from "./AgentResults.js";
import { onWorkbenchCommand } from "./workbench-command.js";
import {
  WorkbenchAuxiliary,
  WorkbenchPalette,
  WorkbenchToolGroup,
  readPreset,
  storePreset,
  type WorkbenchCommand,
} from "./WorkbenchPalette.js";
import { WorkbenchChanges, WorkspaceChangeGraph, type WorkspaceChangeBrowsing } from "./WorkbenchChanges.js";
import { useWorkspaceTabs } from "./WorkspaceTabs.js";
import {
  detachPane,
  locatePane,
  paneCheckout,
  paneToolKey,
  resolveSavedFocus,
  workspaceTabLabel,
  type PaneContext,
} from "./pane-tools.js";
import { TargetWorkspaceCanvas, type TargetLaunchRequest } from "./TargetWorkspaceCanvas.js";
import { TargetHistory } from "./TargetHistory.js";
import type { MachineStatus } from "../shared/machines.js";
import {
  activityLabels,
  agentActivity,
  needsAction,
  type DerivedSpace,
  type WorkbenchAgent,
} from "../shared/workbench-agents.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { WorkspaceDirectory } from "./WorkspaceDirectory.js";
import { hasPane, WorkspaceCanvas, type WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import {
  closeWorkspace,
  pendingClose,
  closeDestination,
  describeCloseResults,
  type CloseRequest,
  type ClosePreview,
  type CloseSelection,
} from "./workspace-close.js";
import {
  leaves,
  SpaceLayoutSchema,
  movePane,
  replacePane,
  sessionPlacement,
  type PaneDrop,
  type PaneLeaf,
  type SpaceLayout,
  type WorkspaceLaunchView,
  type WorkspaceTarget,
  type WorkspaceView,
} from "../shared/workspace-layout.js";
import { AgentPreviewTerminal, LiveWorkspaceTerminal, type LiveTerminalSelection } from "./LiveWorkspaceTerminal.js";
import { WorkbenchSpaces } from "./WorkbenchSpaces.js";
import { SpaceActionsMenu, SpaceMark, type SpaceActions } from "./SpaceActionsMenu.js";
import {
  parseWorkspaceLocation,
  readSpaceFocus,
  readSpaceSelection,
  rememberSpaceFocus,
  rememberSpaceSelection,
  restoreSpaceSelection,
  workspacePaneLocation,
  type WorkspaceLocation,
} from "./space-navigation.js";
import { SessionBrowser, type SessionPage } from "./SessionBrowser.js";
import { AssignSessionDialog } from "./AssignSessionDialog.js";
import { HcUpdateControl } from "./HcUpdateControl.js";
import { MachineOfflineNotice } from "./MachineOfflineNotice.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentIcon } from "./AgentIcon.js";
import { t } from "./i18n.js";

interface LaunchIntent {
  space: Space;
  view: WorkspaceView;
  target: WorkspaceTarget;
  navigation: number;
  id: string;
  trigger?: HTMLButtonElement;
  checkoutRoot?: string | undefined;
  cwd?: string | undefined;
  split?: Extract<WorkspaceTarget, { kind: "leaf" }> | null;
  preferredTemplate?: string;
}
type ViewSelection = { tab: string; leaf: string; zoom: string | null };
// ConPTY can leave the current prompt untouched after a resize. Let xterm wrap it before trimming cells.
const windowsShellDisplay = { reflowCursorLine: true };
const spaceViews = [
  { id: "files", label: "文件", icon: FolderOpen },
  { id: "changes", label: "变更", icon: GitBranch },
  { id: "history", label: "历史", icon: History },
] as const;
type AuxiliaryView = (typeof spaceViews)[number]["id"];
type CountedTool = "files" | "changes" | "review";
type HistoryLocation = {
  spaceId: string;
  sessionId: string;
  terminalId: string;
  generation: string;
  tab: string | null;
  leaf: string | null;
};
type LaunchParameters = LaunchOptions & { history?: HistorySelection & { action: HistoryAction } };

type LaunchRecovery = {
  intent: Omit<LaunchIntent, "trigger">;
  provider: string;
  options: LaunchParameters;
  outcome: "unknown" | "not-created";
};

function openTerminalLink(url: string) {
  const external = host()?.openExternal;
  if (external) void external(url).catch(() => undefined);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export function HomecliModule({ onNavigate, registerLeaveGuard, active: workspaceActive = true }: ModuleProps) {
  const engine = useEngine();
  const modules = useModuleIcons();
  const qc = useQueryClient();
  const spaces = useCapability<Space[]>("homecli.workspaces.local.list", {});
  const [restoring, setRestoring] = useState(() => readSpaceSelection(engine.vaultId) !== null);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [browserTarget, setBrowserTarget] = useState<string | null>();
  const browserNavigation = useContext(BrowserNavigation);
  const [browserRestore, setBrowserRestore] = useState<{ location: WorkspaceLocation; unavailable?: true }>();
  const browserReturnSpace = useRef<string | undefined>(undefined);
  const browserLocationRestored = useRef(false);
  const [active, setActive] = useState<string | null>(null);
  const [placementIntent, setPlacementIntent] = useState<{
    spaceId: string;
    id: string;
    generation?: string | undefined;
    navigation: number;
  }>();
  function openUnplaced(session: Session) {
    setPlacementIntent({
      spaceId: session.spaceId,
      id: session.id,
      generation: session.generation,
      navigation: navigation.current,
    });
    setActive(session.id);
  }
  const tabsId = useId();
  const toolsTrigger = useRef<HTMLButtonElement>(null);
  const closeWaiting = useRef(false);
  const focusByTab = useRef(new Map<string, ViewSelection>());
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<string>>(() => new Set());
  const [requestedSession, setRequestedSession] = useState<{
    spaceId: string;
    sessionId: string;
    exact?: HistoryLocation;
  } | null>(null);
  const [menu, setMenu] = useState<LaunchIntent | null>(null);
  const pendingLaunchFocus = useRef<LaunchIntent | null>(null);
  const [recoveries, setRecoveries] = useState<Record<string, LaunchRecovery | null>>({});
  const [targetRecoveries, setTargetRecoveries] = useState<TargetLaunchRequest[]>([]);
  const [targetLaunch, setTargetLaunch] = useState<{ spaceId: string; name?: string }>();
  const [targetReady, setTargetReady] = useState<string>();
  const headingLaunch = useRef<HTMLButtonElement>(null);
  const [selections, setSelections] = useState<Record<string, ViewSelection | null>>({});
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const [moveSource, setMoveSource] = useState<{
    spaceId: string;
    tab: string;
    leaf: PaneLeaf;
    version: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const writeReceipt = useRef<Promise<boolean> | null>(null);
  const navigation = useRef(0);
  const spaceActionInvoker = useRef<HTMLElement | null>(null);
  const [spaceForm, setSpaceForm] = useState<{
    discovered?: { spaceId: string; agentId: string; root: string | null };
    id?: string;
    revision?: number;
    name: string;
    folder: string;
    machine?: MachineStatus;
  } | null>(null);
  const newSpaceDrafts = useRef(new Map<string | undefined, { name: string; folder: string }>());
  const openNewSpace = useCallback((machine?: MachineStatus) => {
    const draft = newSpaceDrafts.current.get(machine?.id) ?? { name: "", folder: "" };
    spaceActionInvoker.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSpaceForm({ ...draft, ...(machine && { machine }) });
  }, []);
  function closeSpaceForm() {
    if (savingSpace.current) return;
    if (spaceForm && !spaceForm.id && !spaceForm.discovered) {
      newSpaceDrafts.current.set(spaceForm.machine?.id, { name: spaceForm.name, folder: spaceForm.folder });
    }
    setSpaceForm(null);
    setSpaceError(null);
  }
  function updateSpaceFolder(folder: string) {
    const basename = (directory: string) => directory.trim().split(/[\\/]/).filter(Boolean).at(-1) ?? "";
    setSpaceForm((previous) => {
      if (!previous) return previous;
      const inferred =
        !previous.id && !previous.discovered && (!previous.name.trim() || previous.name === basename(previous.folder));
      return { ...previous, folder, name: inferred ? basename(folder) : previous.name };
    });
  }
  const [spaceDelete, setSpaceDelete] = useState<Space>();
  const [deletePreview, setDeletePreview] = useState<{ version: number; impact: ClosePreview }>();
  const [worktreeSpace, setWorktreeSpace] = useState<string>();
  const [checkoutSelection, setCheckoutSelection] = useState<WorktreeLocation>();
  const [focusedTargetPane, setFocusedTargetPane] = useState<{ spaceId: string; pane: PaneContext }>();
  const fileWorktreeTrigger = useRef<HTMLButtonElement>(null);
  const auxiliaryBody = useRef<HTMLDivElement>(null);
  const [renamingPane, setRenamingPane] = useState<{ id: string; name: string }>();
  const cancelDeleteSpace = useRef<HTMLButtonElement>(null);
  const [spaceError, setSpaceError] = useState<string | null>(null);
  const [aux, setAux] = useState<AuxiliaryView | null>(null);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const narrow = useNarrowNavigation();
  const [navigationDrawer, setNavigationDrawer] = useState<"open" | "closing" | null>(null);
  const navigationButton = useRef<HTMLButtonElement>(null);
  const desktopNavigation = useRef<HTMLElement>(null);
  const mobileNavigation = useRef<HTMLDivElement>(null);
  const afterNavigationClose = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    if ((narrow && workspaceActive) || !navigationDrawer) return;
    afterNavigationClose.current = null;
    setNavigationDrawer(null);
    if (workspaceActive)
      desktopNavigation.current
        ?.querySelector<HTMLElement>("[aria-current='true'], [aria-current='page'], [aria-pressed='true']")
        ?.focus({ preventScroll: true });
  }, [narrow, navigationDrawer, workspaceActive]);
  function closeNavigation() {
    setNavigationDrawer((current) => (current === "open" ? "closing" : current));
  }
  function fromNavigation(action: () => void) {
    if (navigationDrawer === "closing") return;
    if (navigationDrawer !== "open") {
      action();
      return;
    }
    afterNavigationClose.current = action;
    closeNavigation();
  }
  function spaceActionReturnTarget(invoker: HTMLElement | null) {
    return navigationDrawer === "open" ? (navigationButton.current ?? invoker) : invoker;
  }
  const [remoteId, setRemoteId] = useState<string | null>(null);
  const [machinePicker, setMachinePicker] = useState<{ id?: string; request: string }>();
  const [sessionPage, setSessionPage] = useState<SessionPage>();
  const [assigning, setAssigning] = useState<LiveTerminalSelection>();
  const assignTrigger = useRef<HTMLElement | null>(null);
  const [liveTerminal, setLiveTerminal] = useState<LiveTerminalSelection | null>(null);
  const [livePaneFocus, setLivePaneFocus] = useState<{ leaf: string; request: string }>();
  const focusedSessionBySpace = useRef(new Map<string, string>());
  const lastLiveBySpace = useRef(new Map<string, string>());
  const attachRequest = useRef<AbortController | undefined>(undefined);
  const liveCloseFocus = useRef<HTMLElement | null>(null);
  const [peek, setPeek] = useState<{ id: string; coreId: string }>();
  const peekTrigger = useRef<HTMLElement | null>(null);
  const sessionFilter = useRef<HTMLButtonElement | null>(null);
  const savingSpace = useRef(false);
  const [isSavingSpace, setSavingSpace] = useState(false);
  const [remoteFocus, setRemoteFocus] = useState<{ id: string; request: string; retainNavigationFocus?: boolean }>();
  const [palette, setPalette] = useState<"commands" | "search" | null>(null);
  const [searchAgents, setSearchAgents] = useState<AgentSelection[]>([]);
  const [presetStatus, setPresetStatus] = useState<string>();
  const workspaceFileBrowsing = useRef(new Map<string, WorkspaceFileBrowsing>());
  const [workspaceChangeBrowsing, setWorkspaceChangeBrowsing] = useState<Record<string, WorkspaceChangeBrowsing>>({});
  // Graph browsing is disposable read state, not a workspace change draft.
  const [graphBrowsing, setGraphBrowsing] = useState<{
    revision: number;
    selections: Record<string, CommitGraphSelection>;
  }>({ revision: 0, selections: {} });
  const auxiliaryScroll = useRef(new Map<string, number>());
  const [fileLink, setFileLink] = useState<{ path: string; line?: number; request: string; scope: string }>();
  useEffect(() => {
    if (!workspaceActive) return;
    return onWorkbenchCommand((command) => {
      if (command === "search" || command === "commands") setPalette(command);
      else setAux(command);
    });
  }, [workspaceActive]);
  const [showReview, setShowReview] = useState(false);
  const [terminalControls, setTerminalControls] = useState(() => new Map<string, TerminalControl>());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const desktop = Boolean(host());
  const sessions = useCapability<(Session & { taskRun?: { taskId: string; runId: string } })[]>(
    "homecli.sessions.list",
    {},
    { enabled: desktop || !!spaces.data?.length },
  );
  // Task directories are session locations, not registered launch targets.
  const temporary = useMemo(() => {
    const result = new Map<string, Space>();
    if (desktop)
      for (const session of sessions.data ?? []) {
        if (
          !/^space-task[a-f0-9]{32}$/.test(session.spaceId) ||
          !session.controlled ||
          !session.cwd ||
          !session.generation ||
          !session.terminalId ||
          result.has(session.spaceId)
        )
          continue;
        result.set(session.spaceId, {
          id: session.spaceId,
          name: session.cwd.split(/[\\/]/).filter(Boolean).at(-1) ?? session.cwd,
          root: session.cwd,
          machineId: spaces.data?.[0]?.machineId ?? "",
          createdAt: session.createdAt ?? "",
          hidden: false,
          revision: 1,
          colorSlot: 0,
          binding: { status: "bound" },
        });
      }
    return result;
  }, [desktop, sessions.data, spaces.data]);
  const taskSpace = spaceId && desktop ? temporary.get(spaceId) : undefined;
  const availableSpaces = spaces.data ?? [];
  const visibleSpaces = availableSpaces.filter(({ hidden }) => !hidden);
  // On the browser's root route the first workspace may be implicit. Opening one of
  // its panes publishes an explicit locator before a sidebar selection ever occurs.
  const routedSpace = browserNavigation && browserTarget ? parseWorkspaceLocation(browserTarget)?.spaceId : undefined;
  const space =
    restoring || spaceId === "" || (browserNavigation && browserTarget === undefined)
      ? null
      : (taskSpace ??
        visibleSpaces.find((s) => s.id === (routedSpace ?? spaceId)) ??
        ((browserNavigation && browserTarget) || spaceId?.startsWith("space-task")
          ? null
          : (visibleSpaces[0] ?? null)));
  const boundSpace = !taskSpace && spaceCanLaunch(space);
  const workspace = useCapability<WorkspaceView>(
    "homecli.layout.local.get",
    { spaceId: space?.id },
    { enabled: Boolean(space) },
  );
  const detected = useCapability<Detected[]>("homecli.runtime.catalog.detect", {});
  const agentSettings = useCapability<{ settings: AgentSettingsFile }>("homecli.runtime.settings.get", {});
  const core = useCapability<{ state: string; version: string | null }>("homecli.runtime.coreStatus", {});
  const refresh = () =>
    qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("homecli."),
    });
  const hosts = useCapability<{
    engineHost: string;
    core?: { id: string; version: string } | null;
    machines: MachineStatus[];
    local?: { os: string; keepsRunningAfterLogout: boolean | null };
  }>("homecli.machines.list", {}, { enabled: workspaceActive });
  const shellDisplay = hosts.data?.local?.os === "win32" ? windowsShellDisplay : undefined;
  const remoteSpaces = useCapability<Space[]>("homecli.workspaces.list", {}, { enabled: desktop && workspaceActive });
  const remote = remoteSpaces.data?.find(({ id, hidden }) => id === remoteId && !hidden);
  const machine = hosts.data?.machines.find(({ id }) => id === remote?.machineId);
  const knownMachines = useRef(new Set<string>());
  useEffect(() => {
    if (!hosts.isSuccess || !hosts.data?.core || hosts.isFetching) return;
    const next = new Set(hosts.data.machines.map((row) => row.id));
    const selected = liveTerminal?.agent.machineId ?? remote?.machineId;
    if (selected && knownMachines.current.has(selected) && !next.has(selected))
      selectSpace(visibleSpaces.find((item) => spaceCanLaunch(item))?.id ?? "");
    knownMachines.current = next;
  }, [hosts.data, hosts.isSuccess, hosts.isFetching, remote?.machineId, liveTerminal?.agent.machineId]);
  const remoteOnline = !hosts.isError && machine?.state === "connected";
  const scope = { spaceId: remote?.id, spaceRevision: remote?.revision };
  const targetView = useCapability<WorkspaceView>("homecli.layout.get", scope, {
    enabled: !!remote && spaceCanLaunch(remote),
  });
  useEffect(() => {
    if (remote?.id && remoteOnline) void targetView.refetch();
  }, [remote?.id, remoteOnline, machine?.name, hosts.data?.core?.id, targetView.refetch]);
  const toolSpace = remoteId ? (remote ?? null) : space;
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  useEffect(() => {
    if (requestedSession) {
      setRestoring(false);
      return;
    }
    if (
      !restoring ||
      browserLocationRestored.current ||
      !spaces.isSuccess ||
      (desktop && ((!remoteSpaces.isSuccess && !remoteSpaces.isError) || (!hosts.isSuccess && !hosts.isError)))
    )
      return;
    const saved = readSpaceSelection(engine.vaultId);
    const local = restoreSpaceSelection(saved, spaces.data);
    const target = restoreSpaceSelection(
      saved,
      (remoteSpaces.data ?? []).filter((item) => hosts.data?.machines.some(({ id }) => id === item.machineId)),
    );
    if (target) setRemoteId(target);
    else setSpaceId(local ?? "");
    setRestoring(false);
  }, [
    requestedSession,
    restoring,
    desktop,
    engine.vaultId,
    spaces.isSuccess,
    spaces.data,
    remoteSpaces.isSuccess,
    remoteSpaces.isError,
    remoteSpaces.data,
    hosts.isSuccess,
    hosts.isError,
    hosts.data,
  ]);
  useEffect(() => {
    if (!restoring && !taskSpace && workspaceActive && (toolSpace || spaceId === ""))
      rememberSpaceSelection(engine.vaultId, toolSpace?.id ?? "");
  }, [restoring, taskSpace, workspaceActive, engine.vaultId, toolSpace?.id, spaceId]);
  const scopedSpace = !desktop && !spaces.isError && spaceCanLaunch(toolSpace) ? toolSpace : null;
  const scopedAgents = useAgentTree(scopedSpace, workspaceActive);
  const liveAgents = useLiveAgents(desktop && workspaceActive);
  const derivedSpaces = liveAgents.data?.spaces ?? [];
  const scopedSpaceId = scopedAgents.isSuccess ? scopedSpace?.id : undefined;
  const lastAgentRows = desktop
    ? (liveAgents.data?.agents ?? [])
    : scopedSpaceId
      ? (scopedAgents.data ?? []).filter((agent) => agent.spaceId === scopedSpaceId)
      : [];
  const { agents: agentRows, acknowledge } = useAgentResults(
    desktop && liveAgents.isError ? lastAgentRows.map((agent) => ({ ...agent, offline: true })) : lastAgentRows,
  );
  const allSpaces = [...availableSpaces, ...(remoteSpaces.data ?? [])];
  const hiddenSpaceIds = new Set(allSpaces.filter(({ hidden }) => hidden).map(({ id }) => id));
  const visibleAgents = agentRows.filter(({ spaceId }) => !spaceId || !hiddenSpaceIds.has(spaceId));
  const peekAgent =
    peek && peek.coreId === liveAgents.data?.coreId
      ? visibleAgents.find((agent) => agent.id === peek.id && !agent.offline && agent.activity !== "ended")
      : undefined;
  const directoryMachines = new Map(derivedSpaces.map(({ id, machineId }) => [id, machineId ?? "local"]));
  const looseCounts = new Map<string, number>();
  for (const agent of visibleAgents) {
    const machineId = agent.spaceId && directoryMachines.get(agent.spaceId);
    if (machineId) looseCounts.set(machineId, (looseCounts.get(machineId) ?? 0) + 1);
  }
  const sessionMachines = [
    { id: "local", name: "本机", state: core.data?.state === "connected" ? "connected" : "disconnected" },
    ...(hosts.data?.machines ?? []).map(({ id, name, state }) => ({ id, name, state })),
  ];
  const branches = useCapability<{ branch: string } | null>(
    remote ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary",
    { spaceId: toolSpace?.id, spaceRevision: toolSpace?.revision },
    { enabled: spaceCanLaunch(toolSpace) && (!remote || remoteOnline) },
  );
  usePolling(hosts.refetch, workspaceActive ? 3000 : false);
  const onCoreReady = useCallback(() => {
    void qc.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === engine.vaultId &&
        ["homecli.machines.list", "homecli.sessions.live", "homecli.runtime.coreStatus"].includes(String(queryKey[1])),
    });
  }, [engine.vaultId, qc]);
  const templates = useCapability<{ name: string; description: string; error?: string }[]>(
    "homecli.sessions.templates",
    { spaceId: toolSpace?.id, spaceRevision: toolSpace?.revision },
    { enabled: !!toolSpace && desktop && (palette === "commands" || !!menu) },
  );
  useEffect(() => {
    if (palette !== "search" || desktop) return;
    const controller = new AbortController();
    setSearchAgents([]);
    const candidates = [...(spaces.data ?? []), ...(remoteSpaces.data ?? [])]
      .filter((entry) => !entry.hidden && entry.id !== toolSpace?.id)
      .slice(0, 12);
    void Promise.all(
      candidates.map(async (space) => {
        try {
          const agents = await engine.call<WorkbenchAgent[]>(
            "homecli.sessions.agents",
            { spaceId: space.id, spaceRevision: space.revision },
            { signal: controller.signal },
          );
          return agents.map((agent) => ({ space, agent }));
        } catch {
          return [];
        }
      }),
    ).then((results) => {
      if (!controller.signal.aborted) setSearchAgents(results.flat());
    });
    return () => controller.abort();
  }, [desktop, engine, palette, spaces.data, remoteSpaces.data, toolSpace?.id]);

  useEffect(() => {
    if (!workspaceActive) return;
    const key = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey
      )
        return;
      const key = event.key.toLowerCase();
      if (!(key === "k" && !event.shiftKey) && !(event.shiftKey && (key === "p" || key === "n"))) return;
      if (
        document.querySelector("dialog[open]") ||
        (event.target instanceof Element && event.target.closest(".xterm, input, textarea, [contenteditable=true]"))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (key === "k") setPalette("search");
      else if (key === "p") setPalette("commands");
      else openNewSpace(remote ? machine : undefined);
    };
    window.addEventListener("keydown", key, { capture: true });
    return () => window.removeEventListener("keydown", key, { capture: true });
  }, [workspaceActive, remote, machine, openNewSpace]);
  const view = space && workspace.data?.spaceId === space.id ? workspace.data : undefined;
  const recovery = space ? recoveries[space.id] : null;
  const tabKey = (id: string) => JSON.stringify([space?.machineId, space?.id, space?.revision, id]);
  const focusSpaceId = space?.id;
  const savedFocus = useMemo(
    () =>
      focusSpaceId && view ? resolveSavedFocus(view.layout, readSpaceFocus(engine.vaultId, focusSpaceId)) : undefined,
    [engine.vaultId, focusSpaceId, view],
  );
  const inSpace = space ? (selections[space.id] ?? (savedFocus ? { ...savedFocus, zoom: null } : null)) : null;
  const tabOrder = view?.layout.tabs ?? [];
  const visibleTabs = tabOrder;
  const tab = browserRestore
    ? undefined
    : (visibleTabs.find(({ id }) => id === inSpace?.tab) ??
      visibleTabs.find(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId !== null)) ??
      visibleTabs[0]);
  const openLeaves = tab ? leaves(tab.pane) : [];
  const remembered = tab?.id === inSpace?.tab ? inSpace : tab && focusByTab.current.get(tabKey(tab.id));
  const currentLeaf = openLeaves.find(({ id }) => id === remembered?.leaf) ?? openLeaves[0];
  const currentPaneTarget: WorkspaceTarget | null =
    tab && currentLeaf
      ? { kind: "leaf", tab: tab.id, leaf: currentLeaf.id, ...(currentLeaf.sessionId && { direction: "right" }) }
      : null;
  useWebSelection(
    "homecli",
    browserTarget ?? null,
    restoreBrowserTarget,
    !desktop && workspaceActive && (spaces.isSuccess || spaces.isError),
  );
  useLayoutEffect(() => {
    if (!browserRestore || browserRestore.unavailable || space?.id !== browserRestore.location.spaceId) return;
    const location = browserRestore.location;
    if (location.kind === "space") return;
    if (!workspace.isError && !sessions.isError && (!view || view.spaceId !== space.id || !sessions.isSuccess)) return;
    const session = location.sessionId
      ? sessions.data?.find(({ id, spaceId }) => id === location.sessionId && spaceId === space.id)
      : undefined;
    const savedTab = location.kind === "pane" ? view?.layout.tabs.find(({ id }) => id === location.tab) : undefined;
    const emptyPane =
      location.kind === "pane" &&
      !location.sessionId &&
      savedTab &&
      leaves(savedTab.pane).some(({ id, sessionId }) => id === location.leaf && sessionId === null)
        ? { tab: location.tab, leaf: location.leaf }
        : undefined;
    const placement = session && view ? locatePane(view.layout, session.id) : emptyPane;
    if (!workspace.isError && !sessions.isError && (placement || session)) {
      setBrowserRestore(undefined);
      if (placement) {
        tabFocus(placement.tab, placement.leaf, session ? session.id : null, null, false);
      } else if (session) openUnplaced(session);
    } else {
      setBrowserRestore({ location, unavailable: true });
      setError("链接中的会话或分栏当前不可用。");
    }
  }, [browserRestore, space, sessions.data, sessions.isSuccess, sessions.isError, view, workspace.isError]);
  useEffect(() => {
    if (workspaceActive && space && !remoteId && tab && currentLeaf)
      rememberSpaceFocus(engine.vaultId, space.id, {
        tab: tab.id,
        leaf: currentLeaf.id,
        sessionId: currentLeaf.sessionId,
      });
  }, [workspaceActive, engine.vaultId, space?.id, remoteId, tab?.id, currentLeaf?.id, currentLeaf?.sessionId]);
  const canCheckWorktrees = workspaceActive && desktop && !!branches.data && (!remote || remoteOnline);
  const checkoutListing = useProjectWorktrees(toolSpace, !!remote, canCheckWorktrees);
  const refreshCheckouts = checkoutListing.refetch;
  useEffect(() => {
    if (aux && toolSpace?.id && canCheckWorktrees) void refreshCheckouts({ cancelRefetch: false });
  }, [aux, toolSpace?.id, toolSpace?.revision, canCheckWorktrees, refreshCheckouts]);
  const detached =
    !remote &&
    active &&
    placementIntent?.id === active &&
    placementIntent.navigation === navigation.current &&
    placementIntent.spaceId === space?.id &&
    view &&
    !locatePane(view.layout, active)
      ? active
      : null;
  const localId = detached ?? currentLeaf?.sessionId;
  const localSession = space && sessions.data?.find(({ id, spaceId }) => id === localId && spaceId === space.id);
  const paneContext: PaneContext | undefined = liveTerminal
    ? {
        leaf: liveTerminal.agent.id,
        sessionId: liveTerminal.agent.sessionId ?? liveTerminal.agent.id,
        cwd: liveTerminal.agent.cwd,
      }
    : remote
      ? focusedTargetPane?.spaceId === remote.id
        ? focusedTargetPane.pane
        : undefined
      : detached || currentLeaf
        ? {
            leaf: detached ? `session:${detached}` : currentLeaf!.id,
            sessionId: localId ?? null,
            cwd: localSession?.cwd,
            generation: localSession?.generation,
          }
        : undefined;
  const observedDirectory = paneContext?.cwd;
  const explicitCheckout =
    checkoutSelection?.spaceId === toolSpace?.id && checkoutSelection?.spaceRevision === toolSpace?.revision
      ? checkoutSelection?.worktree
      : undefined;
  const projectTrees = checkoutListing.data?.worktrees;
  const checkout = paneCheckout(toolSpace?.root ?? "", observedDirectory, projectTrees, explicitCheckout);
  const { tree: currentCheckout, checkoutRoot } = checkout;
  const checkoutPending =
    !explicitCheckout &&
    ((checkout.unavailable && checkoutListing.isFetching) ||
      Boolean(
        paneContext?.sessionId &&
        !observedDirectory &&
        (remote ? remoteOnline : !sessions.isSuccess && !sessions.isError),
      ) ||
      Boolean(
        remote &&
        !paneContext &&
        targetView.data?.layout.tabs.some(({ pane }) => leaves(pane).some(({ sessionId }) => sessionId)),
      ));
  const checkoutUnavailable =
    checkout.unavailable ||
    checkoutPending ||
    Boolean(checkoutRoot && checkoutListing.isError) ||
    Boolean(paneContext?.sessionId && !observedDirectory && !explicitCheckout);
  const toolKey = toolSpace ? paneToolKey(engine.vaultId, toolSpace, paneContext, checkoutRoot) : "";
  const historyMemory = useRef(new Map<string, HistoryMemory>());
  const sidebarId = useId();
  const inspectorId = useId();
  const body = useRef<HTMLDivElement>(null);
  const [bodySize, setBodySize] = useState({ width: 0, gutter: 0 });
  const { width: bodyWidth, gutter: inspectorGutter } = bodySize;
  const [sidebarWidth, setSidebarWidth] = useState(232);
  const [inspectorWidth, setInspectorWidth] = useState(310);
  const toolsKey = JSON.stringify(["homecli.tools", engine.vaultId, toolSpace?.machineId, toolSpace?.id]);
  const [restoredTools, setRestoredTools] = useState("");
  useLayoutEffect(() => {
    if (!toolSpace || restoredTools === toolsKey) return;
    let saved: { width?: number; open?: AuxiliaryView } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(toolsKey) ?? "null");
    } catch {}
    setInspectorWidth(typeof saved?.width === "number" ? Math.max(220, Math.min(saved.width, 560)) : 310);
    setAux(spaceViews.find((item) => item.id === saved?.open)?.id ?? null);
    setShowReview(false);
    setRestoredTools(toolsKey);
  }, [toolsKey, restoredTools, toolSpace]);
  useEffect(() => {
    if (!toolSpace || toolsKey !== restoredTools) return;
    try {
      localStorage.setItem(toolsKey, JSON.stringify({ width: inspectorWidth, open: aux }));
    } catch {}
  }, [aux, toolsKey, restoredTools, toolSpace, inspectorWidth]);
  useLayoutEffect(() => {
    const element = body.current!;
    const measure = () => {
      const width = element.clientWidth;
      const gutter = Number.parseFloat(getComputedStyle(element).columnGap) || 0;
      setBodySize((previous) =>
        previous.width === width && previous.gutter === gutter ? previous : { width, gutter },
      );
    };
    const observer = new ResizeObserver(measure);
    const pointer = element.ownerDocument.defaultView?.matchMedia?.("(pointer: coarse)");
    observer.observe(element);
    pointer?.addEventListener?.("change", measure);
    measure();
    return () => {
      observer.disconnect();
      pointer?.removeEventListener?.("change", measure);
    };
  }, []);
  const directoryScope = [
    engine.vaultId,
    engine.connectionGeneration,
    remote ? "target" : "local",
    toolSpace?.machineId,
    toolSpace?.id,
    toolSpace?.revision,
    checkoutRoot ?? toolSpace?.root,
  ];
  const graphCoreId = hosts.data?.core?.id;
  const directoryKey = JSON.stringify([...directoryScope, graphCoreId]);
  // 本机记录来自目录。Core 信息晚到时重新核对来源，仍从同一目录恢复浏览位置。
  const localHistoryKey = JSON.stringify(directoryScope);
  // Distinguish the user's open intent from a read's fully identified source.
  // Only an unknown local Core becoming known can preserve that intent.
  const graphIntentKey = JSON.stringify([localHistoryKey, toolSpace?.root, toolKey]);
  const [graphScope, setGraphScope] = useState<{
    intentKey: string;
    coreId: string | undefined;
    review: boolean;
    trigger: HTMLButtonElement;
  }>();
  const graphReturn = useRef<typeof graphScope>(undefined);
  const graphKey = JSON.stringify([graphIntentKey, graphCoreId]);
  const adoptingLocalCore =
    !remote && !!graphScope && graphScope.coreId === undefined && graphCoreId !== undefined && hosts.isSuccess;
  const graphShown =
    !!graphScope &&
    graphScope.intentKey === graphIntentKey &&
    (graphScope.coreId === graphCoreId || adoptingLocalCore) &&
    !(remote ? remoteSpaces.isError : spaces.isError) &&
    !sessionPage &&
    (graphScope.review ? showReview : aux === "changes") &&
    !checkoutUnavailable &&
    spaceCanLaunch(toolSpace);
  // A newly known source gets its own graph and selection; no unknown-source
  // result is transferred. The keyed graph aborts its old reads on unmount.
  const graphMemoryKey = JSON.stringify([
    directoryKey,
    toolSpace?.root,
    checkoutListing.data?.repository,
    graphScope?.review,
  ]);
  const graphSelection = graphBrowsing.selections[graphMemoryKey];
  const overlay = bodyWidth > 0 && bodyWidth < 600;
  const maxInspector = Math.min(560, Math.max(220, bodyWidth - inspectorGutter - 320));
  const inspector = overlay ? Math.min(bodyWidth, inspectorWidth) : Math.min(maxInspector, inspectorWidth);
  function openGraph(trigger: HTMLButtonElement, review: boolean) {
    setGraphScope({ intentKey: graphIntentKey, coreId: graphCoreId, review, trigger });
  }
  const graphConnected = remote ? remoteOnline : !core.isError && core.data?.state === "connected";
  const graphMachineState = graphConnected
    ? "connected"
    : machine && machine.state !== "connected"
      ? machine.state
      : "disconnected";
  useLayoutEffect(() => {
    if (graphScope && !graphShown) setGraphScope(undefined);
    else if (graphScope && adoptingLocalCore)
      // Latch the first identified Core; subsequent replacement/loss is not
      // an unknown-to-known transition and cannot carry this intent forward.
      setGraphScope((current) => (current === graphScope ? { ...current, coreId: graphCoreId } : current));
    // Return focus as soon as the inspector is unhidden. A later frame could dismiss a newly opened pane menu.
    const pending = graphReturn.current;
    graphReturn.current = undefined;
    if (
      !graphScope &&
      workspaceActive &&
      pending?.intentKey === graphIntentKey &&
      pending.coreId === graphCoreId &&
      pending.trigger.isConnected
    ) {
      pending.trigger.focus({ preventScroll: true });
    }
  }, [graphScope, graphShown, graphIntentKey, graphCoreId, adoptingLocalCore, workspaceActive]);
  function closeGraph() {
    graphReturn.current = graphScope;
    setGraphScope(undefined);
  }
  useEngineEvents((event) => {
    if (event.vaultId !== engine.vaultId) return;
    // EngineProvider emits this same event for a real stream epoch change,
    // history gap or policy change. Ordinary reconnect alone emits none.
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    graphReturn.current = undefined;
    setGraphScope(undefined);
    setGraphBrowsing((previous) => ({ revision: previous.revision + 1, selections: {} }));
  });
  const currentToolKey = useRef(toolKey);
  const [toolCounts, setToolCounts] = useState<
    Partial<Record<CountedTool, { scope: string; count: number | undefined }>>
  >({});
  const rememberToolCount = useCallback(
    (tool: CountedTool, count: number | undefined) => {
      if (currentToolKey.current !== toolKey) return;
      setToolCounts((previous) =>
        previous[tool]?.scope === toolKey && previous[tool].count === count
          ? previous
          : { ...previous, [tool]: { scope: toolKey, count } },
      );
    },
    [toolKey],
  );
  const countFiles = useCallback((count: number | undefined) => rememberToolCount("files", count), [rememberToolCount]);
  const countChanges = useCallback(
    (count: number | undefined) => rememberToolCount("changes", count),
    [rememberToolCount],
  );
  const countReviewComments = useCallback(
    (count: number | undefined) => rememberToolCount("review", count),
    [rememberToolCount],
  );
  const countFor = (tool: CountedTool) => (toolCounts[tool]?.scope === toolKey ? toolCounts[tool].count : undefined);
  useLayoutEffect(() => {
    currentToolKey.current = toolKey;
  }, [toolKey]);
  const selectedLink = fileLink?.scope === toolKey ? fileLink : undefined;
  const checkoutLanding =
    explicitCheckout && explicitCheckout.root !== worktreeForDirectory(projectTrees ?? [], observedDirectory)?.root
      ? currentCheckout
      : undefined;
  const moving = moveSource?.spaceId === space?.id ? moveSource : null;
  const zoom = openLeaves.find(({ id }) => id === remembered?.zoom)?.id ?? null;
  const directoryFocus = useRef(new Map<string, string>());
  const focusKey = (item: Space, root: string) =>
    JSON.stringify([engine.vaultId, hosts.data?.core?.id, item.machineId, item.id, item.revision, root]);
  useLayoutEffect(() => {
    if (!workspaceActive || !toolSpace || !paneContext?.sessionId || !observedDirectory || checkoutUnavailable) return;
    const actual = worktreeForDirectory<{ root: string }>(
      projectTrees ?? [{ root: toolSpace.root }],
      observedDirectory,
    );
    if (actual) directoryFocus.current.set(focusKey(toolSpace, actual.root), paneContext.sessionId);
  }, [workspaceActive, toolSpace, paneContext?.sessionId, observedDirectory, projectTrees, checkoutUnavailable]);
  const writable = Boolean(view?.writable && !busy && !workspace.isError);
  const editable = writable && !workspace.isFetching;
  const canOpenLocalLaunch = writable && boundSpace && !checkoutUnavailable;
  if (tab && !visitedTabs.has(tab.id)) setVisitedTabs(new Set([...visitedTabs, tab.id]));
  const cached = tabOrder.filter(({ id }) => id !== tab?.id && visitedTabs.has(id)).flatMap(({ pane }) => leaves(pane));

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
      setSelections((previous) => ({
        ...previous,
        [moving.spaceId]: { tab: moving.tab, leaf: moving.leaf.id, zoom: null },
      }));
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

  const focusPlacedPane = useCallback(() => {
    if (!focusTarget || !workspaceActive) return;
    const pane = [...(body.current?.querySelectorAll<HTMLElement>("[data-pane-id]") ?? [])].find(
      (element) => element.dataset.paneId === focusTarget,
    );
    if (!pane || pane.hidden || pane.closest("[inert], [hidden]")) return;
    if (pane.ownerDocument.querySelector("dialog[data-testid='launch-menu'][open]")) return;
    (pane.querySelector<HTMLElement>(".xterm-helper-textarea") ?? pane).focus({ preventScroll: true });
    if (pane.contains(pane.ownerDocument.activeElement)) setFocusTarget(null);
  }, [focusTarget, workspaceActive]);
  useLayoutEffect(focusPlacedPane, [focusPlacedPane, tab]);

  useLayoutEffect(() => {
    const pending = pendingLaunchFocus.current;
    if (!pending?.trigger) return;
    const trigger = pending.trigger;
    const document = trigger.ownerDocument;
    // A dismissed dialog can still contain the focused input until React unmounts it.
    const hasOtherFocus = (target: EventTarget | null) => {
      if (
        !(target instanceof Element) ||
        target === trigger ||
        target === document.body ||
        target === document.documentElement
      )
        return false;
      const dialog = target.closest<HTMLDialogElement>("dialog[data-testid='launch-menu']");
      return !dialog || (dialog.open && !dialog.hasAttribute("data-closing"));
    };
    if (
      menu ||
      !workspaceActive ||
      pending.navigation !== navigation.current ||
      !trigger.isConnected ||
      trigger.closest("[hidden], [inert]") ||
      hasOtherFocus(document.activeElement)
    ) {
      pendingLaunchFocus.current = null;
      return;
    }
    // The invoker can become available again after the dialog closes.
    if (!trigger.disabled) {
      pendingLaunchFocus.current = null;
      trigger.focus({ preventScroll: true });
      return;
    }
    const cancelOnFocusMove = (event: FocusEvent) => {
      if (hasOtherFocus(event.target)) pendingLaunchFocus.current = null;
    };
    document.addEventListener("focusin", cancelOnFocusMove);
    return () => document.removeEventListener("focusin", cancelOnFocusMove);
  });

  const dismissMenu = (restore = true) => {
    pendingLaunchFocus.current = restore ? menu : null;
    setMenu(null);
  };

  useEffect(
    () =>
      onOpenAgentSessionRequest((request) => {
        if (request.vaultId !== engine.vaultId) return;
        ++navigation.current;
        setRemoteId(null);
        clearLiveTerminal();
        setSessionPage(undefined);
        setRequestedSession(request);
        setSpaceId(request.spaceId);
        setMenu(null);
        setMoveSource(null);
        setError(null);
        void qc.invalidateQueries({
          predicate: (q) =>
            q.queryKey[0] === engine.vaultId &&
            ["homecli.sessions.list", "homecli.layout.local.get"].includes(String(q.queryKey[1])),
        });
      }),
    [engine.vaultId, qc],
  );

  useEffect(() => {
    if (!requestedSession || spaces.isFetching || !spaces.data) return;
    if (sessions.isFetching || (requestedSession.spaceId.startsWith("space-task") && sessions.isLoading)) return;
    if (
      !temporary.has(requestedSession.spaceId) &&
      !spaces.data.some((item) => item.id === requestedSession.spaceId && !item.hidden && spaceCanLaunch(item))
    ) {
      setError("原会话的工作区已不可用");
      setRequestedSession(null);
      return;
    }
    if (space?.id !== requestedSession.spaceId || sessions.isFetching || workspace.isFetching) return;
    if (sessions.isError || workspace.isError) {
      setError("无法核对原会话，请刷新工作区。");
      setRequestedSession(null);
      return;
    }
    if (!sessions.isSuccess || !workspace.isSuccess || !view) return;
    const session = sessions.data?.find(
      ({ id, spaceId }) => id === requestedSession.sessionId && spaceId === requestedSession.spaceId,
    );
    const exact = requestedSession.exact;
    if (exact) {
      const placement = locatePane(view.layout, exact.sessionId);
      if (
        session?.state !== "running" ||
        session.terminalId !== exact.terminalId ||
        session.generation !== exact.generation
      ) {
        setError("原会话已变化，请从历史重新查询");
      } else if (placement) {
        tabFocus(placement.tab, placement.leaf, session.id);
        setFocusTarget(placement.leaf);
        setLivePaneFocus({ leaf: placement.leaf, request: createRequestId() });
      } else if (exact.tab === null && exact.leaf === null) {
        openUnplaced(session);
      } else setError("原会话的分栏已变化，请从历史重新查询");
    } else if (!session) setError("未找到原会话。可以重连后从任务重试定位。");
    else {
      const placement = sessionPlacement(view.layout, session.id);
      if (placement) {
        tabFocus(placement.tab, placement.leaf, session.id);
        setFocusTarget(placement.leaf);
      } else openUnplaced(session);
    }
    setRequestedSession(null);
  }, [
    requestedSession,
    temporary,
    sessions.isLoading,
    spaces.data,
    spaces.isFetching,
    space?.id,
    sessions.data,
    sessions.isSuccess,
    sessions.isFetching,
    sessions.isError,
    view,
    workspace.isSuccess,
    workspace.isFetching,
    workspace.isError,
  ]);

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
    const key = queryKey(engine.vaultId, "homecli.layout.local.get", { spaceId: saved.spaceId });
    await qc.cancelQueries({ queryKey: key, exact: true });
    qc.setQueryData<WorkspaceView>(key, (previous) =>
      previous && previous.version > saved.version ? previous : saved,
    );
    void qc.invalidateQueries({ queryKey: key, exact: true });
  }

  function startTarget(target: WorkspaceTarget, trigger?: HTMLButtonElement): LaunchIntent | null {
    // Opening the form uses the selected Space's last confirmed layout. Submission checks its version.
    if (!space || !view || !canOpenLocalLaunch || writeReceipt.current) return null;
    if (!trigger && !editable) return null;
    const split =
      target.kind === "leaf" && target.direction
        ? target
        : currentLeaf?.sessionId && currentPaneTarget?.kind === "leaf"
          ? currentPaneTarget
          : null;
    const splitSession = target.kind === "leaf" ? openLeaves.find(({ id }) => id === target.leaf)?.sessionId : null;
    const cwd = splitSession ? list.find(({ id }) => id === splitSession)?.cwd : undefined;
    const selected = cwd ? paneCheckout(space.root, cwd, projectTrees) : checkout;
    if (selected.unavailable || (splitSession && !cwd)) return null;
    const selectedRoot = selected.checkoutRoot;
    // A manually selected checkout always starts at its root. The local host accepts
    // subdirectories only for the primary Space, and validates the real path again.
    const inherit =
      !explicitCheckout &&
      !selectedRoot &&
      target.kind === "tab" &&
      observedDirectory &&
      observedDirectory !== space.root &&
      worktreeForDirectory([{ root: space.root }], observedDirectory) &&
      !observedDirectory
        .replaceAll("\\", "/")
        .split("/")
        .some((part) => part === "." || part === "..");
    const intent: LaunchIntent = {
      space,
      view,
      target,
      split,
      ...(inherit && { cwd: observedDirectory }),
      navigation: navigation.current,
      id: createRequestId(),
      ...(selectedRoot && { checkoutRoot: selectedRoot }),
    };
    return trigger ? { ...intent, trigger } : intent;
  }

  async function launch(intent: LaunchIntent, provider: string, options: LaunchParameters = {}) {
    if (writeReceipt.current) return;
    const { space, target, id } = intent;
    const stay = () => navigation.current === intent.navigation;
    const finish = beginWrite();
    let confirmed = false;
    setMenu(null);
    setError(null);
    setNotice(null);
    try {
      const { history, template, ...settings } = options;
      const capability = history
        ? "homecli.history.workspaceLaunch"
        : template
          ? "homecli.sessions.launchTemplate"
          : "homecli.sessions.launchInWorkspace";
      const result = await engine.call<WorkspaceLaunchView>(
        capability,
        {
          spaceId: space.id,
          spaceRevision: space.revision,
          baseVersion: intent.view.version,
          requestId: id,
          target,
          ...(template ? { template } : { provider }),
          ...(intent.checkoutRoot && { checkoutRoot: intent.checkoutRoot }),
          ...(intent.cwd &&
            !intent.checkoutRoot &&
            !history &&
            !template &&
            target.kind === "tab" && { cwd: intent.cwd }),
          ...settings,
          ...history,
        },
        { write: true },
      );
      setRecoveries((previous) =>
        previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous,
      );
      await rememberWorkspace(result.workspace);
      confirmed = result.placement !== null;
      if (stay()) {
        if (history) {
          if (space.id !== view?.spaceId) selectSpace(space.id);
          setCheckoutSelection(undefined);
          if (overlay) setAux(null);
        }
        setActive(result.sessionId);
        if (result.placement) {
          const { tab, leaf } = result.placement;
          if (!desktop) setBrowserTarget(workspacePaneLocation(space.id, { tab, leaf, sessionId: result.sessionId }));
          setSelections((previous) => ({ ...previous, [space.id]: { tab, leaf, zoom: null } }));
          setFocusTarget(leaf);
        } else setNotice(`原终端 ${result.receipt.address} 已核对。`);
      }
    } catch (e) {
      const outcome =
        e instanceof CapabilityError
          ? e.code === "RUN_UNKNOWN" || e.code === "INTERNAL"
            ? "unknown"
            : e.details?.["reason"] === "confirmed_not_created"
              ? "not-created"
              : null
          : "unknown";
      if (outcome) {
        const { trigger: _trigger, ...original } = intent;
        setRecoveries((previous) => ({
          ...previous,
          [space.id]: { intent: original, provider, options, outcome },
        }));
      } else {
        setRecoveries((previous) =>
          previous[space.id]?.intent.id === id ? { ...previous, [space.id]: null } : previous,
        );
      }
      if (stay()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      finish(confirmed);
      void refresh();
    }
  }

  function planHistory({ source: selection, owner }: HistoryRow, action: HistoryAction, leaf = currentLeaf?.id) {
    if (!("historyId" in selection) || !space || !view || !editable || space.machineId !== owner.space.machineId)
      return null;
    const options = { history: { ...selection, action } };
    const navigationId = navigation.current;
    const sameSpace = space.id === owner.space.id;
    const sameRoot = sameSpace && owner.root === (checkoutRoot ?? space.root);
    const start = async (target: WorkspaceTarget) => {
      const saved = sameSpace
        ? view
        : await engine.call<WorkspaceView>("homecli.layout.local.get", { spaceId: owner.space.id });
      if (
        currentToolKey.current !== toolKey ||
        navigation.current !== navigationId ||
        saved.spaceId !== owner.space.id ||
        !saved.writable
      )
        throw new Error("工作区已变化，请重新选择。");
      await launch(
        {
          space: owner.space,
          view: saved,
          checkoutRoot: owner.checkoutRoot,
          target,
          navigation: navigationId,
          id: createRequestId(),
        },
        selection.provider,
        options,
      );
    };
    return historyLaunchPlan(view, sameRoot ? leaf : undefined, start);
  }

  async function locateHistory(selection: HistorySelection, owner: HistorySource, signal: AbortSignal) {
    if (!space || space.machineId !== owner.space.machineId) return;
    const startedAt = navigation.current;
    const result = await engine.call<HistoryLocation>(
      "homecli.history.locate",
      { spaceId: owner.space.id, checkoutRoot: owner.checkoutRoot, ...selection },
      { signal },
    );
    signal.throwIfAborted();
    if (result.spaceId !== owner.space.id) throw new Error("原会话所在空间已变化。");
    if (navigation.current !== startedAt || currentToolKey.current !== toolKey) return;
    selectSpace(result.spaceId, false);
    if (!desktop) {
      setBrowserTarget(
        result.tab && result.leaf
          ? workspacePaneLocation(result.spaceId, { tab: result.tab, leaf: result.leaf, sessionId: result.sessionId })
          : [result.spaceId, "session", result.sessionId].join("/"),
      );
    }
    setRequestedSession({ spaceId: result.spaceId, sessionId: result.sessionId, exact: result });
    setAux(null);
    void qc.invalidateQueries({
      predicate: (q) =>
        q.queryKey[0] === engine.vaultId &&
        ["homecli.sessions.list", "homecli.layout.local.get"].includes(String(q.queryKey[1])),
    });
  }
  // Ctrl+T（macOS ⌘T）：新建普通终端。只在本模块激活时生效；终端获得焦点时不拦截（Claude Code 的 TUI 自己用 Ctrl+T）
  const newShell = useRef<() => void>(() => undefined);
  newShell.current = () => {
    const intent = startTarget({ kind: "tab" });
    if (intent) void launch(intent, "shell");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !workspaceActive ||
        remote ||
        e.defaultPrevented ||
        e.isComposing ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "t"
      )
        return;
      if (document.querySelector("dialog[open]") || (e.target instanceof Element && e.target.closest(".xterm"))) return;
      e.preventDefault();
      newShell.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [workspaceActive, remote]);
  async function act(cap: string, id: string, controlId?: string) {
    setError(null);
    if (controlId) setNotice(null);
    try {
      await engine.call(cap, { id, ...(controlId && { controlId }) }, { write: true });
      if (controlId) setNotice("已向原进程发送中断。");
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
    const id = setInterval(
      () =>
        void qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "homecli.sessions.list",
        }),
      5000,
    );
    return () => clearInterval(id);
  }, [anyRunning, engine.vaultId, qc]);
  const currentSession = detached ?? currentLeaf?.sessionId;
  const cur = list.find((s) => s.id === currentSession) ?? null;
  const reviewControl =
    currentLeaf?.sessionId === currentSession && currentLeaf ? terminalControls.get(currentLeaf.id) : undefined;

  function updateTerminalControl(viewId: string, control: TerminalControl | undefined) {
    setTerminalControls((previous) => {
      const next = new Map(previous);
      if (control) next.set(viewId, control);
      else next.delete(viewId);
      return next;
    });
  }

  function sessionStatus(s: Session) {
    const agent = agentRows.find(({ sessionId }) => sessionId === s.id);
    const activity =
      s.state === "exited" || s.state === "failed"
        ? "ended"
        : agent
          ? agentActivity(agent)
          : s.waiting?.active
            ? "action"
            : s.state === "running"
              ? "running"
              : "unknown";
    return { activity, label: s.state === "failed" ? t.failed : activityLabels[activity] };
  }

  const stateBadge = (s: Session) => <SessionMarker {...sessionStatus(s)} text />;

  function tabFocus(
    tabId: string,
    leafId: string,
    sessionId: string | null,
    zoomId: string | null = null,
    publish = true,
  ) {
    setPlacementIntent(undefined);
    if (space && sessionId) focusedSessionBySpace.current.set(space.id, sessionId);
    if (!space) return;
    if (publish && !desktop) {
      setBrowserRestore(undefined);
      if (!browserTarget || tabId !== tab?.id || leafId !== currentLeaf?.id || active !== sessionId)
        setBrowserTarget(workspacePaneLocation(space.id, { tab: tabId, leaf: leafId, sessionId }));
    }
    focusByTab.current.set(tabKey(tabId), { tab: tabId, leaf: leafId, zoom: zoomId });
    setSelections((previous) => {
      const remembered = previous[space.id];
      if (remembered?.tab === tabId && remembered.leaf === leafId && remembered.zoom === zoomId) return previous;
      return { ...previous, [space.id]: { tab: tabId, leaf: leafId, zoom: zoomId } };
    });
    setActive(sessionId);
  }

  type Destination = { tab: string; leaf: PaneLeaf };

  async function commitWorkspace(
    operation: () => Promise<WorkspaceView>,
    onSaved?: (view: WorkspaceView) => Destination | null,
    remember = rememberWorkspace,
  ) {
    if (writeReceipt.current) return false;
    const generation = navigation.current;
    const finish = beginWrite();
    let confirmed = false;
    setError(null);
    try {
      const view = await operation();
      await remember(view);
      confirmed = true;
      if (navigation.current === generation && onSaved) {
        const focus = onSaved(view);
        setActive(focus?.leaf.sessionId ?? null);
        setSelections((previous) => ({
          ...previous,
          [view.spaceId]: focus ? { tab: focus.tab, leaf: focus.leaf.id, zoom: null } : null,
        }));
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
      () =>
        engine.call<WorkspaceView>(
          "homecli.layout.local.save",
          {
            spaceId: basis.spaceId,
            baseVersion: basis.version,
            layout,
            ...(spaceRevision === undefined ? {} : { spaceRevision }),
          },
          { write: true },
        ),
      focus ? () => focus : undefined,
    );
  }

  const opening = useRef("");
  useEffect(() => {
    if (
      !detached ||
      remote ||
      !space ||
      !view ||
      !editable ||
      !cur ||
      cur.state !== "running" ||
      liveTerminal ||
      closeWaiting.current ||
      !workspaceActive
    )
      return;
    if (placementIntent?.generation !== cur.generation) {
      setError("会话代次已变化，请重新选择。");
      setPlacementIntent(undefined);
      setActive(null);
      return;
    }
    const key = JSON.stringify([space.machineId, space.id, cur.id, cur.generation, view.version, navigation.current]);
    if (opening.current === key) return;
    opening.current = key;
    const id = cur.id;
    void commitWorkspace(
      () =>
        engine.call<WorkspaceView>(
          "homecli.layout.local.place",
          {
            spaceId: space.id,
            baseVersion: view.version,
            sessionId: id,
            generation: cur.generation,
            placementId: createRequestId(),
          },
          { write: true },
        ),
      (saved) => {
        const placement = sessionPlacement(saved.layout, id);
        const entry = saved.layout.tabs.find((item) => item.id === placement?.tab);
        const leaf = entry && leaves(entry.pane).find((item) => item.id === placement?.leaf);
        if (!leaf || !placement) return null;
        tabFocus(placement.tab, leaf.id, id);
        return { tab: placement.tab, leaf };
      },
    );
  }, [detached, remote, space, view, editable, cur, liveTerminal, engine, placementIntent, workspaceActive]);

  function rememberSpace(saved: Space, remote: boolean) {
    const key = queryKey(engine.vaultId, remote ? "homecli.workspaces.list" : "homecli.workspaces.local.list", {});
    if (
      remote &&
      remoteId === saved.id &&
      scope.spaceRevision !== saved.revision &&
      targetView.data &&
      machine?.id === saved.machineId &&
      spaceCanLaunch(saved)
    ) {
      qc.setQueryData(
        queryKey(engine.vaultId, "homecli.layout.get", { spaceId: saved.id, spaceRevision: saved.revision }),
        targetView.data,
      );
    }
    qc.setQueryData<Space[]>(key, (previous = []) =>
      previous.some(({ id }) => id === saved.id)
        ? previous.map((item) => (item.id === saved.id ? saved : item))
        : [...previous, saved],
    );
  }

  function clearSpaceSelection(id: string) {
    if ((liveTerminal?.owner.id ?? toolSpace?.id) !== id) return;
    ++navigation.current;
    setRemoteId(null);
    setSpaceId("");
    setActive(null);
    setRequestedSession(null);
    setMoveSource(null);
    setAux(null);
    clearLiveTerminal();
    dismissMenu(false);
  }

  async function setSpaceVisibility(item: Space, hidden: boolean) {
    const started = navigation.current;
    try {
      const saved = await engine.call<Space>(
        "homecli.workspaces.visibility",
        { id: item.id, revision: item.revision, hidden },
        { write: true },
      );
      if (hidden && started === navigation.current) clearSpaceSelection(item.id);
      rememberSpace(saved, isTargetSpace(item));
      if (!hidden && started === navigation.current) selectWorkbenchSpace(saved);
      void refresh();
      return saved;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  function isTargetSpace(item: Space) {
    return (remoteSpaces.data ?? []).some(({ id }) => id === item.id);
  }

  async function rememberTargetWorkspace(saved: WorkspaceView, spaceRevision: number | undefined) {
    const key = queryKey(engine.vaultId, "homecli.layout.get", { spaceId: saved.spaceId, spaceRevision });
    await qc.cancelQueries({ queryKey: key, exact: true });
    qc.setQueryData<WorkspaceView>(key, (current) => (current && current.version > saved.version ? current : saved));
  }

  useEffect(() => {
    if (!workspaceActive) {
      ++navigation.current;
      setPeek(undefined);
      setMoveSource(null);
    }
  }, [workspaceActive]);
  const closeKey = JSON.stringify(["homecli.close", engine.vaultId, space?.machineId, space?.id]);
  const pending = pendingClose(closeKey, view?.layout);
  function invalidateSelection(id: string) {
    ++navigation.current;
    setPlacementIntent(undefined);
    setActive(null);
    setRequestedSession(null);
    setBrowserRestore(undefined);
    setRemoteFocus(undefined);
    setLivePaneFocus(undefined);
    setFocusTarget(null);
    setMoveSource(null);
    lastLiveBySpace.current.delete(id);
    focusedSessionBySpace.current.delete(id);
    attachRequest.current?.abort();
    dismissMenu(false);
    if (!desktop) setBrowserTarget(id);
  }
  async function requestClose(selection: CloseSelection, inspect = false): Promise<boolean> {
    if (!view || !editable || closeWaiting.current) return false;
    if (
      pending &&
      !inspect &&
      (selection.kind === "space" || JSON.stringify(pending.selection) === JSON.stringify(selection))
    )
      return requestClose(pending.selection, true);
    closeWaiting.current = true;
    reconciled.current = closeKey;
    invalidateSelection(view.spaceId);
    const controls: Record<string, string> = {};
    const observers: string[] = [];
    for (const { pane } of view.layout.tabs)
      for (const leaf of leaves(pane)) {
        if (!leaf.sessionId) continue;
        const control = terminalControls.get(leaf.id);
        if (control?.canInput) controls[leaf.sessionId] = control.id;
        else if (control && !control.canInput) observers.push(leaf.sessionId);
      }
    const generations = inspect
      ? pending?.generations
      : Object.fromEntries(list.flatMap((s) => (s.generation ? [[s.id, s.generation]] : [])));
    const request: CloseRequest = {
      spaceId: view.spaceId,
      baseVersion: view.version,
      selection,
      controls,
      observers,
      generations,
    };
    try {
      return await commitWorkspace(
        async () => {
          const { results, ...saved } = await closeWorkspace(engine, false, request, closeKey, inspect);
          setNotice(describeCloseResults(results) || null);
          return saved;
        },
        (saved) => {
          const focus = closeDestination(view.layout, saved.layout, tab?.id, currentLeaf?.id);
          rememberSpaceFocus(
            engine.vaultId,
            view.spaceId,
            focus ? { tab: focus.tab, leaf: focus.leaf.id, sessionId: focus.leaf.sessionId } : null,
          );
          if (focus) tabFocus(focus.tab, focus.leaf.id, focus.leaf.sessionId);
          else setShowReview(false);
          return focus;
        },
      );
    } finally {
      closeWaiting.current = false;
    }
  }
  const reconciled = useRef("");
  useEffect(() => {
    if (
      !workspaceActive ||
      !pending ||
      remote ||
      !view ||
      !editable ||
      !sessions.isSuccess ||
      reconciled.current === closeKey
    )
      return;
    reconciled.current = closeKey;
    void requestClose(pending.selection, true);
  }, [closeKey, view, editable, remote, sessions.isSuccess, workspaceActive]);

  function selectSpace(id: string, publish = true) {
    setBrowserRestore(undefined);
    if (publish && !desktop) setBrowserTarget(id || null);
    setSessionPage(undefined);
    setTargetLaunch(undefined);
    setRemoteId(null);
    setRemoteFocus(undefined);
    clearLiveTerminal();
    setFileLink(undefined);
    setWorktreeSpace(undefined);
    setCheckoutSelection(undefined);
    ++navigation.current;
    setSpaceId(id);
    setActive(null);
    setRequestedSession(null);
    setMoveSource(null);
    setShowReview(false);
    dismissMenu(false);
    setError(null);
  }

  function restoreBrowserTarget(target: string | null) {
    setBrowserTarget(target);
    if (target === null) {
      if (!browserTarget) return;
      browserReturnSpace.current = parseWorkspaceLocation(browserTarget)?.spaceId;
      selectSpace("", false);
      if (narrow) setNavigationDrawer("open");
      else if (browserReturnSpace.current) {
        [...(desktopNavigation.current?.querySelectorAll<HTMLButtonElement>("[data-space-id]") ?? [])]
          .find((button) => button.dataset.spaceId === browserReturnSpace.current)
          ?.focus({ preventScroll: true });
      }
      return;
    }
    browserLocationRestored.current = true;
    setRestoring(false);
    setAux(null);
    afterNavigationClose.current = null;
    closeNavigation();
    const location = parseWorkspaceLocation(target);
    const destination = visibleSpaces.find(({ id }) => id === location?.spaceId);
    if (!location || !destination || (location.kind !== "space" && !spaceCanLaunch(destination))) {
      selectSpace("", false);
      setError("链接中的工作区当前不可用。");
      return;
    }
    selectSpace(destination.id, false);
    if (location.kind !== "space") setBrowserRestore({ location });
  }

  function moveTo(leaf: string, direction: PaneDrop) {
    if (!view || !tab || !moving || writeReceipt.current) return;
    const restoreSource = () => {
      const source = view.layout.tabs.find(({ id }) => id === moving.tab);
      if (
        !source ||
        !leaves(source.pane).some(({ id, sessionId }) => id === moving.leaf.id && sessionId === moving.leaf.sessionId)
      )
        return;
      tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
      setFocusTarget(moving.leaf.id);
    };
    if (moving.version !== view.version) {
      setError("工作区布局已更新，请重新选择要移动的分栏。");
      restoreSource();
      setMoveSource(null);
      return;
    }
    const next = movePane(
      view.layout,
      { tab: moving.tab, leaf: moving.leaf.id },
      { tab: tab.id, leaf },
      direction,
      createRequestId(),
    );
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

  function selectTab(id: string) {
    const destination = tabOrder.find((entry) => entry.id === id);
    if (!destination) return false;
    ++navigation.current;
    setBrowserRestore(undefined);
    setShowReview(false);
    setRequestedSession(null);
    dismissMenu(false);
    const previous = focusByTab.current.get(tabKey(id));
    const leavesInTab = leaves(destination.pane);
    const target = leavesInTab.find(({ id }) => id === previous?.leaf) ?? leavesInTab[0]!;
    tabFocus(id, target.id, target.sessionId, previous?.zoom ?? null);
    if (target.sessionId) setCheckoutSelection(undefined);
    return true;
  }

  const tabTools = useWorkspaceTabs(
    JSON.stringify([engine.vaultId, space?.machineId, space?.id, space?.revision]),
    view?.layout,
    editable && !moving,
    (layout) => {
      if (view) void edit(view, layout);
    },
  );

  function tabDisplay(entry: SpaceLayout["tabs"][number]): StripTab {
    const leavesInTab = leaves(entry.pane);
    const first = leavesInTab.find(({ sessionId }) => sessionId);
    const selected =
      entry.id === tab?.id
        ? currentLeaf
        : (leavesInTab.find(({ id }) => id === focusByTab.current.get(tabKey(entry.id))?.leaf) ?? first);
    const session = list.find(({ id }) => id === selected?.sessionId);
    const status = session && sessionStatus(session);
    const waiting = session?.state === "running" && session.waiting?.active;
    const label =
      tabTools.name(entry.id) ??
      workspaceTabLabel(entry.pane, (id) => list.find((item) => item.id === id)?.name ?? "原会话", selected?.sessionId);
    return {
      id: entry.id,
      label,
      icon: session && <AgentIcon id={session.provider} size={14} name={session.name} />,
      status: status && <SessionMarker {...status} testId={waiting ? "session-waiting" : undefined} />,
      ...(session &&
        status && {
          title: [
            label,
            tabTools.name(entry.id) ? session.name : null,
            session.terminalId ?? "待核对",
            waiting ? t.needsYou : status.label,
          ]
            .filter(Boolean)
            .join(" · "),
        }),
    };
  }

  function selectTarget(space: Space) {
    setSessionPage(undefined);
    setRequestedSession(null);
    setTargetLaunch(undefined);
    ++navigation.current;
    setRemoteId(space.id);
    clearLiveTerminal();
    setFileLink(undefined);
    setWorktreeSpace(undefined);
    setCheckoutSelection(undefined);
    if (remoteId !== space.id) setFocusedTargetPane(undefined);
    setRemoteFocus(undefined);
    dismissMenu(false);
    setError(null);
  }

  function clearLiveTerminal() {
    attachRequest.current?.abort();
    setLiveTerminal(null);
    setLivePaneFocus(undefined);
  }

  useEffect(() => () => attachRequest.current?.abort(), []);

  function selectWorkbenchSpace(item: Space) {
    if (availableSpaces.some(({ id }) => id === item.id)) selectSpace(item.id);
    else selectTarget(item);
  }

  function lastLive(item: Space | DerivedSpace) {
    const matching = agentRows.filter(
      ({ spaceId, sessionId, activity }) => activity !== "ended" && spaceId === item.id && (desktop || sessionId),
    );
    const reachable = matching.filter(({ offline }) => !offline);
    const candidates = reachable.length ? reachable : matching;
    const activeId = focusedSessionBySpace.current.get(item.id);
    return (
      candidates.find(({ id }) => id === liveTerminal?.agent.id) ??
      candidates.find(({ sessionId }) => activeId && sessionId === activeId) ??
      candidates.find(({ id }) => id === lastLiveBySpace.current.get(item.id)) ??
      ("revision" in item ? undefined : candidates[0])
    );
  }

  function openSpace(item: Space | DerivedSpace, retainNavigationFocus = false) {
    const agent = lastLive(item);
    if (agent) chooseAgent(agent, item, true, retainNavigationFocus);
    else if ("revision" in item) selectWorkbenchSpace(item);
  }

  function attach(selection: LiveTerminalSelection) {
    attachRequest.current?.abort();
    if (selection.sessionId || !desktop) return;
    const controller = new AbortController();
    attachRequest.current = controller;
    void engine
      .call<{ sessionId: string }>(
        "homecli.sessions.attach",
        { agentId: selection.agent.id },
        { signal: controller.signal },
      )
      .then(({ sessionId }) => {
        if (!controller.signal.aborted)
          setLiveTerminal((current) =>
            current?.connection === selection.connection ? { ...current, sessionId } : current,
          );
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLiveTerminal((current) =>
            current?.connection === selection.connection
              ? { ...current, error: error instanceof Error ? error.message : String(error) }
              : current,
          );
      });
  }

  function visitAgent(agent: WorkbenchAgent, trigger: HTMLElement | null, fromTree = false, owner?: Space) {
    const origin = spaceActionReturnTarget(trigger);
    fromNavigation(() => {
      const coreId = liveAgents.data?.coreId;
      const detached = !agent.sessionId && liveTerminal?.agent.id !== agent.id;
      if (
        desktop &&
        coreId &&
        !agent.offline &&
        detached &&
        (fromTree || agent.parentId || (agent.activity === "done" && sessionPage?.kind !== "inbox"))
      ) {
        peekTrigger.current = origin;
        // Reading the last pending result can remove its own row from the active filter.
        sessionFilter.current =
          trigger
            ?.closest(".homecli-session-page")
            ?.querySelector<HTMLButtonElement>(".homecli-session-controls > button") ?? null;
        setPeek({ id: agent.id, coreId });
        return;
      }
      chooseAgent(agent, owner, false, navigationDrawer === "open");
    });
  }

  function chooseAgent(
    agent: WorkbenchAgent,
    owner: Space | DerivedSpace | null = [...allSpaces, ...derivedSpaces].find(({ id }) => id === agent.spaceId) ??
      toolSpace,
    fromSpace = false,
    retainNavigationFocus = false,
  ) {
    if (!owner) return;
    setSessionPage(undefined);
    if (!desktop && !agent.sessionId) {
      setError("此终端需要在桌面工作台附着。");
      return;
    }
    if (narrow && !fromSpace) {
      setAux(null);
      setShowReview(false);
    }
    ++navigation.current;
    setBrowserRestore(undefined);
    setRequestedSession(null);
    const request = createRequestId();
    lastLiveBySpace.current.set(owner.id, agent.id);
    liveCloseFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if ((retainNavigationFocus || !fromSpace) && !liveTerminal && owner.id === toolSpace?.id && agent.sessionId) {
      const layout = remote ? targetView.data?.layout : view?.layout;
      const location = layout && locatePane(layout, agent.sessionId);
      if (location) {
        if (remote) setRemoteFocus({ id: agent.sessionId, request, retainNavigationFocus });
        else {
          tabFocus(location.tab, location.leaf, agent.sessionId, location.leaf === currentLeaf?.id ? zoom : null);
          if (!retainNavigationFocus) setLivePaneFocus({ leaf: location.leaf, request });
        }
        return;
      }
    }
    if (liveTerminal?.agent.id === agent.id && liveTerminal.owner.id === owner.id) {
      setLiveTerminal({ ...liveTerminal, request, retainNavigationFocus });
      return;
    }
    if ("revision" in owner) selectWorkbenchSpace(owner);
    else {
      clearLiveTerminal();
      setAux(null);
    }
    const selection: LiveTerminalSelection = {
      agent,
      owner,
      request,
      coreId: liveAgents.data?.coreId ?? null,
      connection: createRequestId(),
      retainNavigationFocus,
      ...(fromSpace && { fromSpace: true }),
      ...("revision" in owner ? { resolvingLayout: !!agent.sessionId || fromSpace } : { derivedId: owner.id }),
      ...(!desktop && agent.sessionId && { sessionId: agent.sessionId }),
    };
    if (!desktop && agent.sessionId) setBrowserTarget([owner.id, "session", agent.sessionId].join("/"));
    setLiveTerminal(selection);
    if (!selection.resolvingLayout) attach(selection);
  }

  useEffect(() => {
    if (!liveTerminal?.resolvingLayout || toolSpace?.id !== liveTerminal.owner.id) return;
    const query = remote ? targetView : workspace;
    if (!query.data && !query.isError) return;
    const sessionId = liveTerminal.agent.sessionId;
    const location = sessionId && query.data ? locatePane(query.data.layout, sessionId) : null;
    if (location && sessionId) {
      clearLiveTerminal();
      if (remote)
        setRemoteFocus({
          id: sessionId,
          request: liveTerminal.request,
          retainNavigationFocus: Boolean(liveTerminal.retainNavigationFocus),
        });
      else {
        tabFocus(
          location.tab,
          location.leaf,
          sessionId,
          focusByTab.current.get(tabKey(location.tab))?.zoom === location.leaf ? location.leaf : null,
          false,
        );
        if (!liveTerminal.retainNavigationFocus)
          setLivePaneFocus({ leaf: location.leaf, request: liveTerminal.request });
      }
      return;
    }
    // 点击已保存 Space 时，若该 Space 本身已有已保存布局分栏，优先展示原工作区布局，不被后台收起或未入布局的外部终端顶掉。
    if (liveTerminal.fromSpace && query.data && query.data.layout.tabs.length > 0) {
      clearLiveTerminal();
      return;
    }
    if (
      remote &&
      sessionId &&
      query.data &&
      !query.isError &&
      !liveTerminal.agent.external &&
      !liveTerminal.fromSpace
    ) {
      clearLiveTerminal();
      setRemoteFocus({ id: sessionId, request: liveTerminal.request });
      return;
    }
    if (
      !remote &&
      sessionId &&
      query.data &&
      !query.isError &&
      !liveTerminal.fromSpace &&
      sessions.isFetching &&
      !sessions.data
    )
      return;
    const candidate = list.find((item) => item.id === sessionId && item.state === "running");
    if (
      !remote &&
      !liveTerminal.agent.external &&
      candidate &&
      query.data &&
      !query.isError &&
      !liveTerminal.fromSpace
    ) {
      clearLiveTerminal();
      openUnplaced(candidate);
      return;
    }
    const selection = { ...liveTerminal, resolvingLayout: false };
    setLiveTerminal(selection);
    attach(selection);
  }, [
    liveTerminal,
    toolSpace?.id,
    remote,
    targetView.data,
    targetView.isError,
    workspace.data,
    workspace.isError,
    sessions.data,
    sessions.isFetching,
  ]);

  async function reconnectMachine(target: MachineStatus) {
    const state = await engine.call<MachineStatus>(
      "homecli.machines.connect",
      { id: target.id, name: target.name },
      { write: true },
    );
    await refresh();
    if (state.state !== "connected") throw new Error(state.why ?? "目标机尚未连接");
  }

  function reconnectLiveTerminal(selection: LiveTerminalSelection) {
    const next = {
      ...selection,
      coreId: selection.coreId ?? liveAgents.data?.coreId ?? null,
      request: createRequestId(),
      connection: createRequestId(),
      error: undefined,
    };
    setLiveTerminal(next);
    attach(next);
    void liveAgents.refetch();
  }

  function taskRunLink(sessionId?: string | null) {
    const session = allSessions.find(({ id }) => id === sessionId);
    const task = session?.taskRun ?? session?.waiting?.taskRun;
    if (!task || !onNavigate || !modules.tasks) return null;
    return (
      <Button
        onClick={() => {
          requestOpenTask(task.taskId, { runId: task.runId });
          onNavigate("tasks");
        }}
      >
        打开原任务
      </Button>
    );
  }

  function chooseTemplate(name: string) {
    if (remote) {
      setTargetLaunch({ spaceId: remote.id, name });
      return;
    }
    const intent = startTarget({ kind: "tab" });
    if (intent) setMenu({ ...intent, preferredTemplate: name });
  }

  function presets(action: "save" | "load" | "reset") {
    const current = remote ? targetView.data : view;
    if (!current?.writable || !toolSpace) return;
    try {
      if (action === "save") {
        storePreset(engine.vaultId, toolSpace.id, current.layout);
        setPresetStatus("已克隆当前布局到本设备。");
        return;
      }
      const saved =
        action === "load" ? SpaceLayoutSchema.parse(readPreset(engine.vaultId, toolSpace.id)) : { tabs: [] };
      if (remote) {
        void commitWorkspace(
          () =>
            engine.call<WorkspaceView>(
              "homecli.layout.save",
              { spaceId: remote.id, spaceRevision: remote.revision, baseVersion: current.version, layout: saved },
              { write: true },
            ),
          undefined,
          (view) => rememberTargetWorkspace(view, remote.revision),
        );
      } else void edit(current, saved);
    } catch {
      setPresetStatus("没有可用的本机布局预设。");
    }
  }

  function terminalLink(value: string) {
    const address = /^(?:[\w.-]+\/)?t[0-9a-z]+$/u.test(value) ? value : null;
    if (address) {
      const prefix = machine ? `${machine.name}/` : "";
      const exact = address.includes("/") ? address : prefix + address;
      const agent = agentRows.find(
        (entry) =>
          entry.address === exact &&
          (entry.machineId ?? null) === (machine?.id ?? null) &&
          !entry.offline &&
          entry.activity !== "ended",
      );
      if (agent) visitAgent(agent, document.activeElement instanceof HTMLElement ? document.activeElement : null, true);
      else setError("所选机器上找不到该终端地址。");
      return;
    }
    const file = /^(?:file:\/\/|(?:[A-Za-z]:)?[/\\]|\.\/|[\w.\p{L}-]+[/\\])/u.test(value);
    if (!toolSpace || !file) {
      if (/^https?:\/\//iu.test(value)) openTerminalLink(value);
      return;
    }
    if (checkoutUnavailable) {
      setError("请先选择可用的工作树，再打开文件链接。");
      return;
    }
    let relative = value;
    try {
      if (value.startsWith("file://")) {
        const url = new URL(value);
        if (url.hostname && url.hostname !== machine?.name && url.hostname !== "localhost") {
          setError("文件链接属于另一台机器。");
          return;
        }
        relative = decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:\/)/iu, "");
      }
    } catch {
      setError("文件链接格式无效。");
      return;
    }
    const location = /^(.*?):(\d+)(?::\d+)?$/u.exec(relative);
    relative = location?.[1] ?? relative;
    const root = (checkoutRoot ?? toolSpace.root).replaceAll("\\", "/").replace(/\/$/u, "");
    relative = relative.replaceAll("\\", "/");
    if (relative.startsWith(root + "/")) relative = relative.slice(root.length + 1);
    else if (relative.startsWith("./")) relative = relative.slice(2);
    if (
      !relative ||
      relative.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\p{Cc}:]/u.test(relative)
    ) {
      setError("文件链接超出当前工作区。");
      return;
    }
    setFileLink({
      path: relative,
      ...(location && { line: Number(location[2]) }),
      request: createRequestId(),
      scope: toolKey,
    });
    setAux("files");
  }

  const attachedAgent = liveTerminal && agentRows.find(({ id }) => id === liveTerminal.agent.id);
  const liveOutcome = liveTerminal && liveAgents.data?.retired?.[liveTerminal.agent.id];
  const liveMachine = liveTerminal?.agent.machineId
    ? hosts.data?.machines.find(({ id }) => id === liveTerminal.agent.machineId)
    : undefined;
  const liveInvalid = !!(
    liveTerminal &&
    (liveOutcome === "invalid" ||
      (liveTerminal.coreId && liveAgents.data?.coreId && liveTerminal.coreId !== liveAgents.data.coreId))
  );
  const liveEnded = liveOutcome === "ended";
  const liveOffline = !!(
    liveTerminal?.agent.machineId &&
    !liveInvalid &&
    !liveEnded &&
    (hosts.isError || liveMachine?.state !== "connected" || attachedAgent?.offline)
  );

  const assignableSpaces = assigning
    ? (assigning.agent.machineId
        ? (remoteSpaces.data ?? []).filter(({ machineId }) => machineId === assigning.agent.machineId)
        : availableSpaces
      ).filter((item) => !item.hidden && spaceCanLaunch(item))
    : [];
  const selectedAgents = agentRows.filter((agent) =>
    desktop ? agent.spaceId === (liveTerminal?.owner.id ?? toolSpace?.id) : true,
  );
  const needsAttention = selectedAgents.filter(needsAction).length;
  const localWritable = vault.data?.readOnly !== true && (view?.writable ?? desktop);

  const quickActions: WorkbenchCommand[] = [
    { id: "new-space", label: "新建 Space", run: () => openNewSpace(remote ? machine : undefined) },
    ...(toolSpace
      ? [
          { id: "files", label: "工作区文件", run: () => setAux("files") },
          { id: "changes", label: "工作区变更", run: () => setAux("changes") },
          { id: "history", label: "会话历史", run: () => setAux("history") },
          { id: "close-aux", label: "收起辅助栏", run: () => setAux(null) },
          { id: "preset-save", label: "克隆当前布局为预设", run: () => presets("save") },
          { id: "preset-load", label: "切换到已保存布局", run: () => presets("load") },
          { id: "preset-reset", label: "复位当前布局", run: () => presets("reset") },
        ]
      : []),
    ...(!remote && editable ? [{ id: "shell", label: "新建 Shell", run: () => newShell.current() }] : []),
    {
      id: "sidebar",
      label: narrow ? "会话导航" : sidebarHidden ? "显示侧栏" : "收起侧栏",
      run: () => (narrow ? setNavigationDrawer("open") : setSidebarHidden(!sidebarHidden)),
    },
    { id: "settings", label: "智能体与运行时设置", run: () => onNavigate?.("settings", "homecli") },
    { id: "appearance", label: "字体、颜色和主题", run: () => onNavigate?.("settings", "appearance") },
    { id: "notifications", label: "终端与任务通知", run: () => onNavigate?.("health", "notifications") },
    ...(templates.data ?? [])
      .filter(({ error }) => !error)
      .map(({ name, description }) => ({
        id: `template:${name}`,
        label: `模板 · ${name}`,
        detail: description,
        run: () => chooseTemplate(name),
      })),
  ];
  const visibleAgentIds = new Set(visibleAgents.map(({ id }) => id));
  const searchActions: WorkbenchCommand[] = [
    ...visibleSpaces.map((item) => ({
      id: item.id,
      colorSlot: item.colorSlot,
      label: item.name,
      detail: `本机 · ${item.root}`,
      run: () => openSpace(item),
    })),
    ...(remoteSpaces.data ?? [])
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
    ...searchAgents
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
    select: (item) => fromNavigation(() => openSpace(item, navigationDrawer === "open")),
    visibility: (item, hidden) => fromNavigation(() => void setSpaceVisibility(item, hidden)),
    remove: (item, invoker) =>
      fromNavigation(() => {
        spaceActionInvoker.current = spaceActionReturnTarget(invoker);
        setSpaceDelete(item);
        setDeletePreview(undefined);
        setSpaceError(null);
      }),
    edit: (item, invoker) =>
      fromNavigation(() => {
        spaceActionInvoker.current = spaceActionReturnTarget(invoker);
        const machine = hosts.data?.machines.find(({ id }) => id === item.machineId);
        setSpaceError(null);
        setSpaceForm({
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
        setMachinePicker({ id, request: createRequestId() });
      }),
    worktree: (item) =>
      fromNavigation(() => {
        if (toolSpace?.id !== item.id) selectWorkbenchSpace(item);
        showWorktrees(item.id);
        setAux("files");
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
              if (navigation.current === started) setError(failure.message);
            },
          );
      }),
    session: (item, agent) =>
      visitAgent(agent, document.activeElement instanceof HTMLElement ? document.activeElement : null, false, item),
  };
  function openCheckout(
    location: WorktreeLocation,
    item: Space | null = toolSpace,
    members?: readonly WorkbenchAgent[],
  ) {
    if (!item || item.id !== location.spaceId || item.revision !== location.spaceRevision) return;
    const last = directoryFocus.current.get(focusKey(item, location.worktree.root));
    // The sidebar has already resolved nested roots against the destination project's listing.
    const candidates = (members ?? agentRows).filter((agent) => {
      if (agent.spaceId !== item.id || agent.activity === "ended" || agent.offline) return false;
      if (agent.machineId != null && agent.machineId !== item.machineId) return false;
      if (members) return true;
      const trees = projectTrees ?? [location.worktree];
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
      const saved = focusByTab.current.get(tabKey(placement.tab));
      tabFocus(placement.tab, placement.leaf, active.sessionId, saved?.zoom === placement.leaf ? placement.leaf : null);
      setFocusTarget(placement.leaf);
    } else if (active) chooseAgent(active, item);
    else if (toolSpace?.id !== item.id || liveTerminal) selectWorkbenchSpace(item);
    setCheckoutSelection(location);
    setWorktreeSpace(undefined);
    setFileLink(undefined);
  }

  function showWorktrees(spaceId: string) {
    setWorktreeSpace(spaceId);
    requestAnimationFrame(() => {
      auxiliaryBody.current
        ?.querySelector<HTMLInputElement>('input[aria-label="新分支"]')
        ?.focus({ preventScroll: true });
    });
  }

  function returnToFiles() {
    setWorktreeSpace(undefined);
    requestAnimationFrame(() => {
      fileWorktreeTrigger.current?.focus({ preventScroll: true });
    });
  }

  const formMachine = spaceForm?.machine && hosts.data?.machines.find(({ id }) => id === spaceForm.machine?.id);
  const currentSavedSpace = liveTerminal
    ? "revision" in liveTerminal.owner
      ? allSpaces.find(({ id }) => id === liveTerminal.owner.id)
      : undefined
    : toolSpace;
  const headingMachine = hosts.data?.machines.find(({ id }) => id === currentSavedSpace?.machineId);
  const headingRemote = !!currentSavedSpace && isTargetSpace(currentSavedSpace);
  const headingOnline = headingRemote ? remoteOnline && !liveOffline : core.data?.state === "connected";

  function openLocalLaunch(trigger: HTMLButtonElement) {
    if (menu?.trigger === trigger) dismissMenu();
    else setMenu(startTarget({ kind: "tab" }, trigger));
  }

  function openHeadingLaunch(trigger: HTMLButtonElement) {
    if (remote) {
      setTargetLaunch({ spaceId: remote.id });
      if (liveTerminal) clearLiveTerminal();
    } else openLocalLaunch(trigger);
  }

  const canLaunch = remote
    ? liveTerminal
      ? !!targetView.data?.writable && !busy
      : targetReady === remote.id
    : canOpenLocalLaunch;
  const launchDisabled =
    !currentSavedSpace || !canLaunch || !headingOnline || checkoutUnavailable || vault.data?.readOnly === true;
  function spaceHeader() {
    if (!currentSavedSpace) return null;
    return (
      <header
        className="homecli-space-heading"
        data-machine={headingMachine?.name ?? (headingRemote ? "机器待绑定" : "本机")}
        data-branch={currentCheckout ? worktreeLabel(currentCheckout) : branches.data?.branch}
      >
        {!narrow && (
          <IconButton
            icon={sidebarHidden ? PanelLeft : PanelLeftClose}
            label={sidebarHidden ? "显示侧栏" : "收起侧栏"}
            controlSize="micro"
            aria-expanded={!sidebarHidden}
            onClick={() => setSidebarHidden(!sidebarHidden)}
          />
        )}
        <SpaceMark slot={currentSavedSpace.colorSlot} open />
        <h2 title={currentSavedSpace.name}>{currentSavedSpace.name}</h2>
        <WorkspaceDirectory
          directory={
            explicitCheckout?.root || currentDirectory || checkoutRoot || currentSavedSpace.root || "目录待绑定"
          }
          scope={toolKey}
        />
        {checkoutUnavailable && <small role="status">工作树目录待核对</small>}
        <div className="homecli-space-actions-row">
          <IconButton
            ref={headingLaunch}
            icon={Plus}
            label="新建会话"
            disabled={launchDisabled}
            onClick={(event) => openHeadingLaunch(event.currentTarget)}
          />
          <IconButton
            ref={toolsTrigger}
            icon={PanelRight}
            label="工作区工具"
            aria-expanded={toolsOpen}
            aria-controls={toolsOpen ? inspectorId : undefined}
            disabled={toolsDisabled}
            onClick={() => {
              setShowReview(false);
              selectTool(toolsOpen ? null : "files");
            }}
          />
          {(!headingRemote || headingMachine) && (
            <SpaceActionsMenu
              space={currentSavedSpace}
              remote={headingRemote}
              machine={headingMachine}
              localHcVersion={hosts.data?.core?.version ?? core.data?.version}
              writable={localWritable}
              canMaintain={desktop && vault.data?.readOnly !== true}
              branch={desktop ? branches.data?.branch : undefined}
              actions={spaceActions}
            />
          )}
        </div>
      </header>
    );
  }

  async function saveSpaceConfiguration() {
    if (
      !spaceForm ||
      savingSpace.current ||
      !spaceForm.name.trim() ||
      !spaceForm.folder.trim() ||
      (spaceForm.machine && formMachine?.state !== "connected")
    )
      return;
    savingSpace.current = true;
    setSavingSpace(true);
    setSpaceError(null);
    try {
      if (spaceForm.discovered) {
        const discovered = spaceForm.discovered;
        const created = await engine.call<Space>(
          "homecli.workspaces.saveDiscovered",
          {
            id: discovered.spaceId,
            agentId: discovered.agentId,
            name: spaceForm.name.trim(),
            directory: spaceForm.folder.trim(),
          },
          { write: true },
        );
        lastLiveBySpace.current.set(created.id, discovered.agentId);
        const isRemote =
          (remoteSpaces.data ?? []).some(({ machineId }) => machineId === created.machineId) ||
          !!liveTerminal?.agent.machineId;
        const capability = isRemote ? "homecli.workspaces.list" : "homecli.workspaces.local.list";
        qc.setQueryData<Space[]>(queryKey(engine.vaultId, capability, {}), (previous = []) =>
          previous.some(({ id }) => id === created.id) ? previous : [...previous, created],
        );
        if (isRemote) setRemoteId(created.id);
        else {
          setRemoteId(null);
          setSpaceId(created.id);
        }
        setLiveTerminal((current) =>
          current && current.derivedId === discovered.spaceId
            ? { ...current, owner: created, derivedId: undefined, request: createRequestId() }
            : current,
        );
        setSpaceForm(null);
        void refresh();
        return;
      }
      const created = spaceForm.machine
        ? await engine.call<RegisteredSpace>(
            "homecli.workspaces.save",
            {
              name: spaceForm.name.trim(),
              directory: spaceForm.folder.trim(),
              machineId: spaceForm.machine.id,
              ...(spaceForm.id && { id: spaceForm.id, revision: spaceForm.revision }),
            },
            { write: true },
          )
        : await engine.call<RegisteredSpace>(
            "homecli.workspaces.local.save",
            {
              name: spaceForm.name.trim(),
              root: spaceForm.folder.trim(),
              ...(spaceForm.id && { id: spaceForm.id, expectedRevision: spaceForm.revision ?? 0 }),
            },
            { write: true },
          );
      if (!spaceForm.id) newSpaceDrafts.current.delete(spaceForm.machine?.id);
      rememberSpace(created, !!spaceForm.machine);
      let selectedSpace: Space | undefined = created;
      if (!spaceForm.id || created.hidden) {
        if (created.hidden) selectedSpace = await setSpaceVisibility(created, false);
        else if (spaceForm.machine) selectTarget(created);
        else selectSpace(created.id);
      }
      if (created.worktree && selectedSpace && (!spaceForm.id || toolSpace?.id === created.id)) {
        setCheckoutSelection({
          spaceId: selectedSpace.id,
          spaceRevision: selectedSpace.revision,
          worktree: created.worktree,
        });
      }
      setSpaceForm(null);
      void refresh();
    } catch (e) {
      setSpaceError(e instanceof CapabilityError || e instanceof Error ? e.message : String(e));
    } finally {
      savingSpace.current = false;
      setSavingSpace(false);
    }
  }

  async function confirmSpaceDelete(item: Space, stop?: { version: number; impact: ClosePreview }) {
    if (savingSpace.current) return;
    savingSpace.current = true;
    setSavingSpace(true);
    setSpaceError(null);
    const target = isTargetSpace(item);
    try {
      if (stop) {
        const result = await closeWorkspace(
          engine,
          target,
          { spaceId: item.id, spaceRevision: item.revision, baseVersion: stop.version, selection: { kind: "space" } },
          JSON.stringify(["homecli.close", engine.vaultId, item.machineId, item.id]),
          false,
          stop.impact.confirmation,
        );
        setDeletePreview(undefined);
        await refresh();
        if (result.results.some(({ state }) => state !== "ended")) {
          setSpaceError(describeCloseResults(result.results));
          return;
        }
      }
      if (target)
        await engine.call(
          "homecli.workspaces.delete",
          { spaceId: item.id, spaceRevision: item.revision },
          { write: true },
        );
      else
        await engine.call(
          "homecli.workspaces.local.delete",
          { id: item.id, expectedRevision: item.revision },
          { write: true },
        );
      clearSpaceSelection(item.id);
      const listCapability = target ? "homecli.workspaces.list" : "homecli.workspaces.local.list";
      qc.setQueryData<Space[]>(queryKey(engine.vaultId, listCapability, {}), (previous) =>
        previous?.filter(({ id }) => id !== item.id),
      );
      setSpaceDelete(undefined);
      void refresh();
    } catch (failure) {
      if (stop) setDeletePreview(undefined);
      setSpaceError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      savingSpace.current = false;
      setSavingSpace(false);
    }
  }

  const activeSpaceAgents = spaceDelete
    ? agentRows.filter(({ spaceId, activity }) => spaceId === spaceDelete.id && activity !== "ended")
    : [];
  const activeWithoutAgent = spaceDelete
    ? (sessionsBySpace.get(spaceDelete.id) ?? []).filter(
        ({ id, state }) =>
          (state === "running" || state === "launching" || state === "unknown") &&
          !activeSpaceAgents.some(({ sessionId }) => sessionId === id),
      )
    : [];
  const knownActive = activeSpaceAgents.length + activeWithoutAgent.length > 0;
  const canStopSpace =
    deletePreview?.impact.terminals.some(({ action }) => action === "terminate" || action === "stop-task") &&
    !deletePreview.impact.terminals.some(({ action, state }) => action === "blocked" && state !== "ended");
  async function previewSpaceStop(item: Space) {
    if (savingSpace.current) return;
    savingSpace.current = true;
    setSavingSpace(true);
    setSpaceError(null);
    try {
      const remote = isTargetSpace(item);
      const prefix = remote ? "homecli.layout" : "homecli.layout.local";
      const scope = { spaceId: item.id, spaceRevision: item.revision };
      const current = await engine.call<WorkspaceView>(`${prefix}.get`, remote ? scope : { spaceId: item.id });
      const impact = await engine.call<ClosePreview>(`${prefix}.closePreview`, {
        ...scope,
        baseVersion: current.version,
        selection: { kind: "space" },
      });
      setDeletePreview({ version: current.version, impact });
    } catch (failure) {
      setSpaceError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      savingSpace.current = false;
      setSavingSpace(false);
    }
  }
  function closeSpaceDelete() {
    setSpaceDelete(undefined);
    setDeletePreview(undefined);
    setSpaceError(null);
  }

  const toolsDisabled = !spaceCanLaunch(toolSpace) || (!!remote && !machine);
  const canReviewPane = !remote && !liveTerminal && !!cur && !!space && currentSession === currentLeaf?.sessionId;
  const reviewOpen = Boolean(canReviewPane && showReview);
  const toolsOpen = Boolean(aux || reviewOpen);
  function selectTool(view: AuxiliaryView | null) {
    if (view === "files" && aux !== "files") {
      setFileLink(undefined);
      setWorktreeSpace(undefined);
    }
    if (view === "history") setShowReview(false);
    setAux(view);
  }
  const shortcuts = (
    <>
      <IconButton
        icon={GitCompare}
        controlSize="micro"
        label="变更"
        disabled={toolsDisabled}
        aria-pressed={aux === "changes"}
        onClick={() => selectTool(aux === "changes" ? null : "changes")}
      />
      <IconButton
        icon={History}
        controlSize="micro"
        label="历史"
        disabled={toolsDisabled}
        aria-pressed={aux === "history"}
        onClick={() => selectTool(aux === "history" ? null : "history")}
      />
    </>
  );
  useEffect(() => {
    if (!overlay || !toolsOpen) return;
    const trigger = toolsTrigger.current;
    const handle = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setAux(null);
      setShowReview(false);
      trigger?.focus();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [overlay, toolsOpen]);

  const focusedTargetSession =
    remote && focusedTargetPane?.spaceId === remote.id ? focusedTargetPane.pane.sessionId : remoteFocus?.id;
  const terminalPanel = currentSavedSpace && !aux ? { role: "tabpanel", "aria-label": "终端" } : {};
  const offlineMachine = liveTerminal ? liveMachine : machine;
  const offlineNotice = (liveTerminal ? liveOffline : remote && !remoteOnline) && (
    <MachineOfflineNotice
      machine={offlineMachine}
      hasLayout={!liveTerminal && !!targetView.data?.layout.tabs.length}
      onConnect={
        desktop && vault.data?.readOnly !== true && offlineMachine ? () => reconnectMachine(offlineMachine) : undefined
      }
      checkUpdate={
        desktop && vault.data?.readOnly !== true && offlineMachine ? (
          <HcUpdateControl machine={offlineMachine} onChanged={() => void refresh()} />
        ) : undefined
      }
      onManage={
        desktop
          ? () => spaceActions.manage(offlineMachine?.id ?? "local", document.activeElement as HTMLElement | null)
          : undefined
      }
    />
  );
  const footer = (
    <footer className="homecli-workbench-footer" data-testid="core-status">
      {sessionPage?.kind !== "inbox" && (
        <small>
          <Monitor size={12} aria-hidden /> {(liveTerminal ? liveTerminal.agent.machine : machine?.name) ?? "本机"}
          {!liveTerminal?.derivedId && branches.data?.branch && (
            <>
              {" "}
              · <GitBranch size={12} aria-hidden /> {branches.data.branch}
            </>
          )}
          {" · "}
          {selectedAgents.length} 个 agent{needsAttention ? `（${needsAttention} 个需要处理）` : ""}
        </small>
      )}
      <span role="status" className="homecli-footer-notice" title={notice ?? undefined}>
        {notice}
      </span>
      <Button variant="ghost" controlSize="compact" onClick={() => setPalette("commands")}>
        Ctrl+Shift+P 命令
      </Button>
    </footer>
  );

  const sessionsKnown = desktop ? liveAgents.isSuccess : !!scopedSpaceId;
  const listed = narrow ? visibleAgents.filter((agent) => agent.address && agent.activity !== "ended") : [];
  const pendingCount = listed.filter(needsAction).length;
  const historyDisabled = !currentSavedSpace || currentSavedSpace.id !== toolSpace?.id || toolsDisabled;
  const historyUnavailable =
    !spaceCanLaunch(toolSpace) ||
    (remote ? remoteSpaces.isError || targetView.isError : spaces.isError || workspace.isError) ||
    branches.isError ||
    (canCheckWorktrees && checkoutListing.isError);
  const historyPending =
    desktop && (!remote || remoteOnline) && (branches.isLoading || (canCheckWorktrees && !projectTrees));
  const countHistory =
    workspaceActive &&
    navigationDrawer === "open" &&
    !historyDisabled &&
    !remote &&
    !checkoutUnavailable &&
    !historyUnavailable &&
    !historyPending;
  const historyTotal = useCapability<{ total: number }>(
    "homecli.history.local.list",
    { spaceId: toolSpace?.id, checkoutRoot, allSpaces: false, offset: 0, limit: 1 },
    { enabled: countHistory },
  );
  const historyCount =
    countHistory && historyTotal.isSuccess && !historyTotal.isFetching ? historyTotal.data.total : undefined;
  function manageMachines(trigger: HTMLButtonElement) {
    fromNavigation(() => {
      spaceActionInvoker.current = spaceActionReturnTarget(trigger);
      setMachinePicker({ request: createRequestId() });
    });
  }
  const sessionLinks = (
    <nav className="homecli-side-intro" aria-label="会话导航">
      {narrow && (
        <header className="homecli-brand">
          <strong>HomeCLI</strong>
          <IconButton icon={Server} label="机器管理" onClick={(event) => manageMachines(event.currentTarget)} />
          <IconButton
            icon={Plus}
            label="新建会话"
            disabled={launchDisabled}
            onClick={() =>
              fromNavigation(() => {
                setSessionPage(undefined);
                if (navigationButton.current) openHeadingLaunch(navigationButton.current);
              })
            }
          />
        </header>
      )}
      <Button
        variant="ghost"
        icon={narrow ? PanelsTopLeft : Activity}
        layout="item"
        controlSize={narrow ? "standard" : "compact"}
        aria-label="全部会话"
        aria-description={narrow && sessionsKnown ? `${listed.length} 个会话` : undefined}
        aria-current={sessionPage?.kind === "all" ? "page" : undefined}
        data-autofocus={sessionPage?.kind === "all" || undefined}
        onClick={() => fromNavigation(() => setSessionPage({ kind: "all" }))}
      >
        <span className="homecli-sidebar-label">全部会话</span>
        {narrow && sessionsKnown && <small className="homecli-space-count">{listed.length}</small>}
      </Button>
      {narrow && (
        <>
          <Button
            variant="ghost"
            icon={History}
            layout="item"
            aria-label="会话历史"
            disabled={historyDisabled}
            aria-description={historyCount === undefined ? undefined : `当前目录共 ${historyCount} 条历史`}
            aria-current={!sessionPage && aux === "history" ? "page" : undefined}
            onClick={() =>
              fromNavigation(() => {
                setSessionPage(undefined);
                selectTool("history");
              })
            }
          >
            会话历史
            {historyCount !== undefined && <small className="homecli-space-count">{historyCount}</small>}
            {remote && !remoteOnline && <small className="homecli-space-count">离线</small>}
          </Button>
          {(pendingCount > 0 || sessionPage?.kind === "pending") && (
            <Button
              variant="ghost"
              icon={Bell}
              layout="item"
              aria-label="需要处理"
              data-attention=""
              aria-description={`${pendingCount} 个会话`}
              aria-current={sessionPage?.kind === "pending" ? "page" : undefined}
              onClick={() => fromNavigation(() => setSessionPage({ kind: "pending" }))}
            >
              需要处理 <small className="homecli-space-count">{pendingCount}</small>
            </Button>
          )}
        </>
      )}
    </nav>
  );
  const agentNavigation = (narrow || !sidebarHidden) && (
    <AgentNavigation
      agents={visibleAgents}
      spaces={[...allSpaces, ...derivedSpaces]}
      selected={
        sessionPage
          ? null
          : (peek?.id ?? liveTerminal?.agent.id ?? (remote ? focusedTargetSession : currentSession) ?? null)
      }
      onOpen={(agent, trigger) => visitAgent(agent, trigger, true)}
      touch={narrow}
      unavailable={
        desktop || sessionsKnown
          ? undefined
          : !scopedSpace
            ? "请选择已绑定的工作区"
            : scopedAgents.isError
              ? "无法核对会话"
              : "正在核对会话…"
      }
    />
  );
  const sidebarContent = (
    <>
      {!narrow && sessionLinks}
      <div className="homecli-tools-sidebar-scroll">
        {narrow ? sessionLinks : agentNavigation}
        {temporary.size > 0 && (
          <section aria-label="任务临时目录">
            <h3>任务临时目录</h3>
            {[...temporary.values()].map((item) => (
              <ContentButton
                key={item.id}
                variant="navigation"
                title={item.root}
                aria-current={toolSpace?.id === item.id ? "page" : undefined}
                onClick={() => selectSpace(item.id)}
              >
                <FolderTree size={15} aria-hidden />
                {item.name}
              </ContentButton>
            ))}
          </section>
        )}
        <WorkbenchSpaces
          local={availableSpaces}
          target={remoteSpaces.data ?? []}
          looseCounts={looseCounts}
          hosts={hosts.data?.machines ?? []}
          selected={sessionPage ? undefined : (liveTerminal?.owner.id ?? toolSpace?.id)}
          selectedSession={
            sessionPage ? null : (liveTerminal?.agent.id ?? (remote ? focusedTargetSession : currentSession) ?? null)
          }
          selectedRoot={currentCheckout?.root}
          active={workspaceActive}
          agents={visibleAgents}
          scopedSpaceId={scopedSpaceId}
          sessionStarts={
            new Map(
              allSessions.flatMap(({ id, spaceId, createdAt }) =>
                createdAt ? [[JSON.stringify([spaceId, id]), createdAt] as const] : [],
              ),
            )
          }
          localConnected={core.data?.state === "connected"}
          localHcVersion={hosts.data?.core?.version ?? core.data?.version}
          localKeep={hosts.data?.local?.keepsRunningAfterLogout}
          desktop={desktop}
          writable={localWritable}
          collapsed={!narrow && sidebarHidden}
          navigation={narrow}
          readOnly={vault.data?.readOnly === true}
          onNew={(machine) => fromNavigation(() => openNewSpace(machine))}
          onInbox={(machine) => fromNavigation(() => setSessionPage({ kind: "inbox", machine }))}
          actions={spaceActions}
        />
        {narrow && agentNavigation}
        {liveAgents.isError || scopedAgents.isError ? (
          <p role="status" className="homecli-tools-muted">
            无法核对会话 · {liveAgents.error?.message ?? scopedAgents.error?.message}
          </p>
        ) : null}
      </div>
      {!narrow && (
        <footer className="homecli-sidebar-footer">
          <Button
            icon={Server}
            variant="ghost"
            layout="item"
            controlSize="compact"
            aria-label="机器管理"
            onClick={(event) => manageMachines(event.currentTarget)}
          >
            <span className="homecli-sidebar-label">机器管理</span>
          </Button>
        </footer>
      )}
    </>
  );
  const paneAgent =
    paneContext?.sessionId &&
    visibleAgents.find(({ sessionId, spaceId }) => sessionId === paneContext.sessionId && spaceId === toolSpace?.id);
  const currentDirectory = liveTerminal
    ? (attachedAgent?.currentCwd ?? attachedAgent?.cwd ?? liveTerminal.agent.currentCwd ?? liveTerminal.agent.cwd)
    : (paneAgent && paneAgent.currentCwd) || observedDirectory;
  const toolContent =
    aux && toolSpace ? (
      checkoutUnavailable && (aux !== "files" || worktreeSpace !== toolSpace.id) ? (
        <div className="homecli-tools-panel-section">
          <p role="status">{checkoutPending ? "正在核对原分栏的工作树…" : "原工作树目录不可用。请选择有效工作树。"}</p>
          <code title={observedDirectory ?? currentCheckout?.root ?? toolSpace.root}>
            {observedDirectory ?? currentCheckout?.root ?? toolSpace.root}
          </code>
          {!checkoutPending && desktop && (
            <Button
              onClick={() => {
                setAux("files");
                showWorktrees(toolSpace.id);
              }}
            >
              选择工作树
            </Button>
          )}
        </div>
      ) : aux === "files" ? (
        <>
          <div hidden={worktreeSpace === toolSpace.id}>
            {checkoutUnavailable ? (
              <p role="status">原工作树目录不可用。</p>
            ) : (
              <WorkspaceFilesPanel
                key={JSON.stringify([toolKey, selectedLink?.request])}
                paneKey={toolKey}
                browsing={workspaceFileBrowsing.current}
                space={toolSpace}
                remote={!!remote}
                suspended={worktreeSpace === toolSpace.id}
                checkoutRoot={checkoutRoot}
                onEntryCount={countFiles}
                {...(selectedLink && { initialPath: selectedLink })}
              />
            )}
          </div>
          {worktreeSpace === toolSpace.id && (
            <WorkspaceWorktrees
              key={toolSpace.id}
              space={toolSpace}
              machine={machine?.name ?? "本机"}
              remote={!!remote}
              connected={!remote || remoteOnline}
              writable={desktop && localWritable && (!remote || remoteOnline)}
              checkout={currentCheckout}
              onOpen={openCheckout}
              onBack={returnToFiles}
              onRemoved={(root) => {
                if (currentCheckout?.root === root) setCheckoutSelection(undefined);
              }}
            />
          )}
        </>
      ) : aux === "changes" ? (
        <WorkbenchChanges
          key={toolKey}
          space={toolSpace}
          remote={!!remote}
          checkoutRoot={checkoutRoot}
          browsing={workspaceChangeBrowsing[toolKey]}
          onChangeCount={countChanges}
          onOpenGraph={(trigger) => openGraph(trigger, false)}
          remember={(patch) =>
            setWorkspaceChangeBrowsing((previous) => ({ ...previous, [toolKey]: { ...previous[toolKey], ...patch } }))
          }
          writable={desktop && (remote ? remoteOnline && targetView.data?.writable === true : view?.writable === true)}
        />
      ) : historyUnavailable ? (
        <p role="alert">无法核对目录授权，暂不显示历史。</p>
      ) : historyPending ? (
        <p role="status">正在核对工作树…</p>
      ) : remote ? (
        <TargetHistory
          key={JSON.stringify([toolKey, directoryKey])}
          space={remote}
          spaces={remoteSpaces.data}
          checkoutRoot={checkoutRoot}
          worktrees={projectTrees}
          coreId={hosts.data?.core?.id}
          desktop={desktop}
          directoryKey={directoryKey}
          memory={historyMemory.current}
          paneKey={toolKey}
          onNew={openHeadingLaunch}
          machine={machine?.name ?? remote.machineId}
          connected={remoteOnline}
          view={targetReady === remote.id ? targetView.data : undefined}
          activeLeaf={paneContext?.leaf}
          onTerminal={(saved, id, owner) => {
            qc.setQueryData(
              queryKey(engine.vaultId, "homecli.layout.get", { spaceId: owner.id, spaceRevision: owner.revision }),
              saved,
            );
            if (currentToolKey.current !== toolKey) return;
            if (owner.id !== remote.id) selectTarget(owner);
            setCheckoutSelection(undefined);
            setRemoteFocus({ id, request: createRequestId() });
            if (overlay) setAux(null);
          }}
        />
      ) : (
        <HistoryPanel
          key={JSON.stringify([toolKey, directoryKey, view?.version])}
          space={toolSpace}
          spaces={availableSpaces}
          checkoutRoot={checkoutRoot}
          worktrees={projectTrees}
          desktop={desktop}
          memory={historyMemory.current}
          paneKey={toolKey}
          directoryKey={localHistoryKey}
          onNew={openHeadingLaunch}
          writable={Boolean(view?.writable)}
          canLaunch={editable}
          planLaunch={planHistory}
          onLocate={locateHistory}
        />
      )
    ) : null;
  const viewedAgent = liveTerminal ? attachedAgent : paneAgent;
  const viewedSession = liveTerminal ? liveTerminal.sessionId : paneContext?.sessionId;
  const reading =
    workspaceActive &&
    !sessionPage &&
    !navigationDrawer &&
    !peek &&
    !graphShown &&
    !(overlay && toolsOpen) &&
    !palette &&
    !menu &&
    !liveOffline &&
    !liveInvalid &&
    !liveEnded;
  return (
    <div className="homecli-workbench-root">
      <DialogPresence>
        {(presentation) =>
          peek &&
          workspaceActive && (
            <Dialog
              {...presentation}
              title="预览终端"
              testId="homecli-agent-preview"
              wide
              description={
                peekAgent
                  ? [
                      peekAgent.machine ?? "本机",
                      [...allSpaces, ...derivedSpaces].find(({ id }) => id === peekAgent.spaceId)?.name,
                      peekAgent.address,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "原会话不可用"
              }
              returnFocusRef={peekTrigger}
              resolveReturnFocus={() =>
                sessionFilter.current ??
                navigationButton.current ??
                desktopNavigation.current?.querySelector<HTMLElement>('button[aria-label="Agents"]') ??
                null
              }
              onClose={() => setPeek(undefined)}
              actions={<Button onClick={() => setPeek(undefined)}>关闭预览</Button>}
            >
              {peekAgent ? (
                <AgentPreviewTerminal
                  key={peek.id}
                  agent={peekAgent}
                  coreId={peek.coreId}
                  acknowledge={acknowledge}
                  onClose={() => setPeek(undefined)}
                />
              ) : (
                <p role="alert">原终端已离线、结束或失效，请重新核对会话。</p>
              )}
            </Dialog>
          )
        }
      </DialogPresence>
      <HcMachinesDialog
        desktop={desktop}
        showTrigger={false}
        requestedMachine={machinePicker}
        returnFocusRef={spaceActionInvoker}
        onSpace={selectTarget}
        onChanged={(removedMachineId) => {
          if (
            removedMachineId &&
            (remote?.machineId === removedMachineId || liveTerminal?.agent.machineId === removedMachineId)
          )
            selectSpace(visibleSpaces.find((item) => spaceCanLaunch(item))?.id ?? "");
          void hosts.refetch();
          void remoteSpaces.refetch();
        }}
      />
      {narrow && (
        <SlideDrawer
          open={workspaceActive && navigationDrawer === "open"}
          title="HomeCLI"
          variant="navigation"
          testId="homecli-sidebar-drawer"
          touchTargets
          closeLabel="关闭会话导航"
          initialFocusRef={{
            get current() {
              const previous = [
                ...(mobileNavigation.current?.querySelectorAll<HTMLButtonElement>("[data-space-id]") ?? []),
              ].find((button) => button.dataset.spaceId === browserReturnSpace.current);
              return (
                previous ??
                [
                  ...(mobileNavigation.current?.querySelectorAll<HTMLElement>(
                    "[aria-current='true'], [aria-current='page']",
                  ) ?? []),
                ].find((item) => !item.closest("[hidden], [inert]")) ??
                mobileNavigation.current?.querySelector<HTMLElement>(
                  "[data-testid='homecli-space-item'][aria-pressed='true']",
                ) ??
                null
              );
            },
          }}
          returnFocusRef={navigationButton}
          onClose={closeNavigation}
          onClosed={() => {
            browserReturnSpace.current = undefined;
            setNavigationDrawer(null);
            const action = afterNavigationClose.current;
            afterNavigationClose.current = null;
            if (workspaceActive && narrow) action?.();
          }}
          keepMounted
        >
          <div ref={mobileNavigation} className="homecli-spaces homecli-drawer-spaces">
            {sidebarContent}
          </div>
        </SlideDrawer>
      )}
      <div
        className={`hu-module-layout homecli-layout${!sessionPage && toolsOpen && toolSpace ? " homecli-aux-open" : ""}${narrow ? " homecli-mobile-layout" : sidebarHidden ? " homecli-sidebar-hidden" : ""}`}
        style={{ "--homecli-nav-width": `${sidebarWidth}px` } as CSSProperties}
        data-testid="homecli-module"
        data-session-view={sessionPage?.kind}
      >
        {!narrow && (
          <aside id={sidebarId} ref={desktopNavigation} className="homecli-spaces" aria-label="Home CLI 导航">
            <header className="homecli-brand">
              <span className="homecli-brand-mark">
                <SquareTerminal size={15} aria-hidden />
              </span>
              <strong>Home CLI</strong>
              <IconButton
                icon={Search}
                label="转到工作区或 Agent（Ctrl+K）"
                controlSize="micro"
                onClick={() => setPalette("search")}
              />
            </header>
            {sidebarContent}
          </aside>
        )}
        {!narrow && !sidebarHidden && (
          <AdjustableSeparator
            variant="edge"
            label="调整工作区导航宽度"
            controls={sidebarId}
            value={sidebarWidth}
            min={176}
            max={440}
            step={8}
            edge="start"
            onChange={setSidebarWidth}
            onReset={() => setSidebarWidth(232)}
          />
        )}
        {narrow && (
          <div className="homecli-mobile-navigation" data-control-toolbar>
            {!desktop && browserTarget && (
              <Button icon={ArrowLeft} onClick={() => restoreBrowserTarget(null)}>
                返回会话列表
              </Button>
            )}
            <Button
              ref={navigationButton}
              icon={PanelLeft}
              aria-haspopup="dialog"
              aria-expanded={navigationDrawer === "open"}
              onClick={() => setNavigationDrawer("open")}
            >
              会话导航
            </Button>
            <IconButton icon={Search} label="转到工作区或 Agent（Ctrl+K）" onClick={() => setPalette("search")} />
          </div>
        )}
        {tabTools.dialog}
        <SessionBrowser
          key={sessionPage?.kind === "pending" ? "pending" : "browse"}
          page={sessionPage}
          focusHeading={!narrow}
          machines={sessionMachines}
          spaces={allSpaces}
          directories={derivedSpaces}
          agents={visibleAgents}
          onOpen={visitAgent}
          footer={footer}
        />
        <ActiveResult.Provider
          value={
            reading && viewedAgent && viewedSession
              ? { agent: viewedAgent, sessionId: viewedSession, acknowledge }
              : null
          }
        >
          <section
            className="homecli-main"
            aria-label={liveTerminal?.owner.name ?? toolSpace?.name}
            hidden={!!sessionPage}
          >
            {currentSavedSpace && (
              <div className="homecli-space-frame">
                {spaceHeader()}
                {offlineNotice}
              </div>
            )}
            <div
              ref={body}
              className="homecli-space-body"
              data-overlay={overlay || undefined}
              style={{ "--inspector-width": `${inspector}px` } as CSSProperties}
            >
              {liveTerminal ? (
                <div className="homecli-space-content" inert={overlay && toolsOpen && !!toolSpace} {...terminalPanel}>
                  {error && <p role="status">{error}</p>}
                  {taskRunLink(liveTerminal.agent.sessionId)}
                  {liveTerminal.agent.sessionId && modules.automations && onNavigate && (
                    <SessionPlanLinks sessionId={liveTerminal.agent.sessionId} onNavigate={onNavigate} />
                  )}
                  {!currentSavedSpace && offlineNotice}
                  {desktop &&
                    localWritable &&
                    attachedAgent?.external &&
                    !attachedAgent.parentId &&
                    currentSavedSpace &&
                    attachedAgent.spaceId === currentSavedSpace.id && (
                      <Button
                        disabled={busy || liveOffline || liveInvalid || liveEnded}
                        onClick={async () => {
                          const begun = ++navigation.current;
                          const finish = beginWrite();
                          let saved = false;
                          try {
                            const { sessionId } = await engine.call<{ sessionId: string }>(
                              "homecli.sessions.takeover",
                              {
                                agentId: attachedAgent.id,
                                spaceId: currentSavedSpace.id,
                                spaceRevision: currentSavedSpace.revision,
                              },
                              { write: true },
                            );
                            saved = true;
                            await refresh();
                            if (navigation.current !== begun) return;
                            clearLiveTerminal();
                            if (remote) setRemoteFocus({ id: sessionId, request: createRequestId() });
                            else setRequestedSession({ spaceId: currentSavedSpace.id, sessionId });
                          } catch (e) {
                            if (navigation.current === begun) setError(e instanceof Error ? e.message : String(e));
                          } finally {
                            finish(saved);
                          }
                        }}
                      >
                        接管会话并授权输入和终止
                      </Button>
                    )}
                  <LiveWorkspaceTerminal
                    key={`${liveTerminal.connection}:${attachedAgent?.address ?? liveTerminal.agent.address ?? ""}`}
                    selection={liveTerminal}
                    endpoint={engine.endpoint}
                    visible={workspaceActive}
                    showSpaceHeading={!currentSavedSpace}
                    ended={liveEnded}
                    invalid={liveInvalid}
                    offline={liveOffline}
                    currentAddress={attachedAgent?.address}
                    activity={attachedAgent ? agentActivity(attachedAgent) : undefined}
                    onAssign={
                      desktop && localWritable && attachedAgent?.external && !attachedAgent.offline
                        ? (element) => {
                            assignTrigger.current = element;
                            setAssigning(liveTerminal);
                          }
                        : undefined
                    }
                    onBack={
                      liveTerminal.derivedId
                        ? () => {
                            const id = liveTerminal.agent.machineId ?? "local";
                            setSessionPage({
                              kind: "inbox",
                              machine: { id, name: liveTerminal.agent.machine ?? "本机" },
                            });
                          }
                        : undefined
                    }
                    onClose={() => {
                      clearLiveTerminal();
                      if (!desktop) setBrowserTarget(space?.id ?? null);
                      liveCloseFocus.current?.focus();
                    }}
                    onReconnect={() => reconnectLiveTerminal(liveTerminal)}
                    onSave={
                      liveTerminal.derivedId && localWritable
                        ? () => {
                            const machine = hosts.data?.machines.find(({ id }) => id === liveTerminal.agent.machineId);
                            setSpaceForm({
                              discovered: {
                                spaceId: liveTerminal.derivedId!,
                                agentId: liveTerminal.agent.id,
                                root: liveTerminal.owner.root,
                              },
                              name: liveTerminal.owner.name,
                              folder: liveTerminal.owner.root ?? "",
                              ...(machine && { machine }),
                            });
                          }
                        : undefined
                    }
                  />
                  {footer}
                </div>
              ) : remote ? (
                <div className="homecli-space-content" inert={overlay && toolsOpen && !!toolSpace} {...terminalPanel}>
                  {error || presetStatus ? <p role="status">{error ?? presetStatus}</p> : null}
                  {targetView.isError ? <p role="alert">{targetView.error.message}</p> : null}
                  {targetView.data ? (
                    <TargetWorkspaceCanvas
                      key={remote.id}
                      scope={{ spaceId: remote.id, spaceRevision: remote.revision }}
                      view={targetView.data}
                      machineId={remote.machineId}
                      machine={machine?.name ?? "机器待绑定"}
                      spaceName={remote.name}
                      rootDirectory={remote.root}
                      worktrees={projectTrees}
                      requestedLaunch={targetLaunch?.spaceId === remote.id ? targetLaunch : undefined}
                      clearRequestedLaunch={() => setTargetLaunch(undefined)}
                      launchButton={headingLaunch}
                      recoveries={targetRecoveries.filter(({ spaceId }) => spaceId === remote.id)}
                      onRecovery={(request, keep) =>
                        setTargetRecoveries((items) =>
                          keep
                            ? [...items.filter(({ id }) => id !== request.id), request]
                            : items.filter(({ id }) => id !== request.id),
                        )
                      }
                      connected={remoteOnline}
                      connectionName={`${hosts.data?.core?.id ?? ""}:${machine?.id ?? ""}:${machine?.name ?? ""}`}
                      activities={
                        new Map(
                          agentRows.flatMap((agent) =>
                            agent.sessionId ? [[agent.sessionId, agentActivity(agent)] as const] : [],
                          ),
                        )
                      }
                      onView={(next) =>
                        qc.setQueryData<WorkspaceView>(
                          queryKey(engine.vaultId, "homecli.layout.get", scope),
                          (current) => (current && current.version > next.version ? current : next),
                        )
                      }
                      busy={busy}
                      beginWrite={() => (writeReceipt.current ? undefined : beginWrite())}
                      onNotice={setNotice}
                      onOpenSettings={() => onNavigate?.("settings", "homecli")}
                      onReview={() => setAux("changes")}
                      requestedSession={remoteFocus}
                      onPaneFocus={(id) => focusedSessionBySpace.current.set(remote.id, id)}
                      onPaneContext={(pane) => {
                        setFocusedTargetPane(pane ? { spaceId: remote.id, pane } : undefined);
                        if (pane?.cwd)
                          setCheckoutSelection((current) =>
                            current?.worktree.root === worktreeForDirectory(projectTrees ?? [], pane.cwd)?.root
                              ? current
                              : undefined,
                          );
                      }}
                      checkoutRoot={checkoutRoot}
                      checkoutUnavailable={checkoutUnavailable}
                      checkoutLanding={checkoutLanding}
                      shortcuts={shortcuts}
                      onClosing={() => invalidateSelection(remote.id)}
                      onOpenLink={terminalLink}
                      onLaunchReadiness={setTargetReady}
                    />
                  ) : (
                    <SpaceDirectoryNotice
                      space={remote}
                      onBind={
                        machine ? () => setMachinePicker({ id: machine.id, request: createRequestId() }) : undefined
                      }
                    />
                  )}
                  {footer}
                </div>
              ) : (
                <div className="homecli-space-content" inert={overlay && toolsOpen && !!toolSpace} {...terminalPanel}>
                  <HcRuntimeStatus desktop={desktop && workspaceActive} compact onReady={onCoreReady} />
                  {presetStatus ? <p role="status">{presetStatus}</p> : null}
                  {space ? (
                    <SpaceDirectoryNotice
                      space={space}
                      onBind={
                        view?.writable
                          ? () => setSpaceForm({ id: space.id, revision: space.revision, name: space.name, folder: "" })
                          : undefined
                      }
                    />
                  ) : null}
                  {error ? (
                    <div role="alert" className="hu-callout danger">
                      <p>{error}</p>
                    </div>
                  ) : null}
                  {recovery ? (
                    <div className="hu-callout" role="status" data-testid="workspace-launch-recovery">
                      <p>
                        {recovery.outcome === "unknown"
                          ? "启动结果待核对。可使用原请求找回终端。"
                          : "确认尚未创建终端。可按原配置重试。"}
                      </p>
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void launch(
                            { ...recovery.intent, navigation: navigation.current },
                            recovery.provider,
                            recovery.options,
                          )
                        }
                      >
                        {recovery.outcome === "unknown" ? "核对原启动" : "重试原启动"}
                      </Button>
                    </div>
                  ) : null}
                  {!recovery
                    ? list
                        .filter(({ state }) => state === "unknown")
                        .map((session) => (
                          <div
                            key={session.id}
                            className="hu-callout"
                            data-testid="workspace-persisted-launch-recovery"
                          >
                            <p role="status">{session.name} · 启动结果待核对</p>
                            <Button onClick={() => void act("homecli.sessions.recover", session.id)}>核对原启动</Button>
                          </div>
                        ))
                    : null}
                  {pending && (
                    <Button disabled={!editable} onClick={() => void requestClose(pending.selection, true)}>
                      重新核实关闭结果
                    </Button>
                  )}
                  {taskRunLink(currentSession)}
                  {currentSession && modules.automations && onNavigate && (
                    <SessionPlanLinks sessionId={currentSession} onNavigate={onNavigate} />
                  )}
                  {moving ? (
                    <div className="homecli-workspace-move" role="status">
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
                      <Button onClick={() => void Promise.all([workspace.refetch(), sessions.refetch()])}>
                        重试定位
                      </Button>
                    </div>
                  ) : null}
                  {checkoutLanding && (
                    <CheckoutLaunch
                      worktree={checkoutLanding}
                      compact={Boolean(tab && hasPane(tab.pane))}
                      disabled={!canOpenLocalLaunch}
                      unavailable={checkoutUnavailable}
                      onLaunch={(trigger) => setMenu(startTarget({ kind: "tab" }, trigger))}
                    />
                  )}
                  {detached && cur ? (
                    <div role="status">
                      {cur.state === "running" ? "正在核对会话与控制权" : (cur.error ?? "会话已结束")}
                      <Button onClick={() => setActive(null)}>返回</Button>
                    </div>
                  ) : tab && hasPane(tab.pane) ? (
                    <WorkspaceCanvas
                      key={space?.id}
                      renderFrame={(actions, canvas) => (
                        <>
                          <div
                            className="homecli-tabs"
                            {...tabTools.gestures}
                            hidden={!visibleTabs.some(({ pane }) => hasPane(pane))}
                          >
                            <TabStrip
                              idBase={tabsId}
                              label="工作区标签"
                              appearance="workspace"
                              tabs={visibleTabs.filter(({ pane }) => hasPane(pane)).map(tabDisplay)}
                              activeId={!tab || !hasPane(tab.pane) ? null : tab.id}
                              tabTestId="workspace-tab"
                              onActivate={selectTab}
                              {...(editable &&
                                !moving && {
                                  onClose: (ids: readonly string[]) => requestClose({ kind: "tabs", ids: [...ids] }),
                                })}
                              closeLabel={(entry) => {
                                const row = tabOrder.find((item) => item.id === entry.id);
                                const task =
                                  row &&
                                  leaves(row.pane).some(
                                    ({ sessionId }) =>
                                      sessionId &&
                                      (list.find((s) => s.id === sessionId)?.controlled ||
                                        list.find((s) => s.id === sessionId)?.waiting?.taskRun ||
                                        agentRows.some((a) => a.sessionId === sessionId && a.controlled)),
                                  );
                                return (task ? "停止任务运行并关闭" : "终止并关闭") + entry.label;
                              }}
                              extraActions={(entry) => tabTools.actions(entry.id)}
                              testId="homecli-workspace-tabstrip"
                              actions={
                                <>
                                  {actions}
                                  {shortcuts}
                                </>
                              }
                            />
                          </div>
                          <div
                            className="homecli-workspace-panel"
                            role="tabpanel"
                            aria-labelledby={stripTabId(tabsId, tab.id)}
                          >
                            {canvas}
                          </div>
                        </>
                      )}
                      pane={tab.pane}
                      shellDisplay={shellDisplay}
                      visible={workspaceActive}
                      active={currentLeaf?.id ?? null}
                      terminalFocus={livePaneFocus}
                      zoom={zoom}
                      retained={moving?.leaf ?? null}
                      cached={cached}
                      sessions={list}
                      worktrees={projectTrees}
                      endpoint={engine.endpoint}
                      workspace={space ?? undefined}
                      editable={editable}
                      launchable={boundSpace}
                      showReview={showReview && active === currentLeaf?.sessionId}
                      status={stateBadge}
                      onFocus={(leafId, sessionId) => {
                        if (writeReceipt.current) ++navigation.current;
                        tabFocus(tab.id, leafId, sessionId, zoom);
                        const cwd = list.find(({ id }) => id === sessionId)?.cwd;
                        if (leafId !== currentLeaf?.id && sessionId)
                          setCheckoutSelection((current) =>
                            cwd && current?.worktree.root === worktreeForDirectory(projectTrees ?? [], cwd)?.root
                              ? current
                              : undefined,
                          );
                      }}
                      onRequest={(trigger, leaf, direction) => {
                        if (moving && direction) moveTo(leaf, direction);
                        else if (menu?.trigger === trigger) dismissMenu();
                        else
                          setMenu(
                            startTarget(
                              { kind: "leaf", tab: tab.id, leaf, ...(direction ? { direction } : {}) },
                              trigger,
                            ),
                          );
                      }}
                      onMoveStart={(leaf) => {
                        if (!view) return;
                        dismissMenu(false);
                        setMoveSource({ spaceId: view.spaceId, tab: tab.id, leaf, version: view.version });
                      }}
                      onDetach={(leaf) => {
                        if (!view) return;
                        const id = createRequestId();
                        const layout = detachPane(view.layout, moving?.tab ?? tab.id, leaf, id);
                        if (!layout || !editable || (moving && moving.version !== view.version)) return cancelMove();
                        setMoveSource(null);
                        void edit(view, layout, { tab: id, leaf });
                      }}
                      onMoveDrop={moveTo}
                      onHoverTab={(id) => {
                        if (moving && id !== tab.id) selectTab(id);
                      }}
                      onMoveCancel={cancelMove}
                      onSwap={(source, target) => {
                        if (!view) return;
                        const leaf = openLeaves.find(({ id }) => id === source);
                        if (!leaf) return;
                        const next = movePane(
                          view.layout,
                          { tab: tab.id, leaf: source },
                          { tab: tab.id, leaf: target },
                          "center",
                          createRequestId(),
                        );
                        if (next !== view.layout) void edit(view, next, { tab: tab.id, leaf });
                      }}
                      onClose={(leaf) => void requestClose({ kind: "pane", tab: tab.id, leaf })}
                      canControl={(leafId) => terminalControls.get(leafId)?.canInput === true}
                      onOpenLink={terminalLink}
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
                          return {
                            ...entry,
                            pane: replacePane(entry.pane, id, (node) =>
                              node.kind === "split" ? { ...node, ratio } : node,
                            ),
                          };
                        });
                        void edit(view, { tabs });
                      }}
                      onReview={(sessionId) => {
                        const location = view && locatePane(view.layout, sessionId);
                        if (!location) return;
                        setShowReview(active !== sessionId || !showReview);
                        tabFocus(location.tab, location.leaf, sessionId, zoom);
                      }}
                      onTerminalControl={updateTerminalControl}
                      onInterrupt={(id, leaf) => {
                        const control = terminalControls.get(leaf);
                        if (control?.canInput) void act("homecli.sessions.interrupt", id, control.id);
                      }}
                      onRename={(id) => {
                        const session = list.find((item) => item.id === id);
                        if (session) setRenamingPane({ id, name: session.name });
                      }}
                    />
                  ) : checkoutLanding ? null : !space || view ? (
                    <div className="homecli-workspace-empty">
                      {space ? (
                        <EmptyState
                          icon={FolderOpen}
                          title="新建会话"
                          hint="Space 已保存。可以在这个目录启动 Agent CLI 或 Shell。"
                          action={
                            <Button
                              icon={Plus}
                              disabled={!canOpenLocalLaunch}
                              onClick={(event) => openLocalLaunch(event.currentTarget)}
                            >
                              启动会话
                            </Button>
                          }
                        />
                      ) : (
                        "没有打开的 Space。新建一个（Ctrl+Shift+N）。"
                      )}
                    </div>
                  ) : !workspace.isError ? (
                    <p role="status" className="hu-hint-text">
                      正在读取工作区…
                    </p>
                  ) : null}
                  {footer}
                </div>
              )}
              {toolsOpen && toolSpace ? (
                <div
                  id={inspectorId}
                  className="homecli-inspector"
                  role={overlay ? "dialog" : "region"}
                  aria-label="工作区工具"
                >
                  {!overlay && (
                    <AdjustableSeparator
                      variant="pane"
                      label="调整工作区工具宽度"
                      controls={inspectorId}
                      value={inspector}
                      min={220}
                      max={maxInspector}
                      step={16}
                      edge="end"
                      onChange={setInspectorWidth}
                      onReset={() => setInspectorWidth(310)}
                    />
                  )}
                  <WorkbenchAuxiliary
                    hidden={graphShown}
                    title={
                      aux === "history"
                        ? "会话历史"
                        : aux === "files"
                          ? "文件"
                          : aux === "changes"
                            ? "变更"
                            : "预览与审查"
                    }
                    regionLabel={aux === "files" ? "工作区文件" : aux === "changes" ? "工作区变更" : undefined}
                    panelLabel={spaceViews.find(({ id }) => id === aux)?.label}
                    bodyRef={auxiliaryBody}
                    scrollMemory={{
                      key: JSON.stringify([toolKey, aux, worktreeSpace === toolSpace.id]),
                      positions: auxiliaryScroll.current,
                    }}
                    onClose={() => {
                      if (aux === "files" && worktreeSpace === toolSpace.id) returnToFiles();
                      else {
                        setAux(null);
                        setShowReview(false);
                        toolsTrigger.current?.focus();
                      }
                    }}
                    onEscape={worktreeSpace === toolSpace.id && aux === "files" ? returnToFiles : undefined}
                    actions={
                      aux === "files" &&
                      desktop &&
                      !!currentCheckout &&
                      !checkoutUnavailable &&
                      (!remote || remoteOnline) &&
                      localWritable &&
                      worktreeSpace !== toolSpace.id ? (
                        <Hint label="新建 Git 工作树" dismiss="instant">
                          <IconButton
                            ref={fileWorktreeTrigger}
                            type="button"
                            icon={FolderTree}
                            label="新建 Git 工作树"
                            onClick={() => showWorktrees(toolSpace.id)}
                          />
                        </Hint>
                      ) : undefined
                    }
                  >
                    <ChoiceSegmented
                      appearance="underline"
                      label="工作区工具"
                      items={[...spaceViews, ...(reviewOpen ? [{ id: "review", label: "审阅", icon: FileText }] : [])]}
                      value={aux ?? "review"}
                      onChange={(id) => {
                        setShowReview(id === "review");
                        selectTool(id === "review" ? null : (id as AuxiliaryView));
                      }}
                    />
                    <div hidden={aux === "history" && !reviewOpen}>
                      <WorkbenchToolGroup
                        icon={FolderOpen}
                        label="工作区文件"
                        count={aux === "files" ? countFor("files") : undefined}
                        expanded={aux === "files"}
                        onToggle={!toolsDisabled ? () => selectTool(aux === "files" ? null : "files") : undefined}
                      >
                        {aux === "files" && toolContent}
                      </WorkbenchToolGroup>
                      <WorkbenchToolGroup
                        icon={GitBranch}
                        label="Git 变更"
                        count={aux === "changes" ? countFor("changes") : undefined}
                        expanded={aux === "changes"}
                        onToggle={!toolsDisabled ? () => selectTool(aux === "changes" ? null : "changes") : undefined}
                      >
                        {aux === "changes" && toolContent}
                      </WorkbenchToolGroup>
                      <WorkbenchToolGroup
                        icon={FileText}
                        label="预览与审查"
                        count={reviewOpen ? countFor("review") : undefined}
                        expanded={reviewOpen}
                        onToggle={canReviewPane ? () => setShowReview(!showReview) : undefined}
                      >
                        {reviewOpen && !checkoutUnavailable && (
                          <Button icon={GitBranch} onClick={(event) => openGraph(event.currentTarget, true)}>
                            提交图谱
                          </Button>
                        )}
                        {reviewOpen &&
                          cur &&
                          space &&
                          (checkoutUnavailable ? (
                            <p role="status">请选择有效工作树后重开审查。</p>
                          ) : (
                            <ReviewPanel
                              key={toolKey}
                              spaceId={space.id}
                              spaceRevision={space.revision}
                              checkoutRoot={checkoutRoot}
                              sessionId={cur.id}
                              running={cur.state === "running"}
                              provider={cur.provider}
                              control={reviewControl}
                              onCommentCount={countReviewComments}
                            />
                          ))}
                      </WorkbenchToolGroup>
                    </div>
                    {aux === "history" && toolContent}
                  </WorkbenchAuxiliary>
                  {graphShown && (
                    <div className="homecli-graph-main homecli-machine-connection" data-state={graphMachineState}>
                      {remote && !remoteOnline ? (
                        <div role="status">
                          目标机离线，无法读取提交图谱。<Button onClick={closeGraph}>返回工作区变更</Button>
                        </div>
                      ) : (
                        <WorkspaceChangeGraph
                          key={graphKey}
                          scopeKey={graphMemoryKey}
                          review={graphScope?.review === true}
                          space={toolSpace}
                          remote={!!remote}
                          device={{
                            name: machine?.name ?? (remote ? "机器待绑定" : "本机"),
                            icon: remote ? Server : Monitor,
                            connected: graphConnected,
                            status: machineStateLabel[graphMachineState] ?? "需要更新",
                          }}
                          checkoutRoot={checkoutRoot}
                          selection={graphSelection}
                          onSelectionChange={(graph) =>
                            setGraphBrowsing((previous) =>
                              previous.revision === graphBrowsing.revision
                                ? {
                                    revision: previous.revision,
                                    selections: { ...previous.selections, [graphMemoryKey]: graph },
                                  }
                                : previous,
                            )
                          }
                          onClose={closeGraph}
                        />
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </section>
        </ActiveResult.Provider>
        <DialogPresence>
          {(presentation) =>
            assigning && (
              <AssignSessionDialog
                presentation={presentation}
                agent={assigning.agent}
                spaces={assignableSpaces}
                trigger={assignTrigger}
                onClose={() => setAssigning(undefined)}
                onAssigned={(owner) => {
                  lastLiveBySpace.current.set(owner.id, assigning.agent.id);
                  if (assigning.agent.machineId) setRemoteId(owner.id);
                  else {
                    setRemoteId(null);
                    setSpaceId(owner.id);
                  }
                  setLiveTerminal((current) =>
                    current?.connection === assigning.connection
                      ? {
                          ...current,
                          owner,
                          derivedId: undefined,
                          request: createRequestId(),
                          agent: { ...current.agent, spaceId: owner.id },
                        }
                      : current,
                  );
                  setAssigning(undefined);
                  void refresh();
                }}
              />
            )
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            spaceDelete ? (
              <Dialog
                {...presentation}
                compact
                title="删除工作空间配置"
                initialFocusRef={cancelDeleteSpace}
                returnFocusRef={spaceActionInvoker}
                resolveReturnFocus={() =>
                  narrow
                    ? navigationButton.current
                    : (desktopNavigation.current?.querySelector<HTMLElement>("button:not([disabled])") ?? null)
                }
                error={spaceError}
                testId="space-delete-dialog"
                busy={isSavingSpace}
                onClose={closeSpaceDelete}
                actions={
                  <>
                    <Button ref={cancelDeleteSpace} disabled={isSavingSpace} onClick={closeSpaceDelete}>
                      取消
                    </Button>
                    {knownActive && !deletePreview ? (
                      <Button loading={isSavingSpace} onClick={() => void previewSpaceStop(spaceDelete)}>
                        查看停止范围
                      </Button>
                    ) : (
                      <Button
                        variant="danger"
                        loading={isSavingSpace}
                        disabled={knownActive && !canStopSpace}
                        data-testid="space-delete-confirm"
                        onClick={() => void confirmSpaceDelete(spaceDelete, canStopSpace ? deletePreview : undefined)}
                      >
                        {canStopSpace ? "停止后删除配置" : "删除配置"}
                      </Button>
                    )}
                  </>
                }
              >
                <p>
                  {hosts.data?.machines.find(({ id }) => id === spaceDelete.machineId)?.name ?? "本机"} /{" "}
                  <strong>{spaceDelete.name}</strong> · <code>{spaceDelete.root || "目录待绑定"}</code>
                </p>
                <p>{knownActive ? "请核对活动会话，然后选择如何停止。" : "删除配置会保留项目目录、文件和原生历史。"}</p>
                {knownActive ? (
                  <ul className="homecli-close-impacts">
                    {activeSpaceAgents.map((agent) => (
                      <li key={agent.id}>
                        <strong>{agent.title}</strong> · {activityLabels[agentActivity(agent)]}
                        <Button
                          controlSize="compact"
                          disabled={isSavingSpace}
                          onClick={() => {
                            closeSpaceDelete();
                            chooseAgent(agent, spaceDelete);
                          }}
                        >
                          查看
                        </Button>
                      </li>
                    ))}
                    {activeWithoutAgent.map((session) => (
                      <li key={session.id}>
                        <strong>{session.name}</strong> · {session.state === "running" ? "运行中" : "待核对"}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {deletePreview ? (
                  canStopSpace ? (
                    <p>
                      将结束{" "}
                      {deletePreview.impact.terminals
                        .filter(({ action }) => action === "terminate" || action === "stop-task")
                        .map(({ name }) => name)
                        .join("、")}
                      。
                    </p>
                  ) : (
                    <p>这些会话需要从原会话或任务入口处理。</p>
                  )
                ) : null}
              </Dialog>
            ) : null
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            spaceForm ? (
              <FormDialog
                {...presentation}
                title={spaceForm.discovered ? "保存为常用 Space" : spaceForm.id ? "编辑 Space" : "新建 Space"}
                dismissOnBackdrop={!spaceForm.id && !spaceForm.discovered}
                busy={isSavingSpace}
                compact
                returnFocusRef={spaceActionInvoker}
                error={spaceError}
                testId="space-dialog"
                onClose={closeSpaceForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveSpaceConfiguration();
                }}
                actions={(formId) => (
                  <>
                    <Button disabled={isSavingSpace} onClick={closeSpaceForm}>
                      取消
                    </Button>
                    <Button
                      variant="primary"
                      disabled={
                        isSavingSpace ||
                        (spaceForm.machine && formMachine?.state !== "connected") ||
                        !spaceForm.name.trim() ||
                        !spaceForm.folder.trim()
                      }
                      data-testid="space-save"
                      type="submit"
                      form={formId}
                    >
                      {spaceForm.discovered ? "保存并打开" : spaceForm.id ? "保存修改" : "创建 Space"}
                    </Button>
                  </>
                )}
                main={
                  <div className="homecli-hc-machine-form">
                    <p className="homecli-space-location">
                      {spaceForm.machine
                        ? `${spaceForm.machine.name} · ${spaceForm.machine.target}`
                        : `本机 · ${hosts.data?.engineHost ?? ""}`}
                    </p>
                    {spaceForm.machine && formMachine?.state !== "connected" ? (
                      <p role="status">{formMachine?.why ?? "目标机未连接，请先重连。"}</p>
                    ) : null}
                    <Field label="工作目录">
                      <div className="row">
                        <input
                          aria-label="工作目录"
                          autoFocus
                          className="hu-flex-fill"
                          value={spaceForm.folder}
                          readOnly={!!spaceForm.discovered?.root}
                          placeholder="/home/you/projects/huhu"
                          onChange={(e) => updateSpaceFolder(e.target.value)}
                        />
                        {!spaceForm.machine &&
                        (!spaceForm.discovered || !liveTerminal?.owner.root) &&
                        host()?.pickOpenPath ? (
                          <Button
                            onClick={() =>
                              void host()
                                ?.pickOpenPath("directory")
                                .then((p) => {
                                  if (p) updateSpaceFolder(p);
                                })
                            }
                          >
                            选择…
                          </Button>
                        ) : null}
                      </div>
                    </Field>
                    <Field label="工作空间名称">
                      <input
                        aria-label="工作空间名称"
                        value={spaceForm.name}
                        placeholder="例如：HUHU 开发"
                        onChange={(e) => setSpaceForm({ ...spaceForm, name: e.target.value })}
                      />
                    </Field>
                    <p className="hu-hint-text">
                      {spaceForm.discovered
                        ? "同目录的其他外部终端也会按归属规则显示。"
                        : spaceForm.id
                          ? "修改目录后，新会话将使用新目录。"
                          : "创建后即可在这个 Space 中启动会话。"}
                    </p>
                  </div>
                }
              />
            ) : null
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            renamingPane ? (
              <Dialog
                {...presentation}
                title="重命名分栏"
                onClose={() => setRenamingPane(undefined)}
                actions={
                  <Button
                    variant="primary"
                    disabled={!renamingPane.name.trim()}
                    onClick={() => {
                      const { id, name } = renamingPane;
                      setRenamingPane(undefined);
                      void engine
                        .call("homecli.sessions.rename", { id, name: name.trim() }, { write: true })
                        .then(refresh, (failure: Error) => setError(failure.message));
                    }}
                  >
                    保存
                  </Button>
                }
              >
                <Field label="分栏名称">
                  <input
                    aria-label="分栏名称"
                    autoFocus
                    value={renamingPane.name}
                    onChange={(event) => setRenamingPane({ ...renamingPane, name: event.currentTarget.value })}
                  />
                </Field>
              </Dialog>
            ) : null
          }
        </DialogPresence>
        <DialogPresence afterClose={focusPlacedPane}>
          {(presentation) =>
            menu ? (
              <LaunchMenu
                presentation={presentation}
                key={menu.id}
                trigger={menu.trigger ?? null}
                machine="本机"
                space={menu.space.name}
                root={menu.space.root}
                destination={menu}
                split={menu.split}
                worktrees={desktop ? projectTrees : undefined}
                detected={detected.data ?? []}
                templates={templates.data}
                templateError={templates.error?.message}
                preferredTemplate={menu.preferredTemplate}
                settings={agentSettings.data?.settings ?? emptyAgentSettings()}
                onLaunch={({ provider, options, target, checkoutRoot, cwd }) =>
                  void launch({ ...menu, target, checkoutRoot, cwd }, provider, options)
                }
                onOpenSettings={() => (dismissMenu(false), onNavigate?.("settings", "homecli"))}
                onClose={() => dismissMenu()}
              />
            ) : null
          }
        </DialogPresence>
        <DialogPresence>
          {(presentation) =>
            palette ? (
              <WorkbenchPalette
                presentation={presentation}
                key={palette}
                mode={palette}
                actions={palette === "commands" ? quickActions : searchActions}
                onClose={() => setPalette(null)}
              />
            ) : null
          }
        </DialogPresence>
      </div>
    </div>
  );
}

function SessionPlanLinks({ sessionId, onNavigate }: { sessionId: string; onNavigate: ModuleProps["onNavigate"] }) {
  const plans = useCapability<typeof PlanListPageSchema._output>("automations.plans.list", {
    limit: 100,
    actionId: "homecli.observe.status",
    sourcePlugin: "homecli",
    sourceObject: { kind: "homecli-observation", id: sessionId },
  });
  if (!plans.data?.plans.length) return null;
  return (
    <div className="hu-row" aria-label="原会话的状态观察">
      {plans.data.plans
        .filter((p) => p.state !== "retired")
        .map((plan) => (
          <AutomationPlanLink
            key={plan.planId}
            planId={plan.planId}
            onNavigate={onNavigate}
            label={`管理观察 · ${plan.title}`}
          />
        ))}
    </div>
  );
}
