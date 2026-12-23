import { z } from "zod";
import { TaskStatusSchema } from "./kinds/task.js";
import { PermanentDeletionConfirmation, SystemDeletionResult } from "./system-deletion.js";
import { TaskFolderIdSchema, TaskFolderNameSchema } from "./task-folder.js";

export { createTaskReminderWrite, futureReminderTime, uncertainPlanWriteOutcome } from "./task-reminder-write.js";

const Id = z.string().min(1).max(256);
const TreeVersion = z.string().nullable();
const ExpectedGraph = { expectedGraphVersion: z.string().min(1).optional() };
const taskVersions = z
  .array(z.strictObject({ id: Id, expectedVersion: z.string().min(1) }))
  .refine((items) => new Set(items.map(({ id }) => id)).size === items.length, "同一任务只能选择一次");
const tasks = taskVersions.min(1).max(1_000);
const batch = { tasks, ...ExpectedGraph };
const confirmations = z
  .array(z.strictObject({ id: Id, confirmation: PermanentDeletionConfirmation }))
  .max(1_000)
  .optional();
export const TaskFolderCopyInput = z.strictObject({
  folderId: TaskFolderIdSchema,
  parentId: TaskFolderIdSchema.nullable().optional(),
  name: TaskFolderNameSchema.optional(),
  expectedTreeVersion: TreeVersion.optional(),
});
export const TaskFolderCopyResult = z.strictObject({
  folderId: Id,
  name: TaskFolderNameSchema,
  treeVersion: z.string(),
  folderCount: z.int(),
  taskCount: z.int(),
});
export const TaskFolderDeletePreviewInput = z.strictObject({ folderId: TaskFolderIdSchema });
export const TaskFolderDeletePreviewResult = z.strictObject({
  folderIds: z.array(Id),
  tasks: z.array(z.strictObject({ id: Id, expectedVersion: z.string(), path: z.string(), title: z.string() })),
  crossingEdges: z.array(z.tuple([Id, Id])),
  folderCount: z.int(),
  taskCount: z.int(),
  crossingEdgeCount: z.int(),
  treeVersion: TreeVersion,
  graphVersion: z.string(),
});
export const TaskFolderDeleteInput = TaskFolderDeletePreviewInput.extend({
  expectedTreeVersion: TreeVersion,
  expectedGraphVersion: z.string().min(1),
  tasks: taskVersions,
  confirmations,
});
export const TaskEarlyCompletionDisclosure = z.strictObject({ id: Id, reasons: z.array(z.string().min(1)).min(1) });
export const TaskBatchStatusInput = z.strictObject({
  ...batch,
  status: TaskStatusSchema,
  confirmedEarlyTasks: z
    .array(TaskEarlyCompletionDisclosure)
    .max(1_000)
    .refine((items) => new Set(items.map(({ id }) => id)).size === items.length, "同一任务只能确认一次")
    .optional(),
});
export const TaskBatchReorderInput = z.strictObject({
  folderId: TaskFolderIdSchema.nullable(),
  tasks: taskVersions.min(1).max(10_000),
  movedId: Id,
});
export const TaskBatchMoveInput = z.strictObject({ ...batch, folderId: TaskFolderIdSchema.nullable() });
export const TaskBatchChainInput = z.strictObject({
  ...batch,
  tasks: tasks.refine((rows) => rows.length >= 2, "至少选择两个任务"),
});
export const TaskBatchDeleteInput = z.strictObject({ ...batch, confirmations });
export const TaskBatchResult = z.strictObject({ graphVersion: z.string(), changedIds: z.array(Id) });

export const TaskDeletionResumeInput = z.strictObject({
  operationId: z.uuid(),
  confirmations,
  verifiedRemovedIds: z.array(Id).max(1_000).optional(),
});
export const TaskDeletionOutcome = z.union([
  SystemDeletionResult,
  z.strictObject({ status: z.literal("removed"), path: z.string(), disposition: z.literal("verified") }),
  z.strictObject({ status: z.enum(["conflict", "uncertain", "pending"]), path: z.string(), reason: z.string() }),
]);
export const TaskDeletionResult = z.strictObject({
  operationId: z.uuid(),
  folderId: TaskFolderIdSchema.nullable(),
  foldersRemoved: z.array(Id),
  state: z.enum(["complete", "partial", "needs_attention"]),
  recoveryProblem: z.string().optional(),
  folderConflictReason: z.string().optional(),
  items: z.array(z.strictObject({ id: Id, result: TaskDeletionOutcome })),
  graphVersion: z.string(),
  treeVersion: TreeVersion,
});
