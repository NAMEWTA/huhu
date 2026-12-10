import type { ActionPreflightResult, WorkbenchPreviewAccess, AutomationActionReceipt, AutomationInspectResult, Occurrence } from "./automation-plan-model.js";
import type { AgentInputSchema } from "./kinds/automation.js";
import type { TaskDispatchInputSchema } from "./task-dispatch.js";
import type { z } from "zod";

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

export type TaskAutomationScanInput = Extract<z.infer<typeof AgentInputSchema>, { source: "tasks" }>;
type TaskDispatchIdentity = Omit<z.infer<typeof TaskDispatchInputSchema>, "dispatchId">;
export interface TaskAutomationSelectionService {
  refresh(): Promise<void>;
  preview(input: TaskAutomationScanInput, instructions: string, signal: AbortSignal, access?: WorkbenchPreviewAccess): Promise<ActionPreflightResult>;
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
  send(occurrence: Occurrence, task: { id: string; title: string }, assertAdmissible: () => void): Promise<AutomationActionReceipt>;
  inspect(operationRef: string): AutomationInspectResult;
}

export type TaskAutomationAdmission = (occurrenceId: string) => boolean;
