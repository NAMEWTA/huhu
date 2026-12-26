import { AdjustableSeparator, Button, Hint, IconButton, SlideDrawer } from "@huhu/ui";
import { ArrowLeft, FolderTree, GitBranch, PanelLeft, Search, SquareTerminal } from "lucide-react";
import { createRequestId, host, type ModuleProps } from "@huhu/workbench";
import { emptyAgentSettings } from "../shared/index.js";
import type { CSSProperties } from "react";
import { ReviewPanel } from "./ReviewPanel.js";
import { HcMachinesDialog } from "./HcMachinesDialog.js";
import { worktreeLabel } from "./WorkspaceWorktrees.js";
import { ActiveResult } from "./AgentResults.js";
import { useWorkspaceGraphInspection, WorkspaceGraphInspection } from "./WorkspaceGraphInspection.js";
import { spaceCanLaunch } from "../shared/space.js";
import { WorkspaceHeader, AgentPreviewDialog } from "./WorkspaceChrome.js";
import { WorkspaceInspectorFrame } from "./WorkspaceInspectorFrame.js";
import { SessionBrowser } from "./SessionBrowser.js";
import { WorkspaceOverlayDialogs } from "./WorkspaceOverlayDialogs.js";
import { useHomecliState } from "./useHomecliState.js";
import { useWorkspaceCatalog } from "./useWorkspaceCatalog.js";
import { usePaneSelection } from "./usePaneSelection.js";
import { useWorkspaceFocus } from "./useWorkspaceFocus.js";
import { useWorkspaceLaunch } from "./useWorkspaceLaunch.js";
import { usePaneChanges } from "./usePaneChanges.js";
import { useLiveSessionActions } from "./useLiveSessionActions.js";
import { workspaceConfiguration } from "./workspaceConfiguration.js";
import { workspaceCommands } from "./workspaceCommands.js";
import { useWorkspaceChrome } from "./useWorkspaceChrome.js";
import { workspaceToolContent } from "./workspaceToolContent.js";
import { renderConnectedWorkspace } from "./renderConnectedWorkspace.js";
import { renderLocalWorkspace } from "./renderLocalWorkspace.js";

