import {
  ErrorCodeSchema,
  errors,
  ExecutionReceiptAckSchema,
  ExecutionReceiptSchema,
  HuhuError,
  isWorkbenchCaller,
  TASK_AUTOMATION_ADMISSION_SERVICE,
  type TaskAutomationAdmission,
  type TaskAttention,
  type TaskDispatchSummaryQuery,
  type TaskDto,
  type TaskExecution,
  type TaskTargetPreflight,
} from "@huhu/contracts";
import type { Context } from "@huhu/cordis";
import {
  bindCapability,
  defineCapability,
  ExposureStore,
  systemDeletionOptions,
  toolSelection,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { machineId, resolveReadableAsset, VaultFiles, versionOf, type DeviceDispatchBudget } from "@huhu/vault";
import { newId, type TaskRuleDispatch, type TaskScheduleAdmission } from "@huhu/contracts";
import { AgentDispatchTargetInfoSchema, type SpaceStore } from "@huhu/plugin-homecli/engine";
import { agentById, spaceCanLaunch } from "@huhu/plugin-homecli/shared";
import { readFileSync, statSync } from "node:fs";
import { z } from "zod";
import { createAgentDispatchExecutor } from "./agent-dispatch-executor.js";
import { registerTaskAutomationPlans } from "./automation-plans.js";
import { TaskAutomationRuns } from "./automation-runs.js";
import { TaskDispatch, type TaskDispatchExecutor } from "./dispatch.js";
import { DispatchStore } from "./dispatch-store.js";
import { GitHubSources } from "./github-sources.js";
import { registerLocalDrafts } from "./local-drafts.js";
import { TaskNativeReplies } from "./native-replies.js";
import { TaskReceiptInbox } from "./receipt-inbox.js";
import { GitHubDeliveries, TaskMailDeliveries } from "./result-delivery.js";
import { agentDispatchBlocker, TasksService } from "./service.js";
import { taskToolDescriptors } from "./task-descriptors.js";
import {
  originOf,
  isExternalTool,
  isTaskToolCaller,
  toolOwner,
  responseActor,
  agentWriteResult,
  validateWorkspaceWriteSelection,
  fence,
} from "./task-caller.js";
import { registerTaskActivity } from "./task-activity.js";
import { registerTaskOrganization } from "./task-organization.js";

export { TasksService } from "./service.js";
export { taskSyncValidation } from "./task-sync-validation.js";
export type { TaskDispatchExecutor } from "./dispatch.js";
export type { TaskRuleDispatch, TaskScheduleAdmission } from "@huhu/contracts";
export { taskToolDescriptors } from "./task-descriptors.js";
export { originOf } from "./task-caller.js";

/** 其他插件通过 `api.service<TaskQuery>("taskQuery")` 使用。 */
export interface TaskQuery extends TaskDispatchSummaryQuery {
  withGraph<T>(read: () => Promise<T>): Promise<T>;
  listAll(now?: Date): TaskDto[];
  snapshot(taskId: string): TaskDto;
  agentDispatchBlocker: typeof agentDispatchBlocker;
  targetEligibility: TaskTargetPreflight;
  workspaceRevision(spaceId: string): number | undefined;
}

export interface TasksOptions {
  schedulingReady?: Promise<void>;
  zone?: () => string;
  now?: () => Date;
  dispatchCheckMs?: number;
  dispatchExecutor?: TaskDispatchExecutor | null;
  dispatchBudget?: DeviceDispatchBudget;
  onError?: (e: unknown) => void;
}

/** tasks 插件入口（architecture.md §5）：注册任务能力；资源随作用域释放。 */
export function apply(ctx: Context, api: HuhuApi, opts: TasksOptions = {}): void {
  registerLocalDrafts(api);
  const now = opts.now ?? (() => new Date());
  const svc = new TasksService({
    repo: api.vault.repo,
    deletion: api.vault.deletion,
    files: api.vault.files,
    publish: (t, p) => api.events.publish(t, p),
    zone: opts.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    now,
    hasDispatchOccupancy: ({ id, inputRevision, inputHash }) =>
      dispatch.summaries([{ taskId: id, inputRevision, inputHash }])[0]!.occupied,
    pathKind: (rel) => {
      if (!rel || rel.startsWith("/") || rel.split("/").includes("..")) return null;
      try {
        const st = statSync(api.vault.files.abs(rel));
        return st.isDirectory() ? "folder" : st.isFile() ? "file" : null;
      } catch {
        return null;
      }
    },
  });
  const machine = machineId();
  const files = new VaultFiles(api.vault.stateDir, undefined, api.vault.files.readOnly);
  const publishRun = (runId: string, op: "created" | "updated" = "updated") =>
    api.events.publish("entity.changed", { kind: "task-run", id: runId, op });
  const store = new DispatchStore(files, api.vault.vaultId, machine, ({ runId }, op) => publishRun(runId, op));
  const home = () => api.service<{ spaces: SpaceStore; taskDirectoryLive(id: string): boolean }>("homecli");
  const localSpaces = () => {
    const spaces = home()?.spaces;
    if (!spaces) throw errors.pluginDisabled("homecli");
    return spaces;
  };
  const temporary = (id?: string | null): id is `space-task${string}` => !!id?.startsWith("space-task");
  const binding = new Set<string>();
  function collectTaskDirectories() {
    const cli = home();
    if (!cli) return;
    try {
      let references: Map<string, string | null | undefined> | undefined;
      cli.spaces.collectTaskDirectories?.((taskId, id) => {
        if (binding.has(id)) return true;
        references ??= new Map(
          api.vault.repo.list("task").map((task) => {
            const data = task.data as unknown as Pick<TaskDto, "type" | "execution">;
            return [task.id, data.type === "agent" ? data.execution?.spaceId : null] as const;
          }),
        );
        return references.get(taskId) === id;
      }, cli.taskDirectoryLive);
    } catch (error) {
      opts.onError?.(error);
    }
  }
  api.provide("collectTaskDirectories", collectTaskDirectories);
  const inDirectory = async <T>(id: string | null, taskId: string, run: () => Promise<T>, preview = false) => {
    if (!temporary(id)) return run();
    if (!preview) {
      // Automatic read-only probes lack a task ID. Only inspect the saved owner of this unique binding.
      taskId ||= localSpaces().taskDirectoryOwner(id) ?? "";
      if (!taskId || svc.readCurrent(taskId).execution?.spaceId !== id)
        throw new HuhuError("SPACE_INVALID", "原任务临时目录已被解除");
    }
    return localSpaces().withTaskDirectory(id, taskId, preview, run);
  };
  const executor =
    opts.dispatchExecutor === undefined
      ? createAgentDispatchExecutor(api, machine, inDirectory)
      : opts.dispatchExecutor;
  const workspace = (spaceId: string | null, taskId?: string) =>
    temporary(spaceId)
      ? home()?.spaces.taskDirectory(spaceId, taskId ?? home()?.spaces.taskDirectoryOwner(spaceId) ?? "")
      : home()
          ?.spaces.list(true)
          .find(({ id }) => id === spaceId);
  const workspaceRevision = (spaceId: string) => workspace(spaceId)?.revision;
  const inbox = new TaskReceiptInbox(files, now, publishRun);
  const replies = new TaskNativeReplies(files, svc, inbox, now, executor ?? undefined, publishRun);
  const dispatch: TaskDispatch = new TaskDispatch(
    svc,
    store,
    inbox,
    replies,
    now,
    machine,
    executor ?? undefined,
    opts.onError,
    (rel) => {
      try {
        const abs = resolveReadableAsset(api.vault.files.root, rel);
        const stat = statSync(abs);
        if (!stat.isFile() || stat.size > 32_000) return null;
        const bytes = readFileSync(abs);
        if (bytes.length > 32_000) return null;
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        return text.length <= 8_000 ? { version: versionOf(bytes), text } : null;
      } catch {
        return null;
      }
    },
    opts.dispatchBudget,
    (source, taskId) => api.service<TaskScheduleAdmission>("taskScheduleAdmission")?.(source, taskId) ?? false,
    (execution, target, taskId) => {
      const space = workspace(execution.spaceId, taskId);
      if (
        temporary(execution.spaceId) &&
        (!space ||
          execution.profile === "workspace-write" ||
          (target && (target.spaceId !== space.id || target.spaceRevision !== space.revision)))
      )
        return "任务临时目录已失效，请在原机器重新选择只读目录";
      if (!space || !spaceCanLaunch(space)) return "执行工作区不存在或需要重新绑定";
      if (
        target &&
        target.mode !== "resume" &&
        target.host &&
        (space.id !== target.spaceId ||
          space.revision !== target.spaceRevision ||
          space.machineId !== target.host.machineId)
      ) {
        return "远端执行工作区已重新绑定，请重新选择目标";
      }
      if (space.machineId === machine) {
        try {
          if (!statSync(space.root).isDirectory()) return "执行工作区不可访问";
        } catch {
          return "执行工作区不可访问";
        }
      }
      if (execution.target?.mode !== "existing" && (!execution.provider || !agentById(execution.provider)))
        return "所选 CLI 配置已失效";
    },
    workspaceRevision,
  );
  const committedResult = (taskId: string, receiptId: string) => dispatch.committedResult(taskId, receiptId);
  const automationRuns = new TaskAutomationRuns(files, svc, dispatch, () =>
    api.service<TaskAutomationAdmission>(TASK_AUTOMATION_ADMISSION_SERVICE),
  );
  registerTaskAutomationPlans(api, svc, automationRuns);
  api.defineCapability(
    bindCapability(taskToolDescriptors.automationReceipt, (caller, { operationRef }) => {
      if (!isWorkbenchCaller(caller.caller)) throw errors.permissionDenied("查看任务计划的派遣回执");
      return automationRuns.read(operationRef);
    }),
  );
  const githubSources = new GitHubSources(files, svc, dispatch, now, new GitHubDeliveries(files, committedResult));
  const mailDeliveries = new TaskMailDeliveries(files, committedResult, () => api.service("mail.outbox"));
  api.defineCapability(bindCapability(taskToolDescriptors.githubCreate, (c, input) => githubSources.create(c, input)));
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubRetire, (c, { sourceId }) => githubSources.retire(c, sourceId)),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubAllowReply, (c, input) => githubSources.allowReply(c, input)),
  );
  const deliveryChanged = (taskId: string) =>
    api.events.publish("entity.changed", { kind: "task", id: taskId, op: "updated" });
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubAccept, async (c, input) => {
      const result = await githubSources.accept(c, input);
      if (result.state === "echo" && result.taskId) deliveryChanged(result.taskId);
      return result;
    }),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.githubRead, (c, input) => githubSources.readEvent(c, input)));
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubAllowDelivery, (c, input) => githubSources.allowDelivery(c, input)),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubClaimDelivery, async (c, input) => {
      const result = await githubSources.claimDelivery(c, input);
      if (result.send) deliveryChanged(result.taskId);
      return result;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubConfirmDelivery, async (c, input) => {
      const result = await githubSources.confirmDelivery(c, input);
      deliveryChanged(result.taskId);
      return result;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubReadDelivery, (c, input) => githubSources.readDelivery(c, input)),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubRequestVerification, async (c, input) => {
      const result = await githubSources.requestVerification(c, input);
      deliveryChanged(result.taskId);
      return result;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.githubPendingVerification, (c, { sourceId }) =>
      githubSources.pendingVerification(c, sourceId),
    ),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.submitMailDelivery, async (c, input) => {
      if (c.caller !== "desktop") throw errors.permissionDenied("需要从本机提交对应邮件草稿");
      const result = await mailDeliveries.submit(c, input);
      deliveryChanged(input.taskId);
      return result;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.readMailDelivery, (c, input) => {
      if (!isWorkbenchCaller(c.caller)) throw errors.permissionDenied("查看原任务的邮件投递");
      return mailDeliveries.read(input);
    }),
  );

  const exposure = new ExposureStore(api.vault.files);
  const validateAgentTarget = (execution: TaskExecution | null | undefined) => {
    if (!execution) throw errors.invalidInput("请配置 Agent 任务的执行目标");
    const { spaceId, target, provider, model, effort } = execution;
    const spaces = api.service<{ spaces: { list(): { id: string }[] } }>("homecli")?.spaces;
    if (!spaceId || !spaces?.list().some(({ id }) => id === spaceId))
      throw errors.invalidInput("请选择当前 Vault 已配置的工作区");
    if (target?.mode !== "existing" && (!provider || !agentById(provider)))
      throw errors.invalidInput("请选择已知的 Agent");
    if (model?.startsWith("-") || effort?.startsWith("-"))
      throw errors.invalidInput("模型或推理强度不能以命令选项开头");
  };
  const validateExecutionSelection = async (
    c: CapabilityContext,
    execution: TaskExecution | null | undefined,
    previous?: TaskExecution | null,
    taskId = "",
  ) => {
    validateWorkspaceWriteSelection(c, execution, previous);
    const target = execution?.target;
    if (execution?.spaceId && target?.mode === "existing" && !isWorkbenchCaller(c.caller)) {
      const targets = z
        .array(AgentDispatchTargetInfoSchema)
        .parse(
          await api.call(
            "homecli.workspaces.targets",
            { vaultId: api.vault.vaultId, machineId: machine, spaceId: execution.spaceId, includeResume: false },
            { signal: c.signal },
          ),
        );
      const selected = targets.find(
        (row) =>
          row.mode === "existing" &&
          row.sessionId === target.sessionId &&
          (!execution.provider || row.provider === execution.provider),
      );
      if (!selected || (!selected.available && selected.reason !== "input_owned"))
        throw errors.permissionDenied("所选 Agent 会话不属于该工作区或不可使用");
    }
    if (!execution || target?.mode !== "resume") return;
    if (
      execution.provider !== "codex" ||
      target.history?.machineId !== machine ||
      !execution.spaceId ||
      target.history.spaceId !== execution.spaceId ||
      execution.model ||
      execution.effort ||
      execution.fast
    ) {
      throw errors.invalidInput("请重新选择受控 Codex 历史会话");
    }
    if (
      previous?.target?.mode === "resume" &&
      previous.spaceId === execution.spaceId &&
      previous.provider === execution.provider &&
      JSON.stringify(previous.target) === JSON.stringify(target)
    )
      return;
    const targets = z.array(AgentDispatchTargetInfoSchema).parse(
      await inDirectory(
        execution.spaceId,
        taskId,
        () =>
          api.call(
            "homecli.workspaces.targets",
            {
              vaultId: api.vault.vaultId,
              machineId: machine,
              spaceId: execution.spaceId,
            },
            { signal: c.signal },
          ),
        true,
      ),
    );
    const selected = targets.filter(
      (row) =>
        row.mode === "resume" &&
        row.provider === execution.provider &&
        row.spaceId === execution.spaceId &&
        row.nativeSessionId === target.nativeSessionId &&
        row.history?.historyId === target.history?.historyId &&
        row.history?.historyRevision === target.history?.historyRevision &&
        row.history?.spaceRevision === target.history?.spaceRevision &&
        row.history?.machineId === target.history?.machineId &&
        row.history?.spaceId === target.history?.spaceId,
    );
    if (
      selected.length !== 1 ||
      (!selected[0]?.available &&
        selected[0]?.reason !== "input_owned" &&
        selected[0]?.reason !== "history_writer_busy")
    )
      throw errors.invalidInput("原生历史来源已变化或不可派遣，请重新选择");
  };
  const assertStillExposed = (c: CapabilityContext, capability: string) => {
    c.signal.throwIfAborted();
    if (isExternalTool(c.caller) && toolSelection(exposure.snapshot(), capability) !== true)
      throw errors.capabilityNotExposed(capability);
  };
  const authorizeAgentEdit = (c: CapabilityContext) => {
    toolOwner(c);
    if (toolSelection(exposure.snapshot(), taskToolDescriptors.agentCreate.name) !== true)
      throw errors.permissionDenied("请先开放 Agent 任务工具");
  };

  api.defineCapability(
    defineCapability({
      name: "tasks.receipts.consume",
      plugin: "tasks",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      idempotency: "handler",
      input: ExecutionReceiptSchema,
      output: ExecutionReceiptAckSchema,
      handler: async ({ caller, signal }, input) => {
        if (caller !== "plugin:homecli") throw errors.permissionDenied("接收 Agent 任务回执");
        const result = await dispatch.consumeReceipt(input, signal);
        if (result.stage === "tasks_consumed") {
          publishRun(input.execution.runId);
          if (input.kind === "result" || input.kind === "failed" || input.kind === "no_update")
            dispatch.wakeAfterReceipt();
        }
        return result;
      },
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.questionsList, (c, { taskId }) => {
      if (!isTaskToolCaller(c.caller)) throw errors.permissionDenied("查看任务请求");
      return dispatch.questions(taskId, toolOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.reply, async (c, input) => {
      if (!isTaskToolCaller(c.caller)) throw errors.permissionDenied("回答任务请求");
      const reply = await dispatch.reply(input, responseActor(c), c.signal, () => {
        c.assertCapabilityCurrent?.();
        assertStillExposed(c, taskToolDescriptors.reply.name);
      });
      void dispatch.check();
      return reply;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.replyRead, (c, input) => {
      if (!isTaskToolCaller(c.caller)) throw errors.permissionDenied("查看任务回答");
      return dispatch.readReply(input, toolOwner(c));
    }),
  );

  api.defineCapability(
    bindCapability(taskToolDescriptors.supplement, async (c, input) => {
      const accepted = await dispatch.acceptSupplement(input, responseActor(c), c.signal, () =>
        assertStillExposed(c, taskToolDescriptors.supplement.name),
      );
      void dispatch.check();
      return accepted;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.supplementRead, (c, input) => dispatch.readSupplement(input, toolOwner(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatch, async (c, i) => {
      if (!isTaskToolCaller(c.caller) || (!isWorkbenchCaller(c.caller) && i.allowEarly === true))
        throw errors.permissionDenied("任务派遣或提前派遣");
      if (c.caller !== "desktop" && temporary(svc.readCurrent(i.taskId).execution?.spaceId))
        throw errors.permissionDenied("任务临时目录仅在原机器的桌面可派遣");
      const receipt = await dispatch.accept(
        i,
        isWorkbenchCaller(c.caller) ? { kind: "desktop" } : { kind: "tool", owner: toolOwner(c)! },
        c.signal,
        () => {
          c.signal.throwIfAborted();
          c.assertCapabilityCurrent?.();
        },
      );
      void dispatch.check();
      return receipt;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchRead, (c, i) => {
      if (!isTaskToolCaller(c.caller)) throw errors.permissionDenied("查看任务派遣");
      return dispatch.read(i, toolOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchDirectory, ({ caller }, input) => {
      if (caller !== "desktop") throw errors.permissionDenied("请在本机桌面选择任务目录");
      const task = input.taskId ? svc.readCurrent(input.taskId) : undefined;
      const spaces = localSpaces();
      if ("root" in input) return spaces.previewTaskDirectory(input.root, task?.id ?? null);
      const space = spaces.taskDirectory(input.spaceId, task?.id ?? "", true);
      if (!space) throw errors.invalidInput("本机临时目录已撤销、被替换或属于其他机器，请重新选择");
      return space;
    }),
  );
  api.defineCapability(
    bindCapability(
      taskToolDescriptors.dispatchTargets,
      async ({ caller, signal }, { spaceId, profile, taskId, model, effort, fast }) => {
        if (!isTaskToolCaller(caller)) throw errors.permissionDenied("查看任务的会话目标");
        const task = taskId && isWorkbenchCaller(caller) ? svc.readCurrent(taskId) : undefined;
        const input = {
          vaultId: api.vault.vaultId,
          machineId: machineId(),
          spaceId,
          taskMcp: task?.execution?.spaceId === spaceId && !!task?.mcpAuthorization,
          ...((profile || model || effort || fast) && {
            options: {
              ...(profile && { profile }),
              ...(model && { model }),
              ...(effort && { effort }),
              ...(fast && { fast }),
            },
          }),
          ...(!isWorkbenchCaller(caller) && { mode: "snapshot" }),
        };
        if (temporary(spaceId) && caller !== "desktop") throw errors.permissionDenied("临时目录只在原机器的桌面可用");
        const response = await inDirectory(
          spaceId,
          task?.id ?? "",
          () => api.call("homecli.workspaces.targets", input, { signal }),
          true,
        ).catch((error: unknown) => {
          const code = ErrorCodeSchema.safeParse(error instanceof Error && "code" in error ? error.code : undefined);
          if (code.success && error instanceof Error) throw new HuhuError(code.data, error.message);
          throw error;
        });
        const targets = z.array(AgentDispatchTargetInfoSchema).parse(response);
        return targets.map(
          ({
            mode,
            provider,
            sessionId,
            nativeSessionId,
            history,
            historyTitle,
            available,
            reason,
            profile,
            capabilities,
          }) => ({
            mode,
            provider,
            sessionId,
            nativeSessionId,
            history,
            historyTitle,
            available,
            reason,
            profile,
            capabilities,
          }),
        );
      },
    ),
  );
  api.provide("taskMcpAuthorization", dispatch.currentMcpAuthorization.bind(dispatch));
  api.provide("taskFinalDispatchAdmission", dispatch.finalAdmission);
  api.provide("taskFinalAnswerAdmission", dispatch.finalAnswerAdmission);
  api.defineCapability(
    bindCapability(taskToolDescriptors.mcpAuthorize, ({ caller, signal }, { id, expectedVersion, tools }) => {
      if (caller !== "desktop") throw errors.permissionDenied("仅桌面工作台可设置任务 MCP 授权");
      return svc.authorizeMcp(id, expectedVersion, tools, signal);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchResources, ({ caller }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("查看本机派遣资源");
      const retained = api.service<{ dispatchRetained(): number }>("homecli")?.dispatchRetained();
      return dispatch.resources(retained ?? null);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchList, (c, { taskId }) => dispatch.list(taskId, toolOwner(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchSummaries, (c, { inputs }) => {
      if (!isWorkbenchCaller(c.caller)) throw errors.permissionDenied("查看任务派遣摘要");
      return dispatch.summaries(inputs);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchRetry, async ({ caller, signal }, input) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("重试原任务输入需要工作台");
      if (caller !== "desktop" && temporary(svc.readCurrent(input.taskId).execution?.spaceId))
        throw errors.permissionDenied("任务临时目录仅在原机器的桌面可重试");
      const receipt = await dispatch.retry(input, signal);
      void dispatch.check();
      return receipt;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchRecent, (c, { limit }) => dispatch.recent(limit, toolOwner(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchCancel, (c, i) => {
      if (!isTaskToolCaller(c.caller)) throw errors.permissionDenied("取消任务派遣");
      return dispatch.cancel(i, toolOwner(c));
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchStop, async (c, input) => {
      const receipt = await dispatch.acceptStop(input, c.signal, toolOwner(c, true), () =>
        assertStillExposed(c, taskToolDescriptors.dispatchStop.name),
      );
      void dispatch.check();
      return receipt;
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dispatchStopRead, (c, input) => dispatch.readStop(input, toolOwner(c, true))),
  );
  api.provide("taskDispatch", {
    createFromRule: (input, beforeCommit) => svc.createFromRule(input, beforeCommit),
    readAcceptedRule: (input, source) => dispatch.readAcceptedRule(input, source),
    acceptRule: async (input, source, beforeCommit) => {
      const receipt = await dispatch.acceptRule(input, source, beforeCommit);
      void dispatch.check();
      return receipt;
    },
  } satisfies TaskRuleDispatch);
  api.provide("taskResumeClaims", {
    abandoned: (key: Parameters<TaskDispatch["resumeAbandoned"]>[0]) => dispatch.resumeAbandoned(key),
  });
  api.events.subscribe((event) => {
    const payload = event.payload as { kind?: string; id?: string; sourcePlugin?: string };
    if (event.type === "entity.changed" && payload.kind === "task") collectTaskDirectories();
    const taskPlanChanged =
      event.type === "entity.changed" &&
      payload.sourcePlugin === "tasks" &&
      (payload.kind === "automation-plan" || payload.kind === "automation-occurrence");
    if ((event.type === "plugin.stateChanged" && payload.id === "automations") || taskPlanChanged)
      dispatch.wakeAfterReceipt();
  });
  ctx.effect(() => {
    let stopped = false;
    const start = () => {
      collectTaskDirectories();
      if (!stopped) dispatch.startRecovery(opts.dispatchCheckMs ?? 5_000, automationRuns);
    };
    if (opts.schedulingReady) void opts.schedulingReady.then(start);
    else start();
    return async () => {
      stopped = true;
      await githubSources.drain();
      await mailDeliveries.drain();
      await Promise.all([automationRuns.close(), dispatch.close()]);
    };
  });

  registerTaskOrganization(api, svc);
  function bindDirectory(
    c: CapabilityContext,
    execution: TaskExecution | null | undefined,
    taskId: string,
    creating: boolean,
  ) {
    const id = execution?.spaceId;
    if (!temporary(id)) return;
    if (c.caller !== "desktop" || execution?.profile === "workspace-write")
      throw errors.permissionDenied("请在本机桌面选择只读临时目录");
    localSpaces().bindTaskDirectory(id, taskId, creating);
    binding.add(id);
  }
  function finishDirectory(id?: string | null) {
    if (id && binding.delete(id)) collectTaskDirectories();
  }
  api.defineCapability(
    bindCapability(taskToolDescriptors.attention, (c): TaskAttention[] => {
      if (!isWorkbenchCaller(c.caller)) throw errors.permissionDenied("待处理任务摘要");
      return svc.list({ status: ["open"] }).flatMap((task): TaskAttention[] => {
        const base = { taskId: task.id, title: task.title };
        if (task.type === "agent") {
          const attention = dispatch
            .questions(task.id)
            .flatMap(({ status, reply, runId, requestId }): TaskAttention[] => {
              if (status !== "awaiting" || reply?.status === "accepted") return [];
              const state = !reply
                ? "awaiting"
                : reply.status === "not_sent" || reply.status === "unsupported" || reply.status === "expired"
                  ? "answer-failed"
                  : "answer-unconfirmed";
              return [{ ...base, state, runId, questionId: requestId }];
            });
          if (attention.length) return attention;
          const run = dispatch.activity(task).execution;
          if (run.state === "unknown" || run.state === "failed") {
            return [
              { ...base, state: run.state === "unknown" ? "run-unknown" : "run-failed", runId: run.identity.runId },
            ];
          }
        }
        return [{ ...base, state: task.dispatchBlockers.length ? "blocked" : "pending" }];
      });
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.create, async (c, i) => {
      if (!isWorkbenchCaller(c.caller) && (i.type === "agent" || i.execution)) {
        throw errors.permissionDenied("外部普通待办不能携带 Agent 配置，请使用 tasks.agent.create");
      }
      if (i.type === "agent") {
        await validateExecutionSelection(c, i.execution);
      }
      const origin = originOf(c.caller, c.session);
      const local = i.type === "agent" && temporary(i.execution?.spaceId);
      const reserved = local ? newId("task") : undefined;
      const task = await svc
        .create(i, origin, reserved, () => {
          fence(c)();
          if (local) bindDirectory(c, i.execution, reserved!, true);
        })
        .finally(() => finishDirectory(i.execution?.spaceId));
      return agentWriteResult(c.caller, task);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.agentCreate, async (c, input) => {
      const { caller } = c;
      toolOwner(c);
      validateAgentTarget(input.execution);
      await validateExecutionSelection(c, input.execution);
      return agentWriteResult(caller, await svc.create(input, originOf(caller, c.session), undefined, fence(c)));
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.update, async (c, i) => {
      let includesAgentInput = false;
      let selected: TaskExecution | null | undefined;
      const check = fence(c);
      const task = await svc
        .update(
          i.id,
          i.expectedVersion,
          i.patch,
          i.baseInputHash,
          i.baseEditHash,
          async (current, type, execution) => {
            if (!isWorkbenchCaller(c.caller) && (current.type === "agent" || type === "agent" || execution)) {
              authorizeAgentEdit(c);
              if (current.version !== i.expectedVersion) throw errors.versionConflict(current.version);
              if (type === "agent") validateAgentTarget(execution);
              includesAgentInput = true;
            }
            if (type === "agent" && (i.patch.execution !== undefined || current.type !== type)) {
              selected =
                current.type !== type || current.execution?.spaceId !== execution?.spaceId ? execution : undefined;
              if (temporary(execution?.spaceId) && (execution?.profile === "workspace-write" || c.caller !== "desktop"))
                throw errors.permissionDenied("临时目录仅支持本机只读派遣");
              await validateExecutionSelection(
                c,
                execution,
                current.type === "agent" ? current.execution : undefined,
                i.id,
              );
            }
          },
          () => {
            check();
            if (includesAgentInput) authorizeAgentEdit(c);
            bindDirectory(c, selected, i.id, false);
          },
        )
        .finally(() => finishDirectory(selected?.spaceId));
      return agentWriteResult(c.caller, task, includesAgentInput);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.duplicate, async (c, i) => {
      const task = await svc.duplicate(i.id, originOf(c.caller, c.session), async (current) => {
        if (current.type !== "agent") return;
        if (!isWorkbenchCaller(c.caller)) {
          authorizeAgentEdit(c);
          validateAgentTarget(current.execution);
        }
        await validateExecutionSelection(c, current.execution);
      });
      return agentWriteResult(c.caller, task);
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.delete, (c, i) => {
      if (!isWorkbenchCaller(c.caller) && i.expectedVersion === undefined)
        throw errors.invalidInput("必须提供任务版本");
      return svc.delete(i.id, systemDeletionOptions(c, taskToolDescriptors.delete.name, i));
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.setStatus, (c, i) =>
      svc.setStatus(i.id, i.status, i.expectedVersion, i.confirmEarlyCompletion, fence(c)),
    ),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.commentsAdd, (c, i) => {
      const internal = c.caller.startsWith("plugin:");
      const user = isWorkbenchCaller(c.caller);
      const source = user ? "human" : internal ? (i.source ?? "system") : "external";
      const at = (opts.now?.() ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
      return svc.addComment(i.taskId, {
        id: internal && i.id ? i.id : `c-${newId("cap").replace("cap-", "")}`,
        at,
        source,
        author: user ? "我" : internal ? i.author : c.caller,
        run: internal ? i.run : undefined,
        ask: internal ? i.ask : undefined,
        session: internal ? i.session : undefined,
        event: internal ? i.event : undefined,
        body: i.body,
      });
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.runs, (_c, i) => {
      svc.read(i.id);
      return dispatch.runs(i.id);
    }),
  );

  // 为 automations 提供进程内服务（modules/tasks.md §6）：冻结的任务快照
  api.provide("taskQuery", {
    withGraph: <T>(read: () => Promise<T>) => svc.dependencies.withWrite(read),
    listAll: (now?: Date) => svc.list({}, now),
    summaries: (inputs) => dispatch.summaries(inputs),
    snapshot: (taskId: string) => svc.read(taskId),
    agentDispatchBlocker,
    workspaceRevision,
    async targetEligibility(requests, signal) {
      return (
        executor?.targetEligibility?.(requests, signal) ??
        requests.map(() => ({ state: "unsupported", reason: "target_unverified" }))
      );
    },
  } satisfies TaskQuery);
  registerTaskActivity(api, svc, dispatch, now);
}
