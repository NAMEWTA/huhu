import { z } from "zod";
import { DateOnly, IsoTime } from "../kinds/common.js";
import {
  TaskAvailableAtSchema,
  taskCompletionIssue,
  taskCompletionMatches,
  TaskExecutionSchema,
  TaskOriginSchema,
  TaskStatusSchema,
  TaskTypeSchema,
} from "../kinds/task.js";
import { TaskMcpAuthorizationSchema } from "../mcp-routing.js";
import { TaskFolderIdSchema, TaskOrderSchema } from "../task-folder.js";
import { TaskDependencyProjectionSchema, TaskPrerequisiteIdsSchema } from "../task-dependencies.js";
import { normalizeTags } from "../tags.js";

export const TaskCategorySchema = z.enum(["all", "next", "today", "completed"]);
export type TaskCategory = z.infer<typeof TaskCategorySchema>;

export const CommentSourceSchema = z.enum(["human", "agent", "system", "external"]);
export const TaskCommentSchema = z.object({
  id: z.string(),
  at: z.string(),
  source: CommentSourceSchema,
  author: z.string().optional(),
  run: z.string().optional(),
  ask: z.string().optional(),
  session: z.string().optional(),
  event: z.string().optional(),
  body: z.string(),
});
export type TaskComment = z.infer<typeof TaskCommentSchema>;

/** 从 `<task>` 与评论里解析出的 `[[路径]]` 引用（只读派生值）。 */
export const TaskReferenceSchema = z.object({
  /** 双链里写的路径，文件夹以 / 结尾。 */
  path: z.string(),
  kind: z.enum(["file", "folder"]),
  exists: z.boolean(),
  /** 出现位置：任务内容或评论 id。 */
  from: z.string(),
});
export type TaskReference = z.infer<typeof TaskReferenceSchema>;

export const TaskDtoSchema = z
  .strictObject({
    ...TaskDependencyProjectionSchema.shape,
    id: z.string(),
    path: z.string(),
    version: z.string(),
    title: z.string(),
    /** `<task>` 区段的内容（不含标签本身）。 */
    body: z.string(),
    type: TaskTypeSchema,
    status: TaskStatusSchema,
    completedAt: IsoTime.nullable(),
    tags: z.array(z.string()),
    due: DateOnly.nullable(),
    availableAt: TaskAvailableAtSchema.nullable().optional(),
    folderId: TaskFolderIdSchema.nullable(),
    order: TaskOrderSchema,
    folderPath: z.array(z.string()),
    folderProblem: z.string().nullable(),
    prerequisiteIds: z.array(z.string()),
    graphVersion: z.string(),
    recoveryProblem: z.string().optional(),
    origin: TaskOriginSchema,
    execution: TaskExecutionSchema.nullable(),
    mcpAuthorization: TaskMcpAuthorizationSchema.optional(),
    inputRevision: z.number().int(),
    inputHash: z.string(),
    /** 任务编辑快照的哈希，涵盖 tasks.update 的所有可写字段。 */
    editHash: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
    readOnly: z.boolean(),
    comments: z.array(TaskCommentSchema),
    references: z.array(TaskReferenceSchema),
    /** 文件级问题（结构标签缺失 / 重复 / 未闭合等）：非空时任务不可派发。 */
    problems: z.array(z.string()),
    /** 任务自身原因导致的不可派发原因；环境类原因（Space、CLI）由 automations.plans.preview 给出。 */
    dispatchBlockers: z.array(z.string()),
  })
  .refine(taskCompletionMatches, taskCompletionIssue);
export type TaskDto = z.infer<typeof TaskDtoSchema>;

/** Workbench task selector: only display identity, never task body/history. */
export const TaskChoiceSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  status: TaskStatusSchema,
  readOnly: z.boolean(),
});
export type TaskChoice = z.infer<typeof TaskChoiceSchema>;
export const TaskPickerInputSchema = z.strictObject({
  query: z.string().max(256),
  limit: z.int().min(1).max(50),
  cursor: z.string().max(4096).optional(),
  reminderOnly: z.boolean().optional(),
});
export const TaskPickerPageSchema = z.strictObject({
  choices: z.array(TaskChoiceSchema).max(50),
  nextCursor: z.string().nullable(),
});
export type TaskPickerPage = z.infer<typeof TaskPickerPageSchema>;

/** 创建和编辑可写字段。完成态由 tasks.setStatus 写入，来源由网关写入。 */
const TaskFields = z.strictObject({
  title: z.string().min(1).max(200),
  type: TaskTypeSchema,
  // 禁止 UTF-8 写盘时会被替换的孤立代理项，确保入参 JSON Schema 也有同一约束。
  body: z.string().regex(/^(?:[^\uD800-\uDFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF])*$/, "正文包含不成对的 UTF-16 代理项"),
  tags: z.array(z.string()).transform((t) => normalizeTags(t)),
  due: DateOnly.nullable(),
  availableAt: TaskAvailableAtSchema.nullable().optional(),
  folderId: TaskFolderIdSchema.nullable(),
  order: TaskOrderSchema.optional(),
  execution: TaskExecutionSchema.nullable(),
});

export const TaskWritableSchema = TaskFields.extend({
  type: TaskFields.shape.type.default("human"),
  body: TaskFields.shape.body.default(""),
  tags: TaskFields.shape.tags.default([]),
  due: TaskFields.shape.due.default(null),
  folderId: TaskFields.shape.folderId.default(null),
  prerequisiteIds: TaskPrerequisiteIdsSchema.default([]),
  execution: TaskFields.shape.execution.default(null),
});
export type TaskWritable = z.infer<typeof TaskWritableSchema>;

export const TaskPatchSchema = TaskFields.partial();
export type TaskPatch = z.infer<typeof TaskPatchSchema>;
