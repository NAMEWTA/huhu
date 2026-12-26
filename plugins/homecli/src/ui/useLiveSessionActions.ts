import { createRequestId, host } from "@huhu/workbench";
import { useEffect } from "react";
import { locatePane } from "./pane-tools.js";
import type { MachineStatus } from "../shared/machines.js";
import { needsAction, type DerivedSpace, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import type { LiveTerminalSelection } from "./LiveWorkspaceTerminal.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";
import type { PaneSelection } from "./usePaneSelection.js";
import type { WorkspaceFocus } from "./useWorkspaceFocus.js";

function openTerminalLink(url: string) {
  const external = host()?.openExternal;
  if (external) void external(url).catch(() => undefined);
  else window.open(url, "_blank", "noopener,noreferrer");
}
export function useLiveSessionActions(
  home: HomecliState,
  catalog: WorkspaceCatalog,
  panes: PaneSelection,
  focus: WorkspaceFocus,
) {
  const { engine, assigning, liveTerminal, lastLiveBySpace, attachRequest, desktop, sessions, clearLiveTerminal } =
    home;
  const { workspace, hosts, remote, machine, targetView, toolSpace, liveAgents, agentRows, selectWorkbenchSpace } =
    catalog;
  const { view, tabFocus } = panes;

  useEffect(() => () => attachRequest.current?.abort(), []);

  function lastLive(item: Space | DerivedSpace) {
    const matching = agentRows.filter(
      ({ spaceId, sessionId, activity }) => activity !== "ended" && spaceId === item.id && (desktop || sessionId),
    );
    const reachable = matching.filter(({ offline }) => !offline);
    const candidates = reachable.length ? reachable : matching;
    const activeId = home.focusedSessionBySpace.current.get(item.id);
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
          home.setLiveTerminal((current) =>
            current?.connection === selection.connection ? { ...current, sessionId } : current,
          );
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          home.setLiveTerminal((current) =>
            current?.connection === selection.connection
              ? { ...current, error: error instanceof Error ? error.message : String(error) }
              : current,
          );
      });
  }

  function visitAgent(agent: WorkbenchAgent, trigger: HTMLElement | null, fromTree = false, owner?: Space) {
    const origin = home.spaceActionReturnTarget(trigger);
    home.fromNavigation(() => {
      const coreId = liveAgents.data?.coreId;
      const detached = !agent.sessionId && liveTerminal?.agent.id !== agent.id;
      if (
        desktop &&
        coreId &&
        !agent.offline &&
        detached &&
        (fromTree || agent.parentId || (agent.activity === "done" && home.sessionPage?.kind !== "inbox"))
      ) {
        home.peekTrigger.current = origin;
        // Reading the last pending result can remove its own row from the active filter.
        home.sessionFilter.current =
          trigger
            ?.closest(".homecli-session-page")
            ?.querySelector<HTMLButtonElement>(".homecli-session-controls > button") ?? null;
        home.setPeek({ id: agent.id, coreId });
        return;
      }
      chooseAgent(agent, owner, false, home.navigationDrawer === "open");
    });
  }

  function chooseAgent(
    agent: WorkbenchAgent,
    owner: Space | DerivedSpace | null = [...catalog.allSpaces, ...catalog.derivedSpaces].find(
      ({ id }) => id === agent.spaceId,
    ) ?? toolSpace,
    fromSpace = false,
    retainNavigationFocus = false,
  ) {
    if (!owner) return;
    home.setSessionPage(undefined);
    if (!desktop && !agent.sessionId) {
      home.setError("此终端需要在桌面工作台附着。");
      return;
    }
    if (home.narrow && !fromSpace) {
      home.setAux(null);
      home.setShowReview(false);
    }
    ++home.navigation.current;
    home.setBrowserRestore(undefined);
    home.setRequestedSession(null);
    const request = createRequestId();
    lastLiveBySpace.current.set(owner.id, agent.id);
    home.liveCloseFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if ((retainNavigationFocus || !fromSpace) && !liveTerminal && owner.id === toolSpace?.id && agent.sessionId) {
      const layout = remote ? targetView.data?.layout : view?.layout;
      const location = layout && locatePane(layout, agent.sessionId);
      if (location) {
        if (remote) home.setRemoteFocus({ id: agent.sessionId, request, retainNavigationFocus });
        else {
          tabFocus(
            location.tab,
            location.leaf,
            agent.sessionId,
            location.leaf === panes.currentLeaf?.id ? focus.zoom : null,
          );
          if (!retainNavigationFocus) home.setLivePaneFocus({ leaf: location.leaf, request });
        }
        return;
      }
    }
    if (liveTerminal?.agent.id === agent.id && liveTerminal.owner.id === owner.id) {
      home.setLiveTerminal({ ...liveTerminal, request, retainNavigationFocus });
      return;
    }
    if ("revision" in owner) selectWorkbenchSpace(owner);
    else {
      clearLiveTerminal();
      home.setAux(null);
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
    if (!desktop && agent.sessionId) home.setBrowserTarget([owner.id, "session", agent.sessionId].join("/"));
    home.setLiveTerminal(selection);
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
        home.setRemoteFocus({
          id: sessionId,
          request: liveTerminal.request,
          retainNavigationFocus: Boolean(liveTerminal.retainNavigationFocus),
        });
      else {
        tabFocus(
          location.tab,
          location.leaf,
          sessionId,
          panes.tabMemory.focusFor(location.tab)?.zoom === location.leaf ? location.leaf : null,
          false,
        );
        if (!liveTerminal.retainNavigationFocus)
          home.setLivePaneFocus({ leaf: location.leaf, request: liveTerminal.request });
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
      home.setRemoteFocus({ id: sessionId, request: liveTerminal.request });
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
    const candidate = catalog.list.find((item) => item.id === sessionId && item.state === "running");
    if (
      !remote &&
      !liveTerminal.agent.external &&
      candidate &&
      query.data &&
      !query.isError &&
      !liveTerminal.fromSpace
    ) {
      clearLiveTerminal();
      home.openUnplaced(candidate);
      return;
    }
    const selection = { ...liveTerminal, resolvingLayout: false };
    home.setLiveTerminal(selection);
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
    await catalog.refresh();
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
    home.setLiveTerminal(next);
    attach(next);
    void liveAgents.refetch();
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
      else home.setError("所选机器上找不到该终端地址。");
      return;
    }
    const file = /^(?:file:\/\/|(?:[A-Za-z]:)?[/\\]|\.\/|[\w.\p{L}-]+[/\\])/u.test(value);
    if (!toolSpace || !file) {
      if (/^https?:\/\//iu.test(value)) openTerminalLink(value);
      return;
    }
    if (panes.checkoutUnavailable) {
      home.setError("请先选择可用的工作树，再打开文件链接。");
      return;
    }
    let relative = value;
    try {
      if (value.startsWith("file://")) {
        const url = new URL(value);
        if (url.hostname && url.hostname !== machine?.name && url.hostname !== "localhost") {
          home.setError("文件链接属于另一台机器。");
          return;
        }
        relative = decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:\/)/iu, "");
      }
    } catch {
      home.setError("文件链接格式无效。");
      return;
    }
    const location = /^(.*?):(\d+)(?::\d+)?$/u.exec(relative);
    relative = location?.[1] ?? relative;
    const root = (panes.checkoutRoot ?? toolSpace.root).replaceAll("\\", "/").replace(/\/$/u, "");
    relative = relative.replaceAll("\\", "/");
    if (relative.startsWith(root + "/")) relative = relative.slice(root.length + 1);
    else if (relative.startsWith("./")) relative = relative.slice(2);
    if (
      !relative ||
      relative.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\p{Cc}:]/u.test(relative)
    ) {
      home.setError("文件链接超出当前工作区。");
      return;
    }
    home.setFileLink({
      path: relative,
      ...(location && { line: Number(location[2]) }),
      request: createRequestId(),
      scope: panes.toolKey,
    });
    home.setAux("files");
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
        ? (catalog.remoteSpaces.data ?? []).filter(({ machineId }) => machineId === assigning.agent.machineId)
        : catalog.availableSpaces
      ).filter((item) => !item.hidden && spaceCanLaunch(item))
    : [];
  const selectedAgents = agentRows.filter((agent) =>
    desktop ? agent.spaceId === (liveTerminal?.owner.id ?? toolSpace?.id) : true,
  );
  const needsAttention = selectedAgents.filter(needsAction).length;
  const localWritable = catalog.vault.data?.readOnly !== true && (view?.writable ?? desktop);
  return {
    openSpace,
    visitAgent,
    chooseAgent,
    reconnectMachine,
    reconnectLiveTerminal,
    terminalLink,
    attachedAgent,
    liveMachine,
    liveInvalid,
    liveEnded,
    liveOffline,
    assignableSpaces,
    selectedAgents,
    needsAttention,
    localWritable,
  };
}
export type LiveSessionActions = ReturnType<typeof useLiveSessionActions>;
