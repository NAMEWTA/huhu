import type { Detected } from "./LaunchMenu.js";
import { useCapability } from "@huhu/workbench";
import type { AgentSettingsFile } from "../shared/index.js";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useAgentTree, useLiveAgents, usePolling } from "./WorkbenchAgentTree.js";
import { useAgentResults } from "./AgentResults.js";
import type { MachineStatus } from "../shared/machines.js";
import type { WorkbenchAgent } from "../shared/workbench-agents.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import {
  parseWorkspaceLocation,
  readSpaceSelection,
  rememberSpaceSelection,
  restoreSpaceSelection,
} from "./space-navigation.js";
import { temporaryTaskSpaces, sessionsInSpace } from "./workspace-session-presentation.js";
import type { HomecliState } from "./useHomecliState.js";

// ConPTY can leave the current prompt untouched after a resize. Let xterm wrap it before trimming cells.
const windowsShellDisplay = { reflowCursorLine: true };
export function useWorkspaceCatalog(home: HomecliState) {
  const {
    engine,
    qc,
    spaces,
    restoring,
    spaceId,
    browserTarget,
    browserNavigation,
    requestedSession,
    openNewSpace,
    remoteId,
    liveTerminal,
    peek,
    palette,
    desktop,
    sessions,
    selectSpace,
    workspaceActive,
  } = home;

  // Task directories are session locations, not registered launch targets.
  const temporary = useMemo(
    () => temporaryTaskSpaces(desktop, sessions.data, spaces.data),
    [desktop, sessions.data, spaces.data],
  );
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
  const autoPrepareCore =
    !restoring &&
    !taskSpace &&
    !spaceId?.startsWith("space-task") &&
    core.isSuccess &&
    !core.isFetching &&
    !core.isError &&
    (core.data?.state === "idle" || core.data?.state === "unavailable");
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
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  useEffect(() => {
    if (requestedSession) {
      home.setRestoring(false);
      return;
    }
    if (
      !restoring ||
      home.browserLocationRestored.current ||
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
    if (target) home.setRemoteId(target);
    else home.setSpaceId(local ?? "");
    home.setRestoring(false);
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
    { enabled: !!toolSpace && desktop && (palette === "commands" || !!home.menu) },
  );
  useEffect(() => {
    if (palette !== "search" || desktop) return;
    const controller = new AbortController();
    home.setSearchAgents([]);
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
      if (!controller.signal.aborted) home.setSearchAgents(results.flat());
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
      if (key === "k") home.setPalette("search");
      else if (key === "p") home.setPalette("commands");
      else openNewSpace(remote ? machine : undefined);
    };
    window.addEventListener("keydown", key, { capture: true });
    return () => window.removeEventListener("keydown", key, { capture: true });
  }, [workspaceActive, remote, machine, openNewSpace]);

  const allSessions = sessions.data ?? [];
  const list = sessionsInSpace(allSessions, space);

  function selectWorkbenchSpace(item: Space) {
    if (availableSpaces.some(({ id }) => id === item.id)) selectSpace(item.id);
    else home.selectTarget(item);
  }
  return {
    temporary,
    availableSpaces,
    visibleSpaces,
    space,
    boundSpace,
    workspace,
    detected,
    agentSettings,
    core,
    autoPrepareCore,
    refresh,
    hosts,
    shellDisplay,
    remoteSpaces,
    remote,
    machine,
    remoteOnline,
    scope,
    targetView,
    toolSpace,
    vault,
    scopedSpace,
    scopedAgents,
    liveAgents,
    derivedSpaces,
    scopedSpaceId,
    agentRows,
    acknowledge,
    allSpaces,
    visibleAgents,
    peekAgent,
    looseCounts,
    sessionMachines,
    branches,
    onCoreReady,
    templates,
    allSessions,
    list,
    selectWorkbenchSpace,
  };
}
export type WorkspaceCatalog = ReturnType<typeof useWorkspaceCatalog>;
