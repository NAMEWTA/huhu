import { IconButton } from "@huhu/ui";
import { History, GitCompare } from "lucide-react";
import { createRequestId } from "@huhu/workbench";
import { useEffect } from "react";
import { spaceCanLaunch } from "../shared/space.js";
import { WorkspaceFooter } from "./WorkspaceChrome.js";
import { HomecliNavigationContent } from "./HomecliNavigationContent.js";
import { useWorkspaceHistoryAccess } from "./workspace-history-access.js";
import type { AuxiliaryView } from "./workspace-inspector-layout.js";
import { HcUpdateControl } from "./HcUpdateControl.js";
import { MachineOfflineNotice } from "./MachineOfflineNotice.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { PaneChanges } from "./usePaneChanges.js";
import type { LiveSessionActions } from "./useLiveSessionActions.js";
import type { WorkspaceCommands } from "./workspaceCommands.js";

export function useWorkspaceChrome(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  graphShown: boolean,
  changes: PaneChanges,
  agents: LiveSessionActions,
  commands: WorkspaceCommands,
) {
  const {
    focusedTargetPane,
    aux,
    sidebarHidden,
    narrow,
    navigationDrawer,
    navigationButton,
    fromNavigation,
    sessionPage,
    liveTerminal,
    peek,
    desktop,
    workspaceActive,
  } = home;
  const {
    core,
    hosts,
    remoteSpaces,
    remote,
    machine,
    remoteOnline,
    targetView,
    toolSpace,
    vault,
    scopedAgents,
    liveAgents,
    scopedSpaceId,
    visibleAgents,
    branches,
  } = catalog;
  const { paneContext, overlay } = panes;
  const { currentSession } = changes;
  const { attachedAgent, liveOffline } = agents;
  const { spaceActions, currentSavedSpace } = commands;

  const toolsDisabled = !spaceCanLaunch(toolSpace) || (!!remote && !machine);
  const canReviewPane =
    !remote && !liveTerminal && !!changes.cur && !!catalog.space && currentSession === panes.currentLeaf?.sessionId;
  const reviewOpen = Boolean(canReviewPane && home.showReview);
  const toolsOpen = Boolean(aux || reviewOpen);
  function selectTool(view: AuxiliaryView | null) {
    if (view === "files" && aux !== "files") {
      home.setFileLink(undefined);
      home.setWorktreeSpace(undefined);
    }
    if (view === "history") home.setShowReview(false);
    home.setAux(view);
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
    const trigger = home.toolsTrigger.current;
    const handle = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      home.setAux(null);
      home.setShowReview(false);
      trigger?.focus();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [overlay, toolsOpen]);

  const focusedTargetSession =
    remote && focusedTargetPane?.spaceId === remote.id ? focusedTargetPane.pane.sessionId : home.remoteFocus?.id;
  const terminalPanel = currentSavedSpace && !aux ? { role: "tabpanel", "aria-label": "终端" } : {};
  const offlineMachine = liveTerminal ? agents.liveMachine : machine;
  const offlineNotice = (liveTerminal ? liveOffline : remote && !remoteOnline) && (
    <MachineOfflineNotice
      machine={offlineMachine}
      hasLayout={!liveTerminal && !!targetView.data?.layout.tabs.length}
      onConnect={
        desktop && vault.data?.readOnly !== true && offlineMachine
          ? () => agents.reconnectMachine(offlineMachine)
          : undefined
      }
      checkUpdate={
        desktop && vault.data?.readOnly !== true && offlineMachine ? (
          <HcUpdateControl machine={offlineMachine} onChanged={() => void catalog.refresh()} />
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
    <WorkspaceFooter
      showMachine={sessionPage?.kind !== "inbox"}
      machine={(liveTerminal ? liveTerminal.agent.machine : machine?.name) ?? "本机"}
      branch={!liveTerminal?.derivedId ? branches.data?.branch : undefined}
      agentCount={agents.selectedAgents.length}
      needsAttention={agents.needsAttention}
      notice={home.notice}
      onCommands={() => home.setPalette("commands")}
    />
  );

  const sessionsKnown = desktop ? liveAgents.isSuccess : !!scopedSpaceId;
  const { historyDisabled, historyUnavailable, historyPending, historyCount } = useWorkspaceHistoryAccess({
    space: toolSpace,
    selectedSpaceId: currentSavedSpace?.id,
    toolsDisabled,
    desktop,
    remote: !!remote,
    remoteOnline,
    scopeError: remote ? remoteSpaces.isError || targetView.isError : home.spaces.isError || catalog.workspace.isError,
    branchesError: branches.isError,
    branchesLoading: branches.isLoading,
    canCheckWorktrees: panes.canCheckWorktrees,
    worktreesError: panes.checkoutListing.isError,
    worktreesReady: !!panes.projectTrees,
    workspaceActive,
    drawerOpen: navigationDrawer === "open",
    checkoutUnavailable: panes.checkoutUnavailable,
    checkoutRoot: panes.checkoutRoot,
  });
  function manageMachines(trigger: HTMLButtonElement) {
    fromNavigation(() => {
      home.spaceActionInvoker.current = home.spaceActionReturnTarget(trigger);
      home.setMachinePicker({ request: createRequestId() });
    });
  }
  const sidebarContent = (
    <HomecliNavigationContent
      narrow={narrow}
      sidebarHidden={sidebarHidden}
      page={sessionPage}
      sessionsKnown={sessionsKnown}
      historySelected={!sessionPage && aux === "history"}
      history={{ disabled: historyDisabled, count: historyCount, offline: !!remote && !remoteOnline }}
      launchDisabled={commands.launchDisabled}
      temporary={catalog.temporary}
      selectedSpaceId={toolSpace?.id}
      agentTree={{
        agents: visibleAgents,
        spaces: [...catalog.allSpaces, ...catalog.derivedSpaces],
        selected: sessionPage
          ? null
          : (peek?.id ?? liveTerminal?.agent.id ?? (remote ? focusedTargetSession : currentSession) ?? null),
        onOpen: (agent, trigger) => agents.visitAgent(agent, trigger, true),
        touch: narrow,
        unavailable:
          desktop || sessionsKnown
            ? undefined
            : !catalog.scopedSpace
              ? "请选择已绑定的工作区"
              : scopedAgents.isError
                ? "无法核对会话"
                : "正在核对会话…",
      }}
      spaceList={{
        local: catalog.availableSpaces,
        target: remoteSpaces.data ?? [],
        looseCounts: catalog.looseCounts,
        hosts: hosts.data?.machines ?? [],
        selected: sessionPage ? undefined : (liveTerminal?.owner.id ?? toolSpace?.id),
        selectedSession: sessionPage
          ? null
          : (liveTerminal?.agent.id ?? (remote ? focusedTargetSession : currentSession) ?? null),
        selectedRoot: panes.currentCheckout?.root,
        active: workspaceActive,
        agents: visibleAgents,
        scopedSpaceId,
        sessionStarts: new Map(
          catalog.allSessions.flatMap(({ id, spaceId, createdAt }) =>
            createdAt ? [[JSON.stringify([spaceId, id]), createdAt] as const] : [],
          ),
        ),
        localConnected: core.data?.state === "connected",
        localHcVersion: hosts.data?.core?.version ?? core.data?.version,
        localKeep: hosts.data?.local?.keepsRunningAfterLogout,
        desktop,
        writable: agents.localWritable,
        collapsed: !narrow && sidebarHidden,
        navigation: narrow,
        readOnly: vault.data?.readOnly === true,
        onNew: (machine) => fromNavigation(() => home.openNewSpace(machine)),
        onInbox: (machine) => fromNavigation(() => home.setSessionPage({ kind: "inbox", machine })),
        actions: spaceActions,
      }}
      failed={liveAgents.isError || scopedAgents.isError}
      failureMessage={liveAgents.error?.message ?? scopedAgents.error?.message}
      onManage={manageMachines}
      onLaunch={() =>
        fromNavigation(() => {
          home.setSessionPage(undefined);
          if (navigationButton.current) commands.openHeadingLaunch(navigationButton.current);
        })
      }
      onPage={(kind) => fromNavigation(() => home.setSessionPage({ kind }))}
      onHistory={() =>
        fromNavigation(() => {
          home.setSessionPage(undefined);
          selectTool("history");
        })
      }
      onSelectTaskSpace={(id) => home.selectSpace(id)}
    />
  );
  const paneAgent =
    paneContext?.sessionId &&
    visibleAgents.find(({ sessionId, spaceId }) => sessionId === paneContext.sessionId && spaceId === toolSpace?.id);
  const currentDirectory = liveTerminal
    ? (attachedAgent?.currentCwd ?? attachedAgent?.cwd ?? liveTerminal.agent.currentCwd ?? liveTerminal.agent.cwd)
    : (paneAgent && paneAgent.currentCwd) || panes.observedDirectory;
  const viewedAgent = liveTerminal ? attachedAgent : paneAgent;
  const viewedSession = liveTerminal ? liveTerminal.sessionId : paneContext?.sessionId;
  const reading =
    workspaceActive &&
    !sessionPage &&
    !navigationDrawer &&
    !peek &&
    !graphShown &&
    !(overlay && toolsOpen) &&
    !home.palette &&
    !home.menu &&
    !liveOffline &&
    !agents.liveInvalid &&
    !agents.liveEnded;
  return {
    toolsDisabled,
    canReviewPane,
    reviewOpen,
    toolsOpen,
    selectTool,
    shortcuts,
    terminalPanel,
    offlineNotice,
    footer,
    historyUnavailable,
    historyPending,
    sidebarContent,
    currentDirectory,
    viewedAgent,
    viewedSession,
    reading,
  };
}
export type WorkspaceChrome = ReturnType<typeof useWorkspaceChrome>;
