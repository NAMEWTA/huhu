import { z } from "zod";
import { DateOnly, IsoTime, dateLike } from "./common.js";
import { TaskMcpAuthorizationSchema } from "../mcp-routing.js";
import { TaskFolderIdSchema, TaskOrderSchema } from "../task-folder.js";
import { TaskPrerequisiteIdsSchema } from "../task-dependencies.js";
import { normalizeTags } from "../tags.js";

export const TASK_SCHEMA_VERSION = 3;

export const TaskTypeSchema = z.enum(["human", "agent"]);
export const TaskStatusSchema = z.enum(["open", "completed"]);
export type TaskType = z.infer<typeof TaskTypeSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskAvailableAtSchema = IsoTime;

export function isTaskAvailable(availableAt: string | null | undefined, now: Date): boolean {
  return availableAt == null || Date.parse(availableAt) <= now.getTime();
}

export const TaskHistorySelectionSchema = z.strictObject({
  historyId: z.string().regex(/^[a-f0-9]{64}$/),
  historyRevision: z.string().regex(/^[a-f0-9]{64}$/),
  machineId: z.string().trim().min(1).max(256),
  spaceId: z.string().trim().min(1).max(256),
  spaceRevision: z.number().int().positive(),
});
export type TaskHistorySelection = z.infer<typeof TaskHistorySelectionSchema>;
export const TaskExecutionProfileSchema = z.enum(["read-only", "workspace-write"]);
export type TaskExecutionProfile = z.infer<typeof TaskExecutionProfileSchema>;

/** agent 任务的执行配置；没有 `kind`，类型只看任务的 `type`。 */
export const TaskExecutionSchema = z.object({
  spaceId: z.string().nullable().default(null),
  provider: z.string().nullable().default(null),
  model: z.string().nullable().default(null),
  effort: z.string().nullable().default(null),
  fast: z.boolean().default(false),
  profile: TaskExecutionProfileSchema.optional(),
  /** 旧文件缺省为 new。其他目标显式保存各自的会话标识，派遣时核验资格。 */
  target: z
    .discriminatedUnion("mode", [
      z.strictObject({ mode: z.literal("new") }),
      z.strictObject({ mode: z.literal("existing"), sessionId: z.string().trim().min(1) }),
      z.strictObject({
        mode: z.literal("resume"),
        nativeSessionId: z.string().trim().min(1).max(256),
        history: TaskHistorySelectionSchema.optional(),
      }),
    ])
    .optional(),
});
export type TaskExecution = z.infer<typeof TaskExecutionSchema>;

/** 创建来源：种类由网关根据受信的 caller 推导，明细 ID 取自内置插件调用时的 onBehalfOf，创建后不可修改。 */
export const TaskOriginSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("desktop") }),
  z.object({ kind: z.literal("automation"), ruleId: z.string().optional(), activationId: z.string().optional() }),
  z.object({ kind: z.literal("session"), sessionId: z.string().optional() }),
  z.object({ kind: z.literal("plugin"), id: z.string() }),
  z.object({
    kind: z.literal("external"),
    caller: z.string(),
    github: z
      .object({
        sourceId: z.uuidv4(),
        repositoryId: z.int().positive(),
        issueId: z.int().positive(),
        eventId: z.string(),
      })
      .optional(),
  }),
]);
export type TaskOrigin = z.infer<typeof TaskOriginSchema>;

export const taskCompletionMatches = ({ status, completedAt }: { status: TaskStatus; completedAt: string | null }) =>
  (status === "completed") === (completedAt !== null);
export const taskCompletionIssue = {
  path: ["completedAt"],
  message: "已完成的任务必须有完成时间，未完成的任务完成时间必须为 null",
};

const TaskHeaderSchema = z.object({
  kind: z.literal("task"),
  id: z.string().min(1),
  schema: z.literal(TASK_SCHEMA_VERSION, { message: "任务文件需要 schema 3" }),
});

export const TaskFrontmatterSchema = z
  .looseObject({
    huhu: TaskHeaderSchema,
    title: z.string().min(1).max(200),
    /** 没有默认值：缺失即文件错误。 */
    type: TaskTypeSchema,
    status: TaskStatusSchema,
    completedAt: IsoTime.nullable(),
    tags: z.preprocess(normalizeTags, z.array(z.string())).default([]),
    // Validate the original strings. YAML timestamp tags can normalize an impossible date before validation.
    due: DateOnly.nullable().default(null),
    availableAt: TaskAvailableAtSchema.nullable().default(null),
    folderId: TaskFolderIdSchema.nullable().default(null),
    order: TaskOrderSchema.default(0),
    prerequisiteIds: TaskPrerequisiteIdsSchema.default([]),
    origin: TaskOriginSchema,
    execution: TaskExecutionSchema.nullable().default(null),
    mcpAuthorization: TaskMcpAuthorizationSchema.nullable().optional(),
    inputRevision: z.number().int().min(1).default(1),
    createdAt: dateLike(IsoTime),
    updatedAt: dateLike(IsoTime),
  })
  .refine(taskCompletionMatches, taskCompletionIssue)
  .refine((data) => !Object.hasOwn(data, "startAt"), { path: ["startAt"], message: "任务文件包含已移除的时间字段" })
  .refine((data) => !Object.hasOwn(data, "project"), {
    path: ["project"],
    message: "任务文件包含已移除的分类字段 project",
  })
  .refine((data) => !Object.hasOwn(data, "reminders"), {
    path: ["reminders"],
    message: "任务文件包含已移除的提醒字段 reminders",
  });
export type TaskFrontmatter = z.infer<typeof TaskFrontmatterSchema>;

export const TaskAttentionSchema = z.object({
  taskId: z.string(),
  title: z.string(),
  state: z.enum(["pending", "blocked", "awaiting", "answer-unconfirmed", "answer-failed", "run-unknown", "run-failed"]),
  runId: z.string().optional(),
  questionId: z.string().optional(),
});
export type TaskAttention = z.infer<typeof TaskAttentionSchema>;
