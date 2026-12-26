import { Button, EmptyState, ShortcutKbd, TabStrip, stripTabId } from "@huhu/ui";
import { FolderOpen, Plus } from "lucide-react";
import { createRequestId } from "@huhu/workbench";
import { HcRuntimeStatus } from "./HcRuntimeStatus.js";
import { SpaceDirectoryNotice } from "./SpaceDirectoryNotice.js";
import { CheckoutLaunch, worktreeForDirectory } from "./WorkspaceWorktrees.js";
import { detachPane, locatePane } from "./pane-tools.js";
import { WorkspaceSessionLinks } from "./WorkspaceChrome.js";
import { hasPane, WorkspaceCanvas } from "./WorkspaceCanvas.js";
import { leaves, movePane, replacePane } from "../shared/workspace-layout.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";
import type { WorkspaceLaunch } from "./useWorkspaceLaunch.js";
import type { PaneChanges } from "./usePaneChanges.js";
import type { LiveSessionActions } from "./useLiveSessionActions.js";
import type { WorkspaceCommands } from "./workspaceCommands.js";
import type { WorkspaceChrome } from "./useWorkspaceChrome.js";

export function renderLocalWorkspace(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  focus: WorkspaceFocus,
  launches: WorkspaceLaunch,
  changes: PaneChanges,
  agents: LiveSessionActions,
  commands: WorkspaceCommands,
  chrome: WorkspaceChrome,
) {
  const {
    modules,
    active,
    tabsId,
    busy,
    navigation,
    presetStatus,
    showReview,
    terminalControls,
    error,
    sessions,
    dismissMenu,
    onNavigate,
    workspaceActive,
  } = home;
  const { space, workspace, list } = catalog;
  const { view, recovery, tab, currentLeaf, openLeaves, visibleTabs, projectTrees, checkoutLanding, tabFocus } = panes;
  const { moving, zoom, editable, canOpenLocalLaunch, cancelMove } = focus;
  const { startTarget, act } = launches;
  const { cur, edit, pending, requestClose, moveTo, selectTab, tabTools } = changes;

  return (
    <div
      className="homecli-space-content"
      inert={panes.overlay && chrome.toolsOpen && !!catalog.toolSpace}
      {...chrome.terminalPanel}
    >
      <HcRuntimeStatus
        desktop={home.desktop && workspaceActive}
        compact
        autoPrepare={catalog.autoPrepareCore}
        onReady={catalog.onCoreReady}
      />
      {presetStatus ? <p role="status">{presetStatus}</p> : null}
      {space ? (
        <SpaceDirectoryNotice
          space={space}
          onBind={
            view?.writable
              ? () => home.setSpaceForm({ id: space.id, revision: space.revision, name: space.name, folder: "" })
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
              void launches.launch(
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
              <div key={session.id} className="hu-callout" data-testid="workspace-persisted-launch-recovery">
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
      <WorkspaceSessionLinks
        sessionId={changes.currentSession}
        sessions={catalog.allSessions}
        taskAvailable={!!modules.tasks}
        automationAvailable={!!modules.automations}
        onNavigate={onNavigate}
      />
      {moving ? (
        <div className="homecli-workspace-move" role="status">
          <span>拖到目标分栏的边缘或中心，也可以选择移动方向。</span>
          <Button
            disabled={busy}
            onClick={() => {
              home.setMoveSource(null);
              tabFocus(moving.tab, moving.leaf.id, moving.leaf.sessionId);
              home.setFocusTarget(moving.leaf.id);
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
      {home.requestedSession && sessions.isError && !workspace.isError ? (
        <div role="alert" className="hu-callout danger">
          <p>暂时无法核对原会话。</p>
          <Button onClick={() => void Promise.all([workspace.refetch(), sessions.refetch()])}>重试定位</Button>
        </div>
      ) : null}
      {checkoutLanding && (
        <CheckoutLaunch
          worktree={checkoutLanding}
          compact={Boolean(tab && hasPane(tab.pane))}
          disabled={!canOpenLocalLaunch}
          unavailable={panes.checkoutUnavailable}
          onLaunch={(trigger) => home.setMenu(startTarget({ kind: "tab" }, trigger))}
        />
      )}
      {panes.detached && cur ? (
        <div role="status">
          {cur.state === "running" ? "正在核对会话与控制权" : (cur.error ?? "会话已结束")}
          <Button onClick={() => home.setActive(null)}>返回</Button>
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
                  tabs={visibleTabs.filter(({ pane }) => hasPane(pane)).map(changes.tabDisplay)}
                  activeId={!tab || !hasPane(tab.pane) ? null : tab.id}
                  tabTestId="workspace-tab"
                  onActivate={selectTab}
                  {...(editable &&
                    !moving && {
                      onClose: (ids: readonly string[]) => requestClose({ kind: "tabs", ids: [...ids] }),
                    })}
                  closeLabel={(entry) => {
                    const row = panes.tabOrder.find((item) => item.id === entry.id);
                    const task =
                      row &&
                      leaves(row.pane).some(
                        ({ sessionId }) =>
                          sessionId &&
                          (list.find((s) => s.id === sessionId)?.controlled ||
                            list.find((s) => s.id === sessionId)?.waiting?.taskRun ||
                            catalog.agentRows.some((a) => a.sessionId === sessionId && a.controlled)),
                      );
                    return (task ? "停止任务运行并关闭" : "终止并关闭") + entry.label;
                  }}
                  extraActions={(entry) => tabTools.actions(entry.id)}
                  testId="homecli-workspace-tabstrip"
                  actions={
                    <>
                      {actions}
                      {chrome.shortcuts}
                    </>
                  }
                />
              </div>
              <div className="homecli-workspace-panel" role="tabpanel" aria-labelledby={stripTabId(tabsId, tab.id)}>
                {canvas}
              </div>
            </>
          )}
          pane={tab.pane}
          shellDisplay={catalog.shellDisplay}
          visible={workspaceActive}
          active={currentLeaf?.id ?? null}
          terminalFocus={home.livePaneFocus}
          zoom={zoom}
          retained={moving?.leaf ?? null}
          cached={panes.cached}
          sessions={list}
          worktrees={projectTrees}
          endpoint={home.engine.endpoint}
          workspace={space ?? undefined}
          editable={editable}
          launchable={catalog.boundSpace}
          showReview={showReview && active === currentLeaf?.sessionId}
          status={changes.stateBadge}
          onFocus={(leafId, sessionId) => {
            if (home.writeReceipt.current) ++navigation.current;
            tabFocus(tab.id, leafId, sessionId, zoom);
            const cwd = list.find(({ id }) => id === sessionId)?.cwd;
            if (leafId !== currentLeaf?.id && sessionId)
              home.setCheckoutSelection((current) =>
                cwd && current?.worktree.root === worktreeForDirectory(projectTrees ?? [], cwd)?.root
                  ? current
                  : undefined,
              );
          }}
          onRequest={(trigger, leaf, direction) => {
            if (moving && direction) moveTo(leaf, direction);
            else if (home.menu?.trigger === trigger) dismissMenu();
            else
              home.setMenu(
                startTarget({ kind: "leaf", tab: tab.id, leaf, ...(direction ? { direction } : {}) }, trigger),
              );
          }}
          onMoveStart={(leaf) => {
            if (!view) return;
            dismissMenu(false);
            home.setMoveSource({ spaceId: view.spaceId, tab: tab.id, leaf, version: view.version });
          }}
          onDetach={(leaf) => {
            if (!view) return;
            const id = createRequestId();
            const layout = detachPane(view.layout, moving?.tab ?? tab.id, leaf, id);
            if (!layout || !editable || (moving && moving.version !== view.version)) return cancelMove();
            home.setMoveSource(null);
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
          onOpenLink={agents.terminalLink}
          onZoom={(leaf) => {
            const current = openLeaves.find(({ id }) => id === leaf);
            if (!current) return;
            ++navigation.current;
            tabFocus(tab.id, leaf, current.sessionId, zoom ? null : leaf);
            home.setFocusTarget(leaf);
          }}
          onResize={(id, ratio) => {
            if (!view) return;
            const tabs = view.layout.tabs.map((entry) => {
              if (entry.id !== tab.id) return entry;
              return {
                ...entry,
                pane: replacePane(entry.pane, id, (node) => (node.kind === "split" ? { ...node, ratio } : node)),
              };
            });
            void edit(view, { tabs });
          }}
          onReview={(sessionId) => {
            const location = view && locatePane(view.layout, sessionId);
            if (!location) return;
            home.setShowReview(active !== sessionId || !showReview);
            tabFocus(location.tab, location.leaf, sessionId, zoom);
          }}
          onTerminalControl={changes.updateTerminalControl}
          onInterrupt={(id, leaf) => {
            const control = terminalControls.get(leaf);
            if (control?.canInput) void act("homecli.sessions.interrupt", id, control.id);
          }}
          onRename={(id) => {
            const session = list.find((item) => item.id === id);
            if (session) home.setRenamingPane({ id, name: session.name });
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
                  onClick={(event) => commands.openLocalLaunch(event.currentTarget)}
                >
                  启动会话
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={FolderOpen}
              title="没有打开的 Space"
              action={
                <>
                  <Button
                    icon={Plus}
                    variant="primary"
                    disabled={!agents.localWritable}
                    onClick={() => home.openNewSpace()}
                  >
                    新建 Space
                  </Button>
                  {agents.localWritable && <ShortcutKbd keys="Mod+Shift+N" />}
                </>
              }
            />
          )}
        </div>
      ) : !workspace.isError ? (
        <p role="status" className="hu-hint-text">
          正在读取工作区…
        </p>
      ) : null}
      {chrome.footer}
    </div>
  );
}
