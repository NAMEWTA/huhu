import type {
  ActionPreflightResult,
  WorkbenchPreviewAccess,
  AutomationActionReceipt,
  AutomationInspectResult,
  Occurrence,
} from "./automation-plan-model.js";
import { TaskAvailableAtSchema } from "./kinds/task.js";
import type { TaskDispatchInputSchema } from "./task-dispatch.js";
import { z } from "zod";

export const TASK_AUTOMATION_ACTIONS = {
  scan: "tasks.dispatch.scan",
  template: "tasks.dispatch.template",
  reminder: "tasks.todo.remind",
  followUp: "tasks.followup.dispatch",
} as const;
export const DEFAULT_TASK_AUTOMATION_DEFINITION = "tasks.default-scan";
export const TASK_AUTOMATION_SELECTION_SERVICE = "automations.taskSelection";
export const TASK_AUTOMATION_NOTIFICATION_SERVICE = "automations.taskNotifications";
export const TASK_AUTOMATION_ADMISSION_SERVICE = "automations.taskPlanAdmission";

const TaskDispatchWindowSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.enum(["today", "week", "month", "next-seven-days"]) }),
    z.strictObject({ kind: z.literal("custom"), start: TaskAvailableAtSchema, end: TaskAvailableAtSchema }),
  ])
  .refine(
    (window) => window.kind !== "custom" || Date.parse(window.start) < Date.parse(window.end),
    "派遣窗口的结束时刻必须晚于开始时刻",
  );
export type TaskDispatchWindow = z.infer<typeof TaskDispatchWindowSchema>;

export const TaskAutomationScanInputSchema = z.object({
  source: z.literal("tasks"),
  tags: z.array(z.string()).default([]),
  maxConcurrent: z.number().int().min(1).max(4).default(1),
  window: TaskDispatchWindowSchema.nullable().optional(),
  includeOverdue: z.boolean().optional(),
  includeUnscheduled: z.boolean().optional(),
});
export type TaskAutomationScanInput = z.infer<typeof TaskAutomationScanInputSchema>;
type TaskDispatchIdentity = Omit<z.infer<typeof TaskDispatchInputSchema>, "dispatchId">;
export interface TaskAutomationSelectionService {
  refresh(): Promise<void>;
  preview(
    input: TaskAutomationScanInput,
    instructions: string,
    signal: AbortSignal,
    access?: WorkbenchPreviewAccess,
  ): Promise<ActionPreflightResult>;
  scan(
    input: TaskAutomationScanInput,
    instructions: string,
    signal: AbortSignal,
  ): Promise<{
    available: boolean;
    candidates: TaskDispatchIdentity[];
    skipped: Array<{ taskId: string; reason: string }>;
  }>;
  templateIssue(spaceId: string, provider: string, body: string): string | undefined;
}

export interface TaskAutomationNotificationService {
  send(
    occurrence: Occurrence,
    task: { id: string; title: string },
    assertAdmissible: () => void,
  ): Promise<AutomationActionReceipt>;
  inspect(operationRef: string): AutomationInspectResult;
}

export type TaskAutomationAdmission = (occurrenceId: string) => boolean;
