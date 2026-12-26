import { Button } from "@huhu/ui";
import { createRequestId, queryKey } from "@huhu/workbench";
import { SpaceDirectoryNotice } from "./SpaceDirectoryNotice.js";
import { worktreeForDirectory } from "./WorkspaceWorktrees.js";
import { TargetWorkspaceCanvas } from "./TargetWorkspaceCanvas.js";
import { agentActivity } from "../shared/workbench-agents.js";
import { WorkspaceSessionLinks } from "./WorkspaceChrome.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import { LiveWorkspaceTerminal } from "./LiveWorkspaceTerminal.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceLaunch } from "./useWorkspaceLaunch.js";
import type { PaneChanges } from "./usePaneChanges.js";
import type { LiveSessionActions } from "./useLiveSessionActions.js";
import type { WorkspaceCommands } from "./workspaceCommands.js";
import type { WorkspaceChrome } from "./useWorkspaceChrome.js";

export function renderConnectedWorkspace(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  launches: WorkspaceLaunch,
  changes: PaneChanges,
  agents: LiveSessionActions,
  commands: WorkspaceCommands,
  chrome: WorkspaceChrome,
) {
  const {
    engine,
    modules,
    targetLaunch,
    busy,
    navigation,
    liveTerminal,
    presetStatus,
    error,
    desktop,
    clearLiveTerminal,
    onNavigate,
  } = home;
  const { hosts, remote, machine, targetView, toolSpace } = catalog;
  const { projectTrees, overlay } = panes;
  const { beginWrite } = launches;

  const { attachedAgent, liveInvalid, liveEnded, liveOffline, localWritable } = agents;
  const { currentSavedSpace } = commands;
  const { toolsOpen, terminalPanel, footer } = chrome;
  return liveTerminal ? (
    <div className="homecli-space-content" inert={overlay && toolsOpen && !!toolSpace} {...terminalPanel}>
      {error && <p role="status">{error}</p>}
      <WorkspaceSessionLinks
        sessionId={liveTerminal.agent.sessionId}
        sessions={catalog.allSessions}
        taskAvailable={!!modules.tasks}
        automationAvailable={!!modules.automations}
        onNavigate={onNavigate}
      />
      {!currentSavedSpace && chrome.offlineNotice}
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
                await catalog.refresh();
                if (navigation.current !== begun) return;
                clearLiveTerminal();
                if (remote) home.setRemoteFocus({ id: sessionId, request: createRequestId() });
                else home.setRequestedSession({ spaceId: currentSavedSpace.id, sessionId });
              } catch (e) {
                if (navigation.current === begun) home.setError(e instanceof Error ? e.message : String(e));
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
        visible={home.workspaceActive}
        showSpaceHeading={!currentSavedSpace}
        ended={liveEnded}
        invalid={liveInvalid}
        offline={liveOffline}
        currentAddress={attachedAgent?.address}
        activity={attachedAgent ? agentActivity(attachedAgent) : undefined}
        onAssign={
          desktop && localWritable && attachedAgent?.external && !attachedAgent.offline
            ? (element) => {
                home.assignTrigger.current = element;
                home.setAssigning(liveTerminal);
              }
            : undefined
        }
        onBack={
          liveTerminal.derivedId
            ? () => {
                const id = liveTerminal.agent.machineId ?? "local";
                home.setSessionPage({
                  kind: "inbox",
                  machine: { id, name: liveTerminal.agent.machine ?? "本机" },
                });
              }
            : undefined
        }
        onClose={() => {
          clearLiveTerminal();
          if (!desktop) home.setBrowserTarget(catalog.space?.id ?? null);
          home.liveCloseFocus.current?.focus();
        }}
        onReconnect={() => agents.reconnectLiveTerminal(liveTerminal)}
        onSave={
          liveTerminal.derivedId && localWritable
            ? () => {
                const machine = hosts.data?.machines.find(({ id }) => id === liveTerminal.agent.machineId);
                home.setSpaceForm({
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
          clearRequestedLaunch={() => home.setTargetLaunch(undefined)}
          launchButton={home.headingLaunch}
          recoveries={home.targetRecoveries.filter(({ spaceId }) => spaceId === remote.id)}
          onRecovery={(request, keep) =>
            home.setTargetRecoveries((items) =>
              keep
                ? [...items.filter(({ id }) => id !== request.id), request]
                : items.filter(({ id }) => id !== request.id),
            )
          }
          connected={catalog.remoteOnline}
          connectionName={`${hosts.data?.core?.id ?? ""}:${machine?.id ?? ""}:${machine?.name ?? ""}`}
          activities={
            new Map(
              catalog.agentRows.flatMap((agent) =>
                agent.sessionId ? [[agent.sessionId, agentActivity(agent)] as const] : [],
              ),
            )
          }
          onView={(next) =>
            home.qc.setQueryData<WorkspaceView>(
              queryKey(engine.vaultId, "homecli.layout.get", catalog.scope),
              (current) => (current && current.version > next.version ? current : next),
            )
          }
          busy={busy}
          beginWrite={() => (home.writeReceipt.current ? undefined : beginWrite())}
          onNotice={home.setNotice}
          onOpenSettings={() => onNavigate?.("settings", "homecli")}
          onReview={() => home.setAux("changes")}
          requestedSession={home.remoteFocus}
          onPaneFocus={(id) => home.focusedSessionBySpace.current.set(remote.id, id)}
          onPaneContext={(pane) => {
            home.setFocusedTargetPane(pane ? { spaceId: remote.id, pane } : undefined);
            if (pane?.cwd)
              home.setCheckoutSelection((current) =>
                current?.worktree.root === worktreeForDirectory(projectTrees ?? [], pane.cwd)?.root
                  ? current
                  : undefined,
              );
          }}
          checkoutRoot={panes.checkoutRoot}
          checkoutUnavailable={panes.checkoutUnavailable}
          checkoutLanding={panes.checkoutLanding}
          shortcuts={chrome.shortcuts}
          onClosing={() => changes.invalidateSelection(remote.id)}
          onOpenLink={agents.terminalLink}
          onLaunchReadiness={home.setTargetReady}
        />
      ) : (
        <SpaceDirectoryNotice
          space={remote}
          onBind={machine ? () => home.setMachinePicker({ id: machine.id, request: createRequestId() }) : undefined}
        />
      )}
      {footer}
    </div>
  ) : null;
}
