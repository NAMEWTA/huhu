import { Button } from "@huhu/ui";
import { createRequestId } from "@huhu/workbench";
import { sessionPlacement } from "../shared/workspace-layout.js";
import { rememberTargetWorkspace } from "./workspaceConfiguration.js";
import { HistoryPanel } from "./history/HistoryPanel.js";
import { WorkspaceFilesPanel } from "./WorkspaceFilesPanel.js";
import { WorkspaceWorktrees } from "./WorkspaceWorktrees.js";
import { WorkbenchChanges } from "./WorkbenchChanges.js";
import type { useWorkspaceGraphInspection } from "./WorkspaceGraphInspection.js";
import { TargetHistory } from "./TargetHistory.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";
import type { WorkspaceLaunch } from "./useWorkspaceLaunch.js";
import type { LiveSessionActions } from "./useLiveSessionActions.js";
import type { WorkspaceCommands } from "./workspaceCommands.js";
import type { WorkspaceChrome } from "./useWorkspaceChrome.js";

export function workspaceToolContent(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  graph: ReturnType<typeof useWorkspaceGraphInspection>,
  focus: WorkspaceFocus,
  launches: WorkspaceLaunch,
  agents: LiveSessionActions,
  commands: WorkspaceCommands,
  chrome: WorkspaceChrome,
) {
  const { worktreeSpace, aux, desktop } = home;
  const { remote, machine, remoteOnline, targetView, toolSpace } = catalog;
  const {
    view,
    observedDirectory,
    projectTrees,
    currentCheckout,
    checkoutRoot,
    checkoutPending,
    checkoutUnavailable,
    toolKey,
    directoryKey,
    historyMemory,
  } = panes;
  const { selectedLink } = focus;

  const { openHeadingLaunch } = commands;

  return aux && toolSpace ? (
    checkoutUnavailable && (aux !== "files" || worktreeSpace !== toolSpace.id) ? (
      <div className="homecli-tools-panel-section">
        <p role="status">{checkoutPending ? "正在核对原分栏的工作树…" : "原工作树目录不可用。请选择有效工作树。"}</p>
        <code title={observedDirectory ?? currentCheckout?.root ?? toolSpace.root}>
          {observedDirectory ?? currentCheckout?.root ?? toolSpace.root}
        </code>
        {!checkoutPending && desktop && (
          <Button
            onClick={() => {
              home.setAux("files");
              commands.showWorktrees(toolSpace.id);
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
              browsing={home.workspaceFileBrowsing.current}
              space={toolSpace}
              remote={!!remote}
              suspended={worktreeSpace === toolSpace.id}
              checkoutRoot={checkoutRoot}
              onEntryCount={focus.countFiles}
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
            writable={desktop && agents.localWritable && (!remote || remoteOnline)}
            checkout={currentCheckout}
            onOpen={commands.openCheckout}
            onBack={commands.returnToFiles}
            onRemoved={(root) => {
              if (currentCheckout?.root === root) home.setCheckoutSelection(undefined);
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
        browsing={home.workspaceChangeBrowsing[toolKey]}
        onChangeCount={focus.countChanges}
        onOpenGraph={(trigger) => graph.open(trigger, false)}
        remember={(patch) =>
          home.setWorkspaceChangeBrowsing((previous) => ({
            ...previous,
            [toolKey]: { ...previous[toolKey], ...patch },
          }))
        }
        writable={desktop && (remote ? remoteOnline && targetView.data?.writable === true : view?.writable === true)}
      />
    ) : chrome.historyUnavailable ? (
      <p role="alert">无法核对目录授权，暂不显示历史。</p>
    ) : chrome.historyPending ? (
      <p role="status">正在核对工作树…</p>
    ) : remote ? (
      <TargetHistory
        key={JSON.stringify([toolKey, directoryKey])}
        space={remote}
        spaces={catalog.remoteSpaces.data}
        checkoutRoot={checkoutRoot}
        worktrees={projectTrees}
        coreId={catalog.hosts.data?.core?.id}
        desktop={desktop}
        directoryKey={directoryKey}
        memory={historyMemory.current}
        paneKey={toolKey}
        onNew={openHeadingLaunch}
        machine={machine?.name ?? remote.machineId}
        connected={remoteOnline}
        view={home.targetReady === remote.id ? targetView.data : undefined}
        activeLeaf={panes.paneContext?.leaf}
        onTerminal={async (saved, id, owner) => {
          const current = await rememberTargetWorkspace(home.qc, home.engine.vaultId, saved, owner.revision);
          // 较新的布局可能已关闭此标签，不能用迟到的聚焦请求把它重新放回去。
          if (focus.currentToolKey.current !== toolKey || !sessionPlacement(current.layout, id)) return;
          if (owner.id !== remote.id) home.selectTarget(owner);
          home.setCheckoutSelection(undefined);
          home.setRemoteFocus({ id, request: createRequestId() });
          if (panes.overlay) home.setAux(null);
        }}
      />
    ) : (
      <HistoryPanel
        key={JSON.stringify([toolKey, directoryKey, view?.version])}
        space={toolSpace}
        spaces={catalog.availableSpaces}
        checkoutRoot={checkoutRoot}
        worktrees={projectTrees}
        desktop={desktop}
        memory={historyMemory.current}
        paneKey={toolKey}
        directoryKey={panes.localHistoryKey}
        onNew={openHeadingLaunch}
        writable={Boolean(view?.writable)}
        canLaunch={focus.editable}
        planLaunch={launches.planHistory}
        onLocate={launches.locateHistory}
      />
    )
  ) : null;
}
