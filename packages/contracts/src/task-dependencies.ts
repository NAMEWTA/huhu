import { z } from "zod";
import { DateOnly, IsoTime } from "./kinds/common.js";

export const TaskPrerequisiteIdsSchema = z.array(z.string().min(1)).transform((ids) => [...new Set(ids)].sort());
export const TaskStartAtSchema = IsoTime;
export const TaskReadinessSchema = z.enum(["ready", "waiting", "completed", "broken"]);
export const TaskNextGroupSchema = z.enum(["overdue", "today", "week", "later", "none"]);
export type TaskNextGroup = z.infer<typeof TaskNextGroupSchema>;

export const TaskDependencyProjectionSchema = z.object({
  dependentIds: z.array(z.string()),
  readiness: TaskReadinessSchema,
  waitingReasons: z.array(z.string()),
  dependencyProblems: z.array(z.string()),
  effectiveDue: DateOnly.nullable(),
  effectiveDueSourceId: z.string().nullable(),
  unlocksCount: z.int().nonnegative(),
  chainProgress: z.object({ depth: z.int().positive(), total: z.int().positive(), ratio: z.number().min(0).max(1) }).nullable(),
  nextGroup: TaskNextGroupSchema.nullable(),
});
export type TaskDependencyProjection = z.infer<typeof TaskDependencyProjectionSchema>;

export const TaskDependencyEditSchema = z.strictObject({
  beforeId: z.string().min(1),
  afterId: z.string().min(1),
  expectedGraphVersion: z.string().min(1),
});
export const TaskDependencyEditResultSchema = z.strictObject({ graphVersion: z.string(), changed: z.boolean() });
export const TaskReachableDependentSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  unlocksOnCompletion: z.boolean(),
  reasons: z.array(z.string()),
});
export type TaskReachableDependent = z.infer<typeof TaskReachableDependentSchema>;

export function taskReadinessBlocker(task: Pick<TaskDependencyProjection, "readiness" | "waitingReasons" | "dependencyProblems">): string | undefined {
  if (task.readiness === "ready") return;
  if (task.readiness === "completed") return "任务已完成";
  return [...task.dependencyProblems, ...task.waitingReasons].join("；") || "任务当前不可做";
}
