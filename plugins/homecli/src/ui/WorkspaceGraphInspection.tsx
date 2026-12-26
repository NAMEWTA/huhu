import type { CommitGraphSelection } from "@huhu/ui/commit-graph-view";
import { Button } from "@huhu/ui";
import { useEngineEvents } from "@huhu/workbench";
import { Monitor, Server } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { MachineStatus } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { machineStateLabel } from "./machine-state-label.js";
import { WorkspaceChangeGraph } from "./WorkbenchChanges.js";

type InspectionScope = {
  vaultId: string;
  toolSpace: Space | null | undefined;
  directoryKey: string;
  localHistoryKey: string;
  toolKey: string;
  graphCoreId: string | undefined;
  repository: string | undefined;
  remote: boolean;
  hostsKnown: boolean;
  scopeError: boolean;
  sessionPageOpen: boolean;
  reviewOpen: boolean;
  changesOpen: boolean;
  checkoutUnavailable: boolean;
  workspaceActive: boolean;
};

/** Own the complete life of a read-only graph inspection. A matching current
 * source is a prerequisite for display, never authorization for an operation.
 * The actual graph continues to own its cancellable read and selection UI. */
export function useWorkspaceGraphInspection({
  vaultId,
  toolSpace,
  directoryKey,
  localHistoryKey,
  toolKey,
  graphCoreId,
  repository,
  remote,
  hostsKnown,
  scopeError,
  sessionPageOpen,
  reviewOpen,
  changesOpen,
  checkoutUnavailable,
  workspaceActive,
}: InspectionScope) {
  // Graph browsing is disposable read state, not a workspace change draft.
  const [graphBrowsing, setGraphBrowsing] = useState<{
    revision: number;
    selections: Record<string, CommitGraphSelection>;
  }>({ revision: 0, selections: {} });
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
    !remote && !!graphScope && graphScope.coreId === undefined && graphCoreId !== undefined && hostsKnown;
  const graphShown =
    !!graphScope &&
    graphScope.intentKey === graphIntentKey &&
    (graphScope.coreId === graphCoreId || adoptingLocalCore) &&
    !scopeError &&
    !sessionPageOpen &&
    (graphScope.review ? reviewOpen : changesOpen) &&
    !checkoutUnavailable &&
    spaceCanLaunch(toolSpace);
  // A newly known source gets its own graph and selection; no unknown-source
  // result is transferred. The keyed graph aborts its old reads on unmount.
  const graphMemoryKey = JSON.stringify([directoryKey, toolSpace?.root, repository, graphScope?.review]);
  const graphSelection = graphBrowsing.selections[graphMemoryKey];
  function openGraph(trigger: HTMLButtonElement, review: boolean) {
    setGraphScope({ intentKey: graphIntentKey, coreId: graphCoreId, review, trigger });
  }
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
    if (event.vaultId !== vaultId) return;
    // EngineProvider emits this same event for a real stream epoch change,
    // history gap or policy change. Ordinary reconnect alone emits none.
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    graphReturn.current = undefined;
    setGraphScope(undefined);
    setGraphBrowsing((previous) => ({ revision: previous.revision + 1, selections: {} }));
  });
  function rememberSelection(selection: CommitGraphSelection): void {
    setGraphBrowsing((previous) =>
      previous.revision === graphBrowsing.revision
        ? {
            revision: previous.revision,
            selections: { ...previous.selections, [graphMemoryKey]: selection },
          }
        : previous,
    );
  }
  return {
    shown: graphShown,
    key: graphKey,
    memoryKey: graphMemoryKey,
    review: graphScope?.review === true,
    selection: graphSelection,
    open: openGraph,
    close: closeGraph,
    rememberSelection,
  };
}

/** Present the owner's current read-only chart without retaining an
 * unrelated terminal, checkout or write-operation owner. */
export function WorkspaceGraphInspection({
  inspection,
  space,
  remote,
  remoteOnline,
  localConnected,
  machine,
  checkoutRoot,
}: {
  inspection: ReturnType<typeof useWorkspaceGraphInspection>;
  space: Space;
  remote: boolean;
  remoteOnline: boolean;
  localConnected: boolean;
  machine: MachineStatus | undefined;
  checkoutRoot: string | undefined;
}) {
  const graphConnected = remote ? remoteOnline : localConnected;
  const graphMachineState = graphConnected
    ? "connected"
    : machine && machine.state !== "connected"
      ? machine.state
      : "disconnected";
  return (
    <div className="homecli-graph-main homecli-machine-connection" data-state={graphMachineState}>
      {remote && !remoteOnline ? (
        <div role="status">
          目标机离线，无法读取提交图谱。<Button onClick={inspection.close}>返回工作区变更</Button>
        </div>
      ) : (
        <WorkspaceChangeGraph
          key={inspection.key}
          scopeKey={inspection.memoryKey}
          review={inspection.review}
          space={space}
          remote={remote}
          device={{
            name: machine?.name ?? (remote ? "机器待绑定" : "本机"),
            icon: remote ? Server : Monitor,
            connected: graphConnected,
            status: machineStateLabel[graphMachineState] ?? "需要更新",
          }}
          checkoutRoot={checkoutRoot}
          selection={inspection.selection}
          onSelectionChange={inspection.rememberSelection}
          onClose={inspection.close}
        />
      )}
    </div>
  );
}
