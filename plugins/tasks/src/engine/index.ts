import {
  CreateTaskFolderSchema,
  ErrorCodeSchema,
  errors,
  ExecutionReceiptAckSchema,
  ExecutionReceiptSchema,
  HuhuError,
  isWorkbenchCaller,
  MoveTaskFolderSchema,
  PermanentDeletionConfirmation,
  SystemDeletionResult,
  TaskAttentionSchema,
  TaskCategorySchema,
  TaskDependencyEditSchema,
  TaskDependencyEditResultSchema,
  TaskReachableDependentSchema,
  TaskCommentSchema,
  TaskDispatchKeySchema,
  TaskDispatchSummarySchema,
  TaskDtoSchema,
  TaskExecutionProfileSchema,
  TaskExecutionSchema,
  TaskFolderIdSchema,
  TaskFolderTreeSchema,
  TaskFolderWriteResultSchema,
  TaskFolderCopyInput,
  TaskFolderCopyResult,
  TaskFolderDeleteInput,
  TaskFolderDeletePreviewInput,
  TaskFolderDeletePreviewResult,
  TaskBatchStatusInput,
  TaskEarlyCompletionDisclosure,
  TaskBatchMoveInput,
  TaskBatchReorderInput,
  TaskBatchChainInput,
  TaskBatchDeleteInput,
  TaskBatchResult,
  TaskDeletionResumeInput,
  TaskDeletionResult,
  TaskPatchSchema,
  TaskMcpToolsSchema,
  TaskStatusSchema,
  TaskTypeSchema,
  TaskWritableSchema,
  TASK_AUTOMATION_ADMISSION_SERVICE,
  type TaskAutomationAdmission,
  UpdateTaskFolderSchema,
  type TaskAttention,
  type TaskDispatchSummaryQuery,
  type TaskDto,
  type TaskExecution,
  type TaskOrigin,
  type TaskTargetPreflight,
} from "@huhu/contracts";
import type { Context } from "@huhu/cordis";
import {
  bindCapability,
  defineCapability,
  defineCapabilityDescriptor,
  ExposureStore,
  systemDeletionOptions,
  toolSelection,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { machineId, resolveReadableAsset, VaultFiles, versionOf, type DeviceDispatchBudget } from "@huhu/vault";
import { newId, type TaskRuleDispatch, type TaskScheduleAdmission } from "@huhu/contracts";
import { AgentDispatchTargetInfoSchema, type SpaceStore } from "@huhu/plugin-homecli/engine";
import { agentById, spaceCanLaunch, SpaceSchema } from "@huhu/plugin-homecli/shared";
import { readFileSync, statSync } from "node:fs";
import { z } from "zod";
import { createAgentDispatchExecutor } from "./agent-dispatch-executor.js";
import { registerTaskAutomationPlans } from "./automation-plans.js";
import { TaskAutomationReceiptView, TaskAutomationRuns } from "./automation-runs.js";
import { TaskDispatch, type TaskDispatchExecutor } from "./dispatch.js";
import {
  DispatchInput,
  DispatchLookup,
  DispatchReceipt,
  DispatchStore,
  fingerprint,
  RecentTaskRun,
  RetryDispatch,
  StopLookup,
  StopReceipt,
  TaskDispatchView,
  TaskRunSummary,
} from "./dispatch-store.js";
import { GitHubSources, githubSourceDescriptors } from "./github-sources.js";
import { draftDescriptors, registerLocalDrafts } from "./local-drafts.js";
import {
  TaskNativeReplies,
  TaskReplyInput,
  TaskReplyLookup,
  TaskReplyView,
  TaskSupplementInput,
  TaskSupplementLookup,
  TaskSupplementView,
} from "./native-replies.js";
import { TaskQuestionView, TaskReceiptInbox } from "./receipt-inbox.js";
import { GitHubDeliveries, resultDeliveryDescriptors, TaskMailDeliveries } from "./result-delivery.js";
import { ResponseActor } from "./response-actor.js";
import { agentDispatchBlocker, TasksService } from "./service.js";
import { TaskPicker, taskPickerDescriptor } from "./task-picker.js";

export { TasksService } from "./service.js";
export { taskSyncValidation } from "./task-sync-validation.js";
export type { TaskDispatchExecutor } from "./dispatch.js";
export type { TaskRuleDispatch, TaskScheduleAdmission } from "@huhu/contracts";

/** 其他插件通过 `api.service<TaskQuery>("taskQuery")` 使用。 */
export interface TaskQuery extends TaskDispatchSummaryQuery {
  withGraph<T>(read: () => Promise<T>): Promise<T>;
  listAll(now?: Date): TaskDto[];
  snapshot(taskId: string): TaskDto;
  agentDispatchBlocker: typeof agentDispatchBlocker;
  targetEligibility: TaskTargetPreflight;
  workspaceRevision(spaceId: string): number | undefined;
}

const Id = z.object({ id: z.string() });
const ListInput = z.strictObject({
  category: TaskCategorySchema.default("all"),
  status: z.array(TaskStatusSchema).optional(),
  type: TaskTypeSchema.optional(),
  tags: z.array(z.string()).optional(),
  query: z.string().optional(),
  folderId: TaskFolderIdSchema.nullable().optional(),
  includeDescendants: z.boolean().optional(),
});

const Versioned = Id.extend({ expectedVersion: z.string() });
const graphVersion = z.string();
const taskMutation = {
  plugin: "tasks",
  scope: "write",
  risk: "high",
  exposable: true,
  defaultExposed: false,
  idempotency: "durable",
} as const;
const count = z.int().nonnegative();
const capacity = z.object({ limit: count.nullable(), occupied: count.nullable() });

export const taskToolDescriptors = {
  picker: taskPickerDescriptor,
  ...githubSourceDescriptors,
  ...draftDescriptors,
  ...resultDeliveryDescriptors,
  automationReceipt: defineCapabilityDescriptor({
    name: "tasks.automation.receipt",
    plugin: "tasks",
    scope: "read",
    risk: "normal",
    exposable: false,
    defaultExposed: false,
    title: "任务计划的派遣回执",
    description: "读取同一次发生受理的任务、派遣及原生运行。",
    input: z.strictObject({ operationRef: z.string().min(1).max(256) }),
    output: TaskAutomationReceiptView.nullable(),
  }),
  list: defineCapabilityDescriptor({
    name: "tasks.list",
    plugin: "tasks",
    title: "列出任务",
    description:
      "查询全部（all）、当前可做（next）、自身截止是今天（today）或已完成（completed）的任务。以 null 选择根目录，开启 includeDescendants 时纳入全部分类及原分类已不可用的任务。选择具体分类时可开启 includeDescendants 纳入其子分类。",
    risk: "normal",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: ListInput,
    output: z.array(TaskDtoSchema),
  }),
  dependenciesGraph: defineCapabilityDescriptor({
    name: "tasks.dependencies.graph",
    plugin: "tasks",
    title: "读取任务依赖图",
    description: "读取直接边和图版本。",
    scope: "read",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({}),
    output: z.strictObject({ graphVersion, edges: z.array(z.tuple([z.string(), z.string()])) }),
  }),
  dependenciesReachable: defineCapabilityDescriptor({
    name: "tasks.dependencies.reachable",
    plugin: "tasks",
    title: "查看任务后续",
    description: "读取可达的未完成后续及其解锁原因。",
    scope: "read",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    input: Id,
    output: z.strictObject({ graphVersion, dependents: z.array(TaskReachableDependentSchema) }),
  }),
  dependenciesAdd: defineCapabilityDescriptor({
    name: "tasks.dependencies.add",
    plugin: "tasks",
    title: "添加任务前置",
    description: "按图版本添加一条直接前置关系。",
    scope: "write",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: TaskDependencyEditSchema,
    output: TaskDependencyEditResultSchema,
  }),
  dependenciesRemove: defineCapabilityDescriptor({
    name: "tasks.dependencies.remove",
    plugin: "tasks",
    title: "移除任务前置",
    description: "按图版本移除一条直接前置关系。",
    scope: "write",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: TaskDependencyEditSchema,
    output: TaskDependencyEditResultSchema,
  }),
  foldersList: defineCapabilityDescriptor({
    name: "tasks.folders.list",
    plugin: "tasks",
    title: "列出任务分类",
    description: "读取分类树、路径、顺序、稳定色号和未完成任务计数。",
    risk: "normal",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({}),
    output: TaskFolderTreeSchema,
  }),
  foldersCreate: defineCapabilityDescriptor({
    name: "tasks.folders.create",
    plugin: "tasks",
    title: "新建任务分类",
    description: "在所选父级下新建分类并自动分配稳定色号。",
    risk: "normal",
    scope: "write",
    exposable: false,
    defaultExposed: false,
    idempotency: "durable",
    input: CreateTaskFolderSchema,
    output: TaskFolderWriteResultSchema,
  }),
  foldersUpdate: defineCapabilityDescriptor({
    name: "tasks.folders.update",
    plugin: "tasks",
    title: "编辑任务分类",
    description: "按版本修改分类名称、图标或同级顺序。",
    risk: "normal",
    scope: "write",
    exposable: false,
    defaultExposed: false,
    idempotency: "durable",
    input: UpdateTaskFolderSchema,
    output: TaskFolderWriteResultSchema,
  }),
  foldersMove: defineCapabilityDescriptor({
    name: "tasks.folders.move",
    plugin: "tasks",
    title: "移动任务分类",
    description: "按版本移动分类及其子树。",
    risk: "normal",
    scope: "write",
    exposable: false,
    defaultExposed: false,
    idempotency: "durable",
    input: MoveTaskFolderSchema,
    output: TaskFolderWriteResultSchema,
  }),
  foldersCopy: defineCapabilityDescriptor({
    ...taskMutation,
    exposable: false,
    name: "tasks.folders.copy",
    title: "复制任务分类",
    description: "复制分类、任务普通输入及副本内部的直接依赖。",
    input: TaskFolderCopyInput,
    output: TaskFolderCopyResult,
  }),
  foldersDeletePreview: defineCapabilityDescriptor({
    plugin: "tasks",
    scope: "read",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    name: "tasks.folders.deletePreview",
    title: "预览分类删除影响",
    description: "读取分类、任务版本及跨界依赖。",
    input: TaskFolderDeletePreviewInput,
    output: TaskFolderDeletePreviewResult,
  }),
  foldersDelete: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.folders.delete",
    title: "删除任务分类",
    description: "逐项请求系统删除，按实际结果清理依赖并返回恢复身份。",
    input: TaskFolderDeleteInput,
    output: TaskDeletionResult,
  }),
  batchSetStatus: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.batch.setStatus",
    title: "批量变更任务状态",
    description: "预检逐项版本和提前完成确认后，统一提交完成或重开。",
    input: TaskBatchStatusInput,
    output: TaskBatchResult,
  }),
  batchMove: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.batch.move",
    title: "批量移动任务",
    description: "按版本将任务归入同一分类。",
    input: TaskBatchMoveInput,
    output: TaskBatchResult,
  }),
  batchReorder: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.batch.reorder",
    title: "调整夹内任务顺序",
    description: "校验夹内未完成任务的完整版本集并一次提交手工顺序。",
    input: TaskBatchReorderInput,
    output: TaskBatchResult,
  }),
  batchChain: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.batch.chain",
    title: "按顺序串联任务",
    description: "预检完整依赖图后按选择顺序提交直接前置关系。",
    input: TaskBatchChainInput,
    output: TaskBatchResult,
  }),
  batchDelete: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.batch.delete",
    title: "批量删除任务",
    description: "逐项请求系统删除，按实际移除结果清理依赖。",
    input: TaskBatchDeleteInput,
    output: TaskDeletionResult,
  }),
  deletionList: defineCapabilityDescriptor({
    plugin: "tasks",
    scope: "read",
    risk: "normal",
    exposable: true,
    defaultExposed: false,
    name: "tasks.deletions.list",
    title: "查询任务删除记录",
    description: "查询本调用身份的删除记录及恢复状态。",
    input: z.strictObject({}),
    output: z.array(TaskDeletionResult),
  }),
  deletionResume: defineCapabilityDescriptor({
    ...taskMutation,
    name: "tasks.deletions.resume",
    title: "恢复任务删除",
    description: "继续核实原删除，并按调用方选定版本处理永久删除确认。",
    input: TaskDeletionResumeInput,
    output: TaskDeletionResult,
  }),
  read: defineCapabilityDescriptor({
    name: "tasks.read",
    plugin: "tasks",
    title: "读取任务",
    description: "读取指定任务的当前内容和版本。",
    risk: "normal",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: Id,
    output: TaskDtoSchema,
  }),
  create: defineCapabilityDescriptor({
    name: "tasks.create",
    plugin: "tasks",
    title: "新建任务",
    description: "创建未完成的人工待办，可指定分类和直接前置。外部 Agent 任务通过 tasks.agent.create 创建。",
    risk: "normal",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: TaskWritableSchema,
    output: z.union([TaskDtoSchema, Id]),
  }),
  attention: defineCapabilityDescriptor({
    name: "tasks.attention",
    plugin: "tasks",
    title: "列出待处理任务摘要",
    description: "使用原任务、运行和问题身份汇总工作台需要处理的记录。",
    scope: "read",
    risk: "normal",
    exposable: false,
    defaultExposed: false,
    input: z.strictObject({}),
    output: z.array(TaskAttentionSchema),
  }),
  questionsList: defineCapabilityDescriptor({
    name: "tasks.questions.list",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({ taskId: z.string() }),
    output: z.array(TaskQuestionView.extend({ reply: TaskReplyView.optional() })),
    title: "查看任务请求",
    description: "查询指定任务的原生和普通问题。",
    risk: "normal",
  }),
  reply: defineCapabilityDescriptor({
    name: "tasks.reply",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: TaskReplyInput,
    output: TaskReplyView,
    title: "回答任务请求",
    description: "向原任务的原会话提交回答。",
    risk: "high",
  }),
  replyRead: defineCapabilityDescriptor({
    name: "tasks.reply.read",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: TaskReplyLookup,
    output: TaskReplyView,
    title: "查看任务回答",
    description: "按原任务、运行、请求与回答标识查询状态。",
    risk: "normal",
  }),
  supplement: defineCapabilityDescriptor({
    name: "tasks.supplement",
    plugin: "tasks",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: TaskSupplementInput,
    output: TaskSupplementView,
    title: "发送任务补充",
    description: "向已绑定的原任务会话受理一条补充输入。",
    risk: "high",
  }),
  supplementRead: defineCapabilityDescriptor({
    name: "tasks.supplement.read",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: TaskSupplementLookup,
    output: TaskSupplementView,
    title: "查看任务补充",
    description: "按原运行、会话及补充标识查询状态。",
    risk: "high",
  }),
  dispatch: defineCapabilityDescriptor({
    name: "tasks.dispatch",
    plugin: "tasks",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: DispatchInput,
    output: DispatchReceipt,
    title: "派遣任务",
    description: "按任务输入版本受理一次 Agent 派遣。",
    risk: "high",
  }),
  dispatchRead: defineCapabilityDescriptor({
    name: "tasks.dispatch.read",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: DispatchLookup,
    output: DispatchReceipt,
    title: "查看派遣回执",
    description: "按任务与派遣标识读取派遣状态。",
    risk: "normal",
  }),
  dispatchDirectory: defineCapabilityDescriptor({
    name: "tasks.dispatch.directory",
    plugin: "tasks",
    scope: "read",
    exposable: false,
    defaultExposed: false,
    desktopOnly: true,
    risk: "normal",
    title: "核对任务工作目录",
    description: "核对本机临时目录，保存任务时才登记授权。",
    input: z.union([
      z.strictObject({ root: z.string().min(1), taskId: Id.shape.id.optional() }),
      z.strictObject({ spaceId: z.string().min(1), taskId: Id.shape.id.optional() }),
    ]),
    output: SpaceSchema,
  }),
  dispatchTargets: defineCapabilityDescriptor({
    name: "tasks.dispatch.targets",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({
      spaceId: z.string().min(1),
      profile: TaskExecutionProfileSchema.optional(),
      taskId: Id.shape.id.optional(),
      provider: z.string().optional(),
      model: z.string().min(1).optional(),
      effort: z.string().min(1).optional(),
      fast: z.boolean().optional(),
      mode: z.enum(["new", "existing", "resume"]).optional(),
    }),
    output: z.array(
      AgentDispatchTargetInfoSchema.pick({
        mode: true,
        provider: true,
        sessionId: true,
        nativeSessionId: true,
        history: true,
        historyTitle: true,
        available: true,
        reason: true,
        profile: true,
        capabilities: true,
      }),
    ),
    title: "查看派遣目标",
    description: "查看指定 Space 可选的 Agent 与会话目标。",
    risk: "normal",
  }),
  mcpAuthorize: defineCapabilityDescriptor({
    name: "tasks.mcp.authorize",
    plugin: "tasks",
    scope: "write",
    exposable: false,
    defaultExposed: false,
    risk: "high",
    title: "设置任务 MCP 授权",
    desktopOnly: true,
    description: "替换当前任务的工具授权，空列表撤销授权。",
    input: Versioned.extend({ tools: TaskMcpToolsSchema }),
    output: TaskDtoSchema,
  }),
  dispatchResources: defineCapabilityDescriptor({
    name: "tasks.dispatch.resources",
    plugin: "tasks",
    scope: "read",
    exposable: false,
    defaultExposed: false,
    risk: "normal",
    title: "查看派遣资源",
    description: "读取本 Vault 的派遣积压和本机已配置的执行、保留进程名额。",
    input: z.strictObject({}),
    output: z.object({
      vault: z.object({
        pending: count,
        active: count,
        waitingNative: count,
        unknown: count,
        retained: count.nullable(),
        oldestPendingAt: z.iso.datetime().nullable(),
        oldestNativeWaitAt: z.iso.datetime().nullable(),
        oldestUnknownAt: z.iso.datetime().nullable(),
      }),
      device: z.object({ active: capacity, retained: capacity }),
    }),
  }),
  dispatchList: defineCapabilityDescriptor({
    name: "tasks.dispatch.list",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({ taskId: z.string() }),
    output: z.array(TaskDispatchView),
    title: "列出任务派遣",
    description: "读取指定任务的派遣记录。",
    risk: "normal",
  }),
  dispatchSummaries: defineCapabilityDescriptor({
    name: "tasks.dispatch.summaries",
    plugin: "tasks",
    scope: "read",
    exposable: false,
    defaultExposed: false,
    input: z.strictObject({ inputs: z.array(TaskDispatchKeySchema) }),
    output: z.array(TaskDispatchSummarySchema),
    title: "查看任务派遣摘要",
    description: "按任务输入批量读取派遣和占用状态。",
    risk: "normal",
  }),
  dispatchRetry: defineCapabilityDescriptor({
    name: "tasks.dispatch.retry",
    plugin: "tasks",
    scope: "execute",
    exposable: false,
    defaultExposed: false,
    idempotency: "handler",
    input: RetryDispatch,
    output: DispatchReceipt,
    title: "重试原任务输入",
    description: "以原运行的已保存快照重做证实已结束的失败执行。",
    risk: "high",
  }),
  dispatchRecent: defineCapabilityDescriptor({
    name: "tasks.dispatch.recent",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: z.strictObject({ limit: z.int().min(1).max(200).default(200) }),
    output: z.array(RecentTaskRun),
    title: "查看最近派遣",
    description: "读取当前 Vault 可见的最近任务运行。",
    risk: "normal",
  }),
  dispatchCancel: defineCapabilityDescriptor({
    name: "tasks.dispatch.cancel",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: DispatchLookup,
    output: DispatchReceipt,
    title: "取消排队派遣",
    description: "取消指定任务尚可取消的派遣。",
    risk: "high",
  }),
  dispatchStop: defineCapabilityDescriptor({
    name: "tasks.dispatch.stop",
    plugin: "tasks",
    scope: "execute",
    exposable: true,
    defaultExposed: false,
    idempotency: "handler",
    input: StopLookup,
    output: StopReceipt,
    title: "停止任务运行",
    description: "向原运行所属的受控会话提交停止意图。",
    risk: "high",
  }),
  dispatchStopRead: defineCapabilityDescriptor({
    name: "tasks.dispatch.stop.read",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: StopLookup,
    output: StopReceipt,
    title: "查看停止回执",
    description: "按原运行与停止标识读取停止状态。",
    risk: "normal",
  }),
  agentCreate: defineCapabilityDescriptor({
    name: "tasks.agent.create",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: TaskWritableSchema.extend({ type: z.literal("agent").default("agent"), execution: TaskExecutionSchema }),
    output: TaskDtoSchema,
    title: "新建 Agent 任务",
    description: "在当前 Vault 新建具备执行目标的 Agent 任务。",
    risk: "high",
  }),
  update: defineCapabilityDescriptor({
    name: "tasks.update",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: Versioned.extend({
      patch: TaskPatchSchema,
      baseInputHash: z.string().optional(),
      baseEditHash: z.string().optional(),
    }).strict(),
    output: TaskDtoSchema,
    title: "更新任务",
    description: "按任务版本更新任务字段。",
    risk: "high",
  }),
  duplicate: defineCapabilityDescriptor({
    name: "tasks.duplicate",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    input: Id,
    output: TaskDtoSchema,
    title: "复制任务",
    description: "从现有任务新建一份副本。",
    risk: "high",
  }),
  delete: defineCapabilityDescriptor({
    name: "tasks.delete",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    input: Id.extend({
      expectedVersion: z.string().optional(),
      confirmation: PermanentDeletionConfirmation.optional(),
    }),
    output: SystemDeletionResult,
    title: "删除任务",
    description: "将任务移到系统回收站，系统拒收时返回永久删除确认。",
    risk: "high",
  }),
  setStatus: defineCapabilityDescriptor({
    name: "tasks.setStatus",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    idempotency: "durable",
    input: Versioned.extend({
      status: TaskStatusSchema,
      confirmEarlyCompletion: TaskEarlyCompletionDisclosure.shape.reasons.optional(),
    }).strict(),
    output: TaskDtoSchema,
    title: "变更任务状态",
    description:
      "按版本完成或重开任务。提前完成须经用户确认后将当时完整的 waitingReasons 原文数组（含 ID）传入 confirmEarlyCompletion，原因变化须重新确认。",
    risk: "high",
  }),
  commentsAdd: defineCapabilityDescriptor({
    name: "tasks.comments.add",
    plugin: "tasks",
    scope: "write",
    exposable: true,
    defaultExposed: false,
    input: z.object({
      taskId: z.string(),
      /** 内置插件按事件派生，保证幂等；桌面与外部调用方不传，由网关生成。 */
      id: z.string().optional(),
      body: z.string().min(1).max(20_000),
      /** 只有内置插件调用时才采信 source（agent / system）；其他调用方一律由网关按 caller 决定。 */
      source: z.enum(["agent", "system"]).optional(),
      author: z.string().optional(),
      run: z.string().optional(),
      ask: z.string().optional(),
      session: z.string().optional(),
      event: z.string().optional(),
    }),
    output: z.object({ comment: TaskCommentSchema, added: z.boolean() }),
    title: "添加任务评论",
    description: "向指定任务添加评论。",
    risk: "high",
  }),
  runs: defineCapabilityDescriptor({
    name: "tasks.runs",
    plugin: "tasks",
    scope: "read",
    exposable: true,
    defaultExposed: false,
    input: Id,
    output: z.array(TaskRunSummary),
    title: "查看任务运行",
    description: "读取指定任务的运行摘要。",
    risk: "normal",
  }),
};

