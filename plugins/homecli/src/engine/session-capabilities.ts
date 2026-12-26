import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import type { z } from "zod";
import { mainAgentDescriptors, type SessionSelection } from "./capabilities.js";
import type { AgentDispatchStore } from "./dispatch-store.js";
import type { HerdrCore } from "./herdr-core.js";
import type { HomecliTerminalService } from "./homecli-terminal.js";
import { launchHash } from "./launch-binding.js";
import {
  publicSession,
  sessionGeneration,
  type LaunchInput,
  type OnSessionCreated,
  type SessionRecord,
  type SessionsService,
} from "./sessions.js";
import { spaceCanLaunch } from "../shared/space.js";
import type { SpaceStore } from "./spaces.js";
import { isAgentTool, vaultWorkspaceDirectory } from "./tool-access.js";
import type { WaitingWatcher } from "./waiting.js";
import type { WorkspaceLayoutService } from "./workspace-layout.js";

export function createSessionCapabilityAccess({
  sessions,
  spaces,
  writable,
}: {
  sessions: SessionsService;
  spaces: SpaceStore;
  writable: () => void;
}) {
  const checkedSession = (
    { caller }: CapabilityContext,
    id: string,
    selection: z.infer<typeof SessionSelection>,
    check: "binding" | "version" | "space",
  ) => {
    if (!isAgentTool(caller)) return;
    const session = sessions.get(id);
    if (!selection.spaceId || selection.spaceId !== session.spaceId || selection.spaceRevision === undefined)
      throw errors.notFound("没有找到选定 Space 的会话");
    const space = spaces.validateForLaunch(selection.spaceId, selection.spaceRevision);
    vaultWorkspaceDirectory(space.root, session.cwd);
    if (check === "binding" && (!selection.generation || sessionGeneration(session) !== selection.generation))
      throw new HuhuError("VERSION_CONFLICT", "会话进程代次已变化或无法核实");
    if (check === "version" && selection.expectedRevision !== launchHash(session))
      throw errors.versionConflict(launchHash(session));
    return session;
  };
  const sessionView = (c: CapabilityContext, session: SessionRecord) => {
    const view = publicSession(session);
    const generation = sessionGeneration(session);
    if (!isAgentTool(c.caller))
      return {
        ...view,
        ...(generation && { generation }),
        ...((session.controlled || session.dispatchOwned) && { controlled: true }),
      };
    const { command: _command, error: _error, waiting: _waiting, reviewComments: _comments, ...safe } = view;
    const name = session.command && safe.name.startsWith("命令：") ? "终端命令" : safe.name;
    return {
      ...safe,
      name,
      ...(generation && { generation }),
      spaceRevision: spaces.get(session.spaceId).revision,
      revision: launchHash(session),
    };
  };
  const launchKey = (c: CapabilityContext, requestId: string) => {
    if (!isAgentTool(c.caller)) return requestId;
    if (!/^[A-Za-z0-9_-]{8,110}$/.test(requestId)) throw errors.invalidInput("请求标识无效");
    return `tool-${launchHash([c.subject, requestId])}`;
  };
  const externalLaunch = <T extends LaunchInput>(c: CapabilityContext, launch: T): T => {
    if (launch.environment && c.caller !== "desktop") throw errors.permissionDenied("请在本机桌面选择启动环境");
    if (launch.checkoutRoot && c.caller !== "desktop") throw errors.permissionDenied("请在本机桌面选择 Git 工作树");
    if (launch.args && c.caller !== "desktop") throw errors.permissionDenied("请在本机桌面设置追加参数");
    if (!isAgentTool(c.caller)) return launch;
    writable();
    if (launch.command !== undefined || launch.shell !== undefined) throw errors.permissionDenied("自定义终端命令");
    const space = spaces.validateForLaunch(launch.spaceId, launch.spaceRevision);
    vaultWorkspaceDirectory(space.root, launch.cwd ?? space.root);
    return { ...launch, requestId: launchKey(c, launch.requestId) };
  };
  const replayableSession = (c: CapabilityContext, session: SessionRecord, requestId: string) => {
    const projected = sessionView(c, session);
    return isAgentTool(c.caller) ? { ...projected, requestId } : projected;
  };
  return { checkedSession, sessionView, launchKey, externalLaunch, replayableSession };
}

export type SessionCapabilityAccess = ReturnType<typeof createSessionCapabilityAccess>;