export function HomecliModule(props: ModuleProps) {
  const home = useHomecliState(props);
  const catalog = useWorkspaceCatalog(home);
  const panes = usePaneSelection(home, catalog);
  const { engine, aux, sessionPage, showReview, workspaceActive } = home;
  const { hosts, remoteSpaces, remote, toolSpace } = catalog;
  const { checkoutUnavailable, toolKey } = panes;
  const graph = useWorkspaceGraphInspection({
    vaultId: engine.vaultId,
    toolSpace,
    directoryKey: panes.directoryKey,
    localHistoryKey: panes.localHistoryKey,
    toolKey,
    graphCoreId: panes.graphCoreId,
    repository: panes.checkoutListing.data?.repository,
    remote: !!remote,
    hostsKnown: hosts.isSuccess,
    scopeError: remote ? remoteSpaces.isError : home.spaces.isError,
    sessionPageOpen: !!sessionPage,
    reviewOpen: showReview,
    changesOpen: aux === "changes",
    checkoutUnavailable,
    workspaceActive,
  });
  const graphShown = graph.shown;
  const focus = useWorkspaceFocus(home, catalog, panes);
  const launches = useWorkspaceLaunch(home, catalog, panes, focus);
  const changes = usePaneChanges(home, catalog, panes, focus, launches);
  const agents = useLiveSessionActions(home, catalog, panes, focus);
  const configuration = workspaceConfiguration(home, catalog);
  const commands = workspaceCommands(home, catalog, panes, focus, launches, changes, agents, configuration);
  const chrome = useWorkspaceChrome(home, catalog, panes, graphShown, changes, agents, commands);
  const toolContent = workspaceToolContent(home, catalog, panes, graph, focus, launches, agents, commands, chrome);
  const {
    browserReturnSpace,
    toolsTrigger,
    menu,
    spaceActionInvoker,
    updateSpaceFolder,
    worktreeSpace,
    renamingPane,
    sidebarHidden,
    narrow,
    navigationDrawer,
    navigationButton,
    desktopNavigation,
    mobileNavigation,
    afterNavigationClose,
    assigning,
    liveTerminal,
    palette,
    desktop,
    dismissMenu,
    onNavigate,
  } = home;
  const { space, core, refresh, remoteOnline, derivedSpaces, acknowledge, allSpaces, peekAgent, branches, templates } =
    catalog;
  const { currentCheckout, checkoutRoot, sidebarId, inspectorId, sidebarWidth, inspector, overlay } = panes;

  const { cur } = changes;
  const { localWritable } = agents;

  const { returnToFiles, currentSavedSpace, headingMachine, headingRemote } = commands;
  const { toolsDisabled, reviewOpen, toolsOpen, selectTool, sidebarContent, viewedAgent, viewedSession } = chrome;
  return (
    <div className="homecli-workbench-root">
      <AgentPreviewDialog
        peek={home.peek}
        active={workspaceActive}
        agent={peekAgent}
        spaceName={
          peekAgent ? [...allSpaces, ...derivedSpaces].find(({ id }) => id === peekAgent.spaceId)?.name : undefined
        }
        returnFocusRef={home.peekTrigger}
        resolveReturnFocus={() =>
          home.sessionFilter.current ??
          navigationButton.current ??
          desktopNavigation.current?.querySelector<HTMLElement>('button[aria-label="Agents"]') ??
          null
        }
        acknowledge={acknowledge}
        onClose={() => home.setPeek(undefined)}
      />
      <HcMachinesDialog
        desktop={desktop}
        showTrigger={false}
        requestedMachine={home.machinePicker}
        returnFocusRef={spaceActionInvoker}
        onSpace={home.selectTarget}
        onChanged={(removedMachineId) => {
          if (
            removedMachineId &&
            (remote?.machineId === removedMachineId || liveTerminal?.agent.machineId === removedMachineId)
          )
            home.selectSpace(catalog.visibleSpaces.find((item) => spaceCanLaunch(item))?.id ?? "");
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
          onClose={home.closeNavigation}
          onClosed={() => {
            browserReturnSpace.current = undefined;
            home.setNavigationDrawer(null);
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
                onClick={() => home.setPalette("search")}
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
            onChange={panes.setSidebarWidth}
            onReset={() => panes.setSidebarWidth(232)}
          />
        )}
        {narrow && (
          <div className="homecli-mobile-navigation" data-control-toolbar>
            {!desktop && home.browserTarget && (
              <Button icon={ArrowLeft} onClick={() => panes.restoreBrowserTarget(null)}>
                返回会话列表
              </Button>
            )}
            <Button
              ref={navigationButton}
              icon={PanelLeft}
              aria-haspopup="dialog"
              aria-expanded={navigationDrawer === "open"}
              onClick={() => home.setNavigationDrawer("open")}
            >
              会话导航
            </Button>
            <IconButton icon={Search} label="转到工作区或 Agent（Ctrl+K）" onClick={() => home.setPalette("search")} />
          </div>
        )}
        {changes.tabTools.dialog}
        <SessionBrowser
          key={sessionPage?.kind === "pending" ? "pending" : "browse"}
          page={sessionPage}
          focusHeading={!narrow}
          machines={catalog.sessionMachines}
          spaces={allSpaces}
          directories={derivedSpaces}
          agents={catalog.visibleAgents}
          onOpen={agents.visitAgent}
          footer={chrome.footer}
        />
        <ActiveResult.Provider
          value={
            chrome.reading && viewedAgent && viewedSession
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
                <WorkspaceHeader
                  space={currentSavedSpace}
                  machineName={headingMachine?.name ?? (headingRemote ? "机器待绑定" : "本机")}
                  branch={currentCheckout ? worktreeLabel(currentCheckout) : branches.data?.branch}
                  directory={
                    panes.explicitCheckout?.root ||
                    chrome.currentDirectory ||
                    checkoutRoot ||
                    currentSavedSpace.root ||
                    "目录待绑定"
                  }
                  scope={toolKey}
                  checkoutUnavailable={checkoutUnavailable}
                  narrow={narrow}
                  sidebarHidden={sidebarHidden}
                  onToggleSidebar={() => home.setSidebarHidden(!sidebarHidden)}
                  launchRef={home.headingLaunch}
                  launchDisabled={commands.launchDisabled}
                  onLaunch={commands.openHeadingLaunch}
                  toolsRef={toolsTrigger}
                  toolsOpen={toolsOpen}
                  inspectorId={inspectorId}
                  toolsDisabled={toolsDisabled}
                  onTools={() => {
                    home.setShowReview(false);
                    selectTool(toolsOpen ? null : "files");
                  }}
                  menu={
                    !headingRemote || headingMachine
                      ? {
                          space: currentSavedSpace,
                          remote: headingRemote,
                          machine: headingMachine,
                          localHcVersion: hosts.data?.core?.version ?? core.data?.version,
                          writable: localWritable,
                          canMaintain: desktop && catalog.vault.data?.readOnly !== true,
                          branch: desktop ? branches.data?.branch : undefined,
                          actions: commands.spaceActions,
                        }
                      : undefined
                  }
                />
                {chrome.offlineNotice}
              </div>
            )}
            <div
              ref={panes.body}
              className="homecli-space-body"
              data-overlay={overlay || undefined}
              style={{ "--inspector-width": `${inspector}px` } as CSSProperties}
            >
              {liveTerminal || remote
                ? renderConnectedWorkspace(home, catalog, panes, launches, changes, agents, commands, chrome)
                : renderLocalWorkspace(home, catalog, panes, focus, launches, changes, agents, commands, chrome)}
              {toolsOpen && toolSpace ? (
                <WorkspaceInspectorFrame
                  id={inspectorId}
                  overlay={overlay}
                  inspector={inspector}
                  maxInspector={panes.maxInspector}
                  onResize={panes.setInspectorWidth}
                  graphShown={graphShown}
                  aux={aux}
                  reviewOpen={reviewOpen}
                  showReview={showReview}
                  bodyRef={home.auxiliaryBody}
                  scrollMemory={{
                    key: JSON.stringify([toolKey, aux, worktreeSpace === toolSpace.id]),
                    positions: home.auxiliaryScroll.current,
                  }}
                  onClose={() => {
                    if (aux === "files" && worktreeSpace === toolSpace.id) returnToFiles();
                    else {
                      home.setAux(null);
                      home.setShowReview(false);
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
                          ref={home.fileWorktreeTrigger}
                          type="button"
                          icon={FolderTree}
                          label="新建 Git 工作树"
                          onClick={() => commands.showWorktrees(toolSpace.id)}
                        />
                      </Hint>
                    ) : undefined
                  }
                  toolsDisabled={toolsDisabled}
                  canReviewPane={chrome.canReviewPane}
                  selectTool={selectTool}
                  setShowReview={home.setShowReview}
                  countFor={focus.countFor}
                  toolContent={toolContent}
                  reviewContent={
                    <>
                      {reviewOpen && !checkoutUnavailable && (
                        <Button icon={GitBranch} onClick={(event) => graph.open(event.currentTarget, true)}>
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
                            control={changes.reviewControl}
                            onCommentCount={focus.countReviewComments}
                          />
                        ))}
                    </>
                  }
                  graphContent={
                    graphShown && (
                      <WorkspaceGraphInspection
                        inspection={graph}
                        space={toolSpace}
                        remote={!!remote}
                        remoteOnline={remoteOnline}
                        localConnected={!core.isError && core.data?.state === "connected"}
                        machine={catalog.machine}
                        checkoutRoot={checkoutRoot}
                      />
                    )
                  }
                />
              ) : null}
            </div>
          </section>
        </ActiveResult.Provider>
        <WorkspaceOverlayDialogs
          assignment={
            assigning
              ? {
                  agent: assigning.agent,
                  spaces: agents.assignableSpaces,
                  trigger: home.assignTrigger,
                  onClose: () => home.setAssigning(undefined),
                  onAssigned: (owner) => {
                    home.lastLiveBySpace.current.set(owner.id, assigning.agent.id);
                    if (assigning.agent.machineId) home.setRemoteId(owner.id);
                    else {
                      home.setRemoteId(null);
                      home.setSpaceId(owner.id);
                    }
                    home.setLiveTerminal((current) =>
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
                    home.setAssigning(undefined);
                    void refresh();
                  },
                }
              : undefined
          }
          deletion={{
            spaceDelete: home.spaceDelete,
            cancelDeleteSpace: home.cancelDeleteSpace,
            deletePreview: home.deletePreview,
            knownActive: configuration.knownActive,
            canStopSpace: configuration.canStopSpace,
            activeSpaceAgents: configuration.activeSpaceAgents,
            activeWithoutAgent: configuration.activeWithoutAgent,
            hostMachines: hosts.data?.machines ?? [],
            resolveDeleteReturnFocus: () =>
              narrow
                ? navigationButton.current
                : (desktopNavigation.current?.querySelector<HTMLElement>("button:not([disabled])") ?? null),
            closeSpaceDelete: configuration.closeSpaceDelete,
            previewSpaceStop: configuration.previewSpaceStop,
            confirmSpaceDelete: configuration.confirmSpaceDelete,
            chooseAgent: agents.chooseAgent,
          }}
          configuration={{
            spaceForm: home.spaceForm,
            formMachine: configuration.formMachine,
            engineHost: hosts.data?.engineHost ?? "",
            liveOwnerRoot: liveTerminal?.owner.root,
            canPickDirectory: () => !!host()?.pickOpenPath,
            pickDirectory: () =>
              void host()
                ?.pickOpenPath("directory")
                .then((p) => {
                  if (p) updateSpaceFolder(p);
                }),
            updateSpaceFolder,
            setSpaceName: (draft, name) => home.setSpaceForm({ ...draft, name }),
            closeSpaceForm: home.closeSpaceForm,
            saveSpaceConfiguration: configuration.saveSpaceConfiguration,
          }}
          renaming={
            renamingPane
              ? {
                  name: renamingPane.name,
                  onClose: () => home.setRenamingPane(undefined),
                  onName: (name) => home.setRenamingPane({ ...renamingPane, name }),
                  allowed:
                    localWritable &&
                    focus.editable &&
                    catalog.list.some((item) => item.id === renamingPane.id && item.state === "running"),
                  onSave: async (name) => {
                    await engine.call("homecli.sessions.rename", { id: renamingPane.id, name }, { write: true });
                    void refresh();
                    return true;
                  },
                }
              : undefined
          }
          launch={
            menu
              ? {
                  instanceKey: menu.id,
                  props: {
                    trigger: menu.trigger ?? null,
                    machine: "本机",
                    space: menu.space.name,
                    root: menu.space.root,
                    destination: menu,
                    split: menu.split,
                    worktrees: desktop ? panes.projectTrees : undefined,
                    detected: catalog.detected.data ?? [],
                    templates: templates.data,
                    templateError: templates.error?.message,
                    preferredTemplate: menu.preferredTemplate,
                    settings: catalog.agentSettings.data?.settings ?? emptyAgentSettings(),
                    onLaunch: ({ provider, options, target, checkoutRoot, cwd }) =>
                      void launches.launch({ ...menu, target, checkoutRoot, cwd }, provider, options),
                    onOpenSettings: () => (dismissMenu(false), onNavigate?.("settings", "homecli")),
                    onClose: () => dismissMenu(),
                  },
                }
              : null
          }
          palette={
            palette
              ? {
                  mode: palette,
                  actions: palette === "commands" ? commands.quickActions : commands.searchActions,
                  onClose: () => home.setPalette(null),
                }
              : null
          }
          spaceActionInvoker={spaceActionInvoker}
          spaceError={home.spaceError}
          isSavingSpace={home.isSavingSpace}
          focusPlacedPane={focus.focusPlacedPane}
        />
      </div>
    </div>
  );
}