/** 创建来源由受信的调用身份与传输会话决定。 */
export function originOf(caller: string, session?: CapabilityContext["session"]): TaskOrigin {
  if (isWorkbenchCaller(caller)) return { kind: "desktop" };
  if (caller.startsWith("plugin:")) {
    const id = caller.slice("plugin:".length);
    if (id === "automations") return { kind: "automation" };
    if (id === "homecli") return { kind: "session" };
    return { kind: "plugin", id };
  }
  return { kind: "external", caller: session ? "mcp" : caller };
}

const isExternalTool = (caller: string) => caller === "cli" || caller === "mcp" || caller === "http";
const isTaskToolCaller = (caller: string) => isWorkbenchCaller(caller) || isExternalTool(caller);

function toolOwner({ caller, subject }: CapabilityContext, desktopOnly = false): string | undefined {
  if (desktopOnly ? caller === "desktop" : isWorkbenchCaller(caller)) return undefined;
  if (!isExternalTool(caller) || !subject) throw errors.permissionDenied("需要已认证的任务工具调用者");
  return fingerprint([caller, subject]);
}

function responseActor(context: CapabilityContext): ResponseActor {
  return ResponseActor.parse({
    caller: context.caller,
    subject: context.subject ?? context.caller,
    owner: toolOwner(context),
  });
}
function agentWriteResult(caller: string, task: TaskDto, includesAgentInput = task.type === "agent"): TaskDto {
  if (!isExternalTool(caller) || !includesAgentInput) return task;
  return { ...task, body: "", comments: [], references: [] };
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
  const validateWorkspaceWriteSelection = (
    c: CapabilityContext,
    execution: TaskExecution | null | undefined,
    previous?: TaskExecution | null,
  ) => {
    if (execution?.profile === "workspace-write") {
      if (execution.provider !== "codex" || (execution.target && execution.target.mode !== "new"))
        throw errors.invalidInput("工作区写入只支持受控 Codex 新会话");
      if (c.caller !== "desktop" && JSON.stringify(execution) !== JSON.stringify(previous))
        throw errors.permissionDenied("需要在本机桌面选择工作区写入 profile");
    }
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

  api.defineCapability(
    bindCapability(taskToolDescriptors.list, (_c, i) =>
      svc.list({
        category: i.category,
        ...(i.status ? { status: i.status } : {}),
        ...(i.type ? { type: i.type } : {}),
        ...(i.tags ? { tags: i.tags } : {}),
        ...(i.query ? { query: i.query } : {}),
        folderId: i.folderId,
        includeDescendants: i.includeDescendants,
      }),
    ),
  );
  const picker = new TaskPicker(() => svc.dependencies.listEntities(), {
    vaultId: api.vault.vaultId,
    root: api.vault.files.root,
    readOnly: api.vault.files.readOnly,
  });
  api.defineCapability(bindCapability(taskToolDescriptors.picker, (caller, input) => picker.page(caller, input)));
  api.defineCapability(bindCapability(taskToolDescriptors.foldersList, () => svc.folderTree()));
  const fence = (context: CapabilityContext) => () => {
    context.signal.throwIfAborted();
    context.assertCapabilityCurrent?.();
  };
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
  const deletionOptions = (context: CapabilityContext) =>
    systemDeletionOptions(context, taskToolDescriptors.delete.name, {});
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersCopy, (c, input) => {
      if (!isWorkbenchCaller(c.caller)) throw errors.permissionDenied("复制任务分类");
      return svc.batch.copy(
        input,
        originOf(c.caller),
        (execution) => validateWorkspaceWriteSelection(c, execution),
        fence(c),
      );
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersDeletePreview, (c, { folderId }) =>
      svc.removal.preview(folderId, undefined, undefined, c.signal),
    ),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersDelete, (c, input) => svc.removal.folder(input, deletionOptions(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchSetStatus, (c, input) => svc.batch.setStatus(input, fence(c))),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.batchMove, (c, input) => svc.batch.move(input, fence(c))));
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchReorder, (c, input) => svc.batch.reorder(input, fence(c))),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.batchChain, (c, input) => svc.batch.chain(input, fence(c))));
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchDelete, (c, input) => svc.removal.batch(input, deletionOptions(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.deletionList, (c) => svc.removal.list(deletionOptions(c).owner)),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.deletionResume, (c, input) =>
      svc.removal.resume(input, deletionOptions(c), (kind) => {
        if (isWorkbenchCaller(c.caller)) return;
        const cap =
          kind === "folder"
            ? taskToolDescriptors.foldersDelete.name
            : kind === "batch"
              ? taskToolDescriptors.batchDelete.name
              : taskToolDescriptors.delete.name;
        const access = new ExposureStore(api.vault.files).snapshot();
        if (toolSelection(access, cap) !== true) throw errors.capabilityNotExposed(cap);
      }),
    ),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.dependenciesGraph, () => svc.dependencyGraph()));
  api.defineCapability(bindCapability(taskToolDescriptors.dependenciesReachable, (_c, i) => svc.reachable(i.id)));
  api.defineCapability(
    bindCapability(taskToolDescriptors.dependenciesAdd, (c, i) => svc.editDependency(i, "add", fence(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dependenciesRemove, (c, i) => svc.editDependency(i, "remove", fence(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersCreate, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("新建任务分类");
      return svc.folders.create(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersUpdate, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("编辑任务分类");
      return svc.folders.update(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersMove, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("移动任务分类");
      return svc.folders.move(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.read, (_c, i) => svc.read(i.id)));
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
  api.useService<import("@huhu/contracts").ActivityObservationRegistration>(
    "automations.activityPlans",
    (registration) =>
      api.useService<import("@huhu/contracts").AutomationPlanHost>("automations.host", (host) =>
        registration.register(host, {
          kind: "task",
          owns: (id) => {
            try {
              return svc.read(id).id === id;
            } catch (error) {
              if (error instanceof HuhuError && error.code === "NOT_FOUND") return false;
              throw error;
            }
          },
          async read(id, condition, signal) {
            signal.throwIfAborted();
            const fact = await dispatch.activity(svc.read(id));
            if (condition === "change" || condition === "open" || condition === "completed") return fact.status;
            const state = fact.execution.state;
            return state === "none"
              ? "unknown"
              : state === "completed"
                ? "succeeded"
                : state === "waiting-input"
                  ? "waiting_input"
                  : state;
          },
        }),
      ),
  );
  api.provide("taskObservation", {
    comment(taskId: string, id: string, body: string) {
      return svc.addComment(taskId, { id, at: now().toISOString(), source: "system", event: "observation", body });
    },
  });
  api.provide("taskActivity", {
    async readTaskActivity(taskId: string, signal: AbortSignal) {
      signal.throwIfAborted();
      try {
        return dispatch.activity(svc.read(taskId));
      } catch (error) {
        if (error instanceof HuhuError && error.code === "NOT_FOUND") return null;
        throw error;
      }
    },
  });
  api.provide("taskRunAttention", {
    read: (refs) => dispatch.runAttention(refs),
  } satisfies import("@huhu/contracts").TaskRunAttentionQuery);
}