/** Session handlers retain the original launch and process-generation authorities. */
export function registerSessionCapabilities(
  api: HuhuApi,
  {
    sessions,
    spaces,
    core,
    workspaceLayout,
    waiting,
    dispatchStore,
    homecliTerminal,
    onLaunch,
    writable,
    access,
  }: {
    sessions: SessionsService;
    spaces: SpaceStore;
    core: HerdrCore;
    workspaceLayout: WorkspaceLayoutService;
    waiting: WaitingWatcher;
    dispatchStore: AgentDispatchStore;
    homecliTerminal: HomecliTerminalService;
    onLaunch: (context: CapabilityContext) => OnSessionCreated | undefined;
    writable: () => void;
    access: SessionCapabilityAccess;
  },
): void {
  const { checkedSession, sessionView, launchKey, externalLaunch, replayableSession } = access;
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsRecover, async (c, i) => {
      writable();
      const selected = checkedSession(c, i.id, i, "space");
      if (selected && (!i.requestId || selected.requestId !== launchKey(c, i.requestId)))
        throw errors.notFound("原启动请求不属于当前工具会话");
      const session = await sessions.recover(i.id, c.signal);
      return replayableSession(c, session, i.requestId ?? session.requestId);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsLaunch, async (c, i) => {
      if (i.command !== undefined && i.provider !== "shell") throw errors.invalidInput("只有终端会话可以运行指定命令");
      const input = externalLaunch(c, i);
      if (
        input.provider === "shell" &&
        !input.environment &&
        (c.caller === "desktop" || c.caller === "plugin:automations")
      ) {
        const { id } = await homecliTerminal.launch({ ...input, provider: "shell" }, c.signal);
        return replayableSession(c, sessions.get(id), i.requestId);
      }
      if (input.environment) writable();
      const s = await sessions.launch(input, c.signal, onLaunch(c));
      waiting.poke(); // Core 可能刚被这次启动拉起：立刻订阅，不等退避
      return replayableSession(c, s, i.requestId);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.workspaceLaunch, async (c, { baseVersion, target, ...launch }) => {
      const view = await workspaceLayout.launch(externalLaunch(c, launch), target, baseVersion, c.signal, onLaunch(c));
      waiting.poke();
      return view;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsOutput, (c, i) => {
      const selected = checkedSession(c, i.id, i, "binding");
      if (!selected) return sessions.output(i.id, i.lines);
      const observer = core.connected;
      if (!observer) return { text: "当前连接无法核对原终端输出", complete: false };
      return sessions.output(i.id, i.lines, observer);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsList, (c, i) => {
      if (!isAgentTool(c.caller)) {
        const records =
          isWorkbenchCaller(c.caller) && !api.vault.files.readOnly
            ? sessions.listWithHistoryIdentities(i.spaceId)
            : sessions.list(i.spaceId);
        if (c.caller !== "desktop" || !records.some((session) => session.controlled))
          return records.map((session) => sessionView(c, session));
        // Native questions do not require a Core waiting event. Link only a proven run of this exact process.
        const runs = new Map<string, { active: boolean; at: string; taskRun: { taskId: string; runId: string } }>();
        for (const { execution, accepted, acceptedAt, active } of dispatchStore.nativeInputs()) {
          if (!accepted) continue;
          const { taskId, runId, sessionBinding: binding } = execution;
          const key = JSON.stringify([binding.sessionId, binding.provider, binding.processGeneration]);
          const previous = runs.get(key);
          if (!previous || (active && !previous.active) || (active === previous.active && acceptedAt > previous.at))
            runs.set(key, { active, at: acceptedAt, taskRun: { taskId, runId } });
        }
        return records.map((session) => {
          const generation = session.controlled && sessionGeneration(session);
          const taskRun = generation
            ? runs.get(JSON.stringify([session.id, session.provider, generation]))?.taskRun
            : undefined;
          return { ...sessionView(c, session), ...(taskRun && { taskRun }) };
        });
      }
      if (i.spaceId) spaces.get(i.spaceId);
      const known = new Map(
        spaces
          .list()
          .filter(spaceCanLaunch)
          .map((space) => [space.id, space.root]),
      );
      return sessions.list(i.spaceId).flatMap((session) => {
        const directory = known.get(session.spaceId);
        if (!directory) return [];
        try {
          vaultWorkspaceDirectory(directory, session.cwd);
          return [sessionView(c, session)];
        } catch {
          return [];
        }
      });
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsInterrupt, async (c, i) => {
      writable();
      const selected = checkedSession(c, i.id, i, "binding");
      if (isWorkbenchCaller(c.caller) && !i.controlId) throw errors.permissionDenied("请在持有输入控制的分栏中操作");
      await sessions.interrupt(i.id, selected && i.generation, isWorkbenchCaller(c.caller) ? i.controlId : undefined);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsKill, async (c, i) => {
      writable();
      const selected = checkedSession(c, i.id, i, "binding");
      await sessions.kill(i.id, selected && i.generation);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.sessionsRename, (c, i) => {
      writable();
      checkedSession(c, i.id, i, "version");
      return sessionView(c, sessions.rename(i.id, i.name));
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.coreStatus, ({ caller }) => core.statusIfRunning(!isAgentTool(caller))),
  );
  let restarting = false;
  api.defineCapability(
    bindCapability(mainAgentDescriptors.coreRestart, async ({ caller, signal }, { expectedCoreId, expectedPid }) => {
      writable();
      const external = isAgentTool(caller);
      if (restarting) throw errors.invalidInput("Core 正在重启");
      restarting = true;
      try {
        if (external) {
          if (expectedCoreId === undefined || (expectedCoreId === null) !== (expectedPid === undefined))
            throw errors.invalidInput("请提供 Core 标识和进程编号，空闲时标识为 null");
          await core.assertInstance(expectedCoreId, expectedPid);
        }
        signal.throwIfAborted();
        if (core.ownership === "shared" && caller === "desktop") await core.restartShared();
        else await core.stop();
        if (external) {
          await core.ensure().catch(() => undefined);
          const current = await core.statusIfRunning(false);
          if (
            current.state !== "connected" ||
            (expectedCoreId !== null && (current.coreId !== expectedCoreId || current.pid === expectedPid))
          ) {
            throw new HuhuError("RUN_UNKNOWN", "无法核实受管 Core 的重启结果", { details: { outcome: "unknown" } });
          }
          return current;
        }
        return core.status();
      } finally {
        restarting = false;
      }
    }),
  );
}
