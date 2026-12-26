import type { LaunchOptions } from "./LaunchMenu.js";
import { BrowserNavigation } from "@huhu/workbench/web-location";
import { useNarrowNavigation } from "@huhu/ui";
import type { TerminalControl } from "@huhu/ui/terminal";
import { host, useCapability, useEngine, useModuleIcons, useQueryClient, type ModuleProps } from "@huhu/workbench";
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { HistoryAction, HistorySelection } from "./history/HistoryPanel.js";
import type { WorkspaceFileBrowsing } from "./WorkspaceFilesPanel.js";
import type { WorktreeLocation } from "../engine/project-worktrees.js";
import type { AgentSelection } from "./WorkbenchAgentTree.js";
import { onWorkbenchCommand } from "./workbench-command.js";
import type { WorkspaceChangeBrowsing } from "./WorkbenchChanges.js";
import type { PaneContext } from "./pane-tools.js";
import type { TargetLaunchRequest } from "./TargetWorkspaceCanvas.js";
import type { MachineStatus } from "../shared/machines.js";
import type { Space } from "../shared/space.js";
import type { WorkspaceSession as Session } from "./WorkspaceCanvas.js";
import type { ClosePreview } from "./workspace-close.js";
import type { PaneLeaf, WorkspaceTarget, WorkspaceView } from "../shared/workspace-layout.js";
import type { LiveTerminalSelection } from "./LiveWorkspaceTerminal.js";
import type { AuxiliaryView } from "./workspace-inspector-layout.js";
import { readSpaceSelection, type WorkspaceLocation } from "./space-navigation.js";
import type { SessionPage } from "./SessionBrowser.js";
import type { SpaceFormDraft } from "./WorkspaceOverlayDialogs.js";

export interface LaunchIntent {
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
export type HistoryLocation = {
  spaceId: string;
  sessionId: string;
  terminalId: string;
  generation: string;
  tab: string | null;
  leaf: string | null;
};
export type LaunchParameters = LaunchOptions & { history?: HistorySelection & { action: HistoryAction } };

type LaunchRecovery = {
  intent: Omit<LaunchIntent, "trigger">;
  provider: string;
  options: LaunchParameters;
  outcome: "unknown" | "not-created";
};
export function useHomecliState({ onNavigate, registerLeaveGuard, active: workspaceActive = true }: ModuleProps) {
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
  const [spaceForm, setSpaceForm] = useState<SpaceFormDraft | null>(null);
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

  const dismissMenu = (restore = true) => {
    pendingLaunchFocus.current = restore ? menu : null;
    setMenu(null);
  };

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
  return {
    engine,
    modules,
    qc,
    spaces,
    restoring,
    setRestoring,
    spaceId,
    setSpaceId,
    browserTarget,
    setBrowserTarget,
    browserNavigation,
    browserRestore,
    setBrowserRestore,
    browserReturnSpace,
    browserLocationRestored,
    active,
    setActive,
    placementIntent,
    setPlacementIntent,
    openUnplaced,
    tabsId,
    toolsTrigger,
    closeWaiting,
    requestedSession,
    setRequestedSession,
    menu,
    setMenu,
    pendingLaunchFocus,
    recoveries,
    setRecoveries,
    targetRecoveries,
    setTargetRecoveries,
    targetLaunch,
    setTargetLaunch,
    targetReady,
    setTargetReady,
    headingLaunch,
    focusTarget,
    setFocusTarget,
    moveSource,
    setMoveSource,
    busy,
    setBusy,
    writeReceipt,
    navigation,
    spaceActionInvoker,
    spaceForm,
    setSpaceForm,
    newSpaceDrafts,
    openNewSpace,
    closeSpaceForm,
    updateSpaceFolder,
    spaceDelete,
    setSpaceDelete,
    deletePreview,
    setDeletePreview,
    worktreeSpace,
    setWorktreeSpace,
    checkoutSelection,
    setCheckoutSelection,
    focusedTargetPane,
    setFocusedTargetPane,
    fileWorktreeTrigger,
    auxiliaryBody,
    renamingPane,
    setRenamingPane,
    cancelDeleteSpace,
    spaceError,
    setSpaceError,
    aux,
    setAux,
    sidebarHidden,
    setSidebarHidden,
    narrow,
    navigationDrawer,
    setNavigationDrawer,
    navigationButton,
    desktopNavigation,
    mobileNavigation,
    afterNavigationClose,
    closeNavigation,
    fromNavigation,
    spaceActionReturnTarget,
    remoteId,
    setRemoteId,
    machinePicker,
    setMachinePicker,
    sessionPage,
    setSessionPage,
    assigning,
    setAssigning,
    assignTrigger,
    liveTerminal,
    setLiveTerminal,
    livePaneFocus,
    setLivePaneFocus,
    focusedSessionBySpace,
    lastLiveBySpace,
    attachRequest,
    liveCloseFocus,
    peek,
    setPeek,
    peekTrigger,
    sessionFilter,
    savingSpace,
    isSavingSpace,
    setSavingSpace,
    remoteFocus,
    setRemoteFocus,
    palette,
    setPalette,
    searchAgents,
    setSearchAgents,
    presetStatus,
    setPresetStatus,
    workspaceFileBrowsing,
    workspaceChangeBrowsing,
    setWorkspaceChangeBrowsing,
    auxiliaryScroll,
    fileLink,
    setFileLink,
    showReview,
    setShowReview,
    terminalControls,
    setTerminalControls,
    error,
    setError,
    notice,
    setNotice,
    desktop,
    sessions,
    dismissMenu,
    selectSpace,
    selectTarget,
    clearLiveTerminal,
    onNavigate,
    registerLeaveGuard,
    workspaceActive,
  };
}
export type HomecliState = ReturnType<typeof useHomecliState>;
