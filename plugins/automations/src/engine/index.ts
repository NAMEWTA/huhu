import path from "node:path";
import type { Context } from "@huhu/cordis";
import { ExposureStore, toolSelection, type FocusDeadlinePort, type HuhuApi } from "@huhu/kernel";
import { machineId, VaultFiles } from "@huhu/vault";
import {
  TASK_AUTOMATION_ACTIONS,
  DOMAIN_AUTOMATION_ACTIONS,
  TASK_AUTOMATION_ADMISSION_SERVICE,
  TASK_AUTOMATION_NOTIFICATION_SERVICE,
  TASK_AUTOMATION_SELECTION_SERVICE,
  errors,
  type Plan,
  type PlanPrincipal,
  type TaskAutomationAdmission,
} from "@huhu/contracts";
import { registerFocus } from "./focus-plan.js";
import { provideActivityPlans } from "./activity-plans.js";
import { registerWorkbenchPlans } from "./workbench-plans.js";
import { HoldStore } from "./holds.js";
import { planManagementDescriptors } from "./plan-management.js";
import { applyPlanRuntime, type PlanRuntimeOptions } from "./plan-runtime.js";
import { planDescriptors, registerPlanCatalogue } from "./plans.js";
import { ReminderDeliveries, type ReminderNotifications } from "./reminder-deliveries.js";
import { ScheduleGate } from "./schedule-gate.js";
import { TaskScanSelector, type TaskQueryLike } from "./task-scan-selector.js";
import { registerTerminalApprovals, type LocalApprovalStore } from "./terminal-approvals.js";
import { registerTerminalPlan } from "./terminal-plan.js";

export {
  ActionRegistry,
  AUTOMATIONS_HOST_SERVICE,
  type AutomationRegistration,
  type RegisteredAutomationAction,
} from "./action-registry.js";
export { terminalApprovalDescriptors } from "./terminal-approvals.js";
export const automationToolDescriptors = { ...planDescriptors, ...planManagementDescriptors };

export interface AutomationsOptions {
  zone?: () => string;
  reminderNotifications?: ReminderNotifications;
  focusDeadline?: FocusDeadlinePort;
  localApprovals?: LocalApprovalStore;
  spaceState?: (spaceId: string) => { state: "ok" | "missing" | "inaccessible"; root?: string };
  /** CLI 是否已检测到（来自智能体目录的检测结果）。 */
  cliAvailable?: (provider: string) => boolean;
  /** 扫描前刷新 CLI 可用性。 */
  refreshClis?: () => Promise<void>;
  /** 复查已认证的网关身份是否仍可用。 */
  taskScanPrincipalCurrent?: (caller: "cli" | "http" | "mcp", subject: string) => boolean;
  planPrincipalCurrent?: (principal: PlanPrincipal) => boolean;
  planSourceReason?: PlanRuntimeOptions["sourceReason"];
  planCallerGrants?: PlanRuntimeOptions["callerGrants"];
  planExternalRetry?: PlanRuntimeOptions["authorizeExternalRetry"];
  externalPlanActions?: () => readonly string[];
  isClosing?: () => boolean;
  schedule?: boolean;
  schedulingReady?: Promise<void>;
  now?: () => Date;
}

export function apply(ctx: Context, api: HuhuApi, opts: AutomationsOptions = {}) {
  const mid = machineId();
  const now = opts.now ?? (() => new Date());
  const zone = opts.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const cliAvailable = opts.cliAvailable ?? (() => false);
  const stateFiles = new VaultFiles(api.vault.stateDir, undefined, api.vault.files.readOnly);
  const gate = new ScheduleGate(stateFiles, now);
  const holdStore = new HoldStore(path.join(api.vault.stateDir, "automations", "holds.json"));
  const taskSelection = new TaskScanSelector({
    taskQuery: () => api.service<TaskQueryLike>("taskQuery"),
    spaceState: opts.spaceState ?? (() => ({ state: "missing" })),
    cliAvailable,
    ...(opts.refreshClis ? { refreshClis: opts.refreshClis } : {}),
    holds: (t, h) => holdStore.isHeld(t, h),
    now,
    zone,
  });
  const exposure = new ExposureStore(api.vault.files);
  const approvals = registerTerminalApprovals(api, opts.localApprovals, (id): Plan | undefined =>
    runtime.plans.fixedTerminalPlan(id),
  );
  const runtime: ReturnType<typeof applyPlanRuntime> = applyPlanRuntime(ctx, api, {
    gate,
    ...(opts.focusDeadline && { focusDeadline: opts.focusDeadline }),
    now,
    timeZone: zone,
    actionIds: () => [
      ...Object.values(TASK_AUTOMATION_ACTIONS),
      ...Object.values(DOMAIN_AUTOMATION_ACTIONS),
      "mail.sync.refresh",
      "mail.draft.send",
      ...(opts.externalPlanActions?.() ?? []),
    ],
    autostart: false,
    fixedTerminalAvailability: approvals.fixedPlanAvailability,
    userOwner: (action) =>
      [
        DOMAIN_AUTOMATION_ACTIONS.prompt,
        DOMAIN_AUTOMATION_ACTIONS.homecliObserve,
        DOMAIN_AUTOMATION_ACTIONS.terminal,
      ].some((id) => id === action.actionId)
        ? { scope: "device", vaultId: api.vault.vaultId, machineId: mid }
        : { scope: "vault", vaultId: api.vault.vaultId },
    ...(opts.planSourceReason && { sourceReason: opts.planSourceReason }),
    ...(opts.planCallerGrants && { callerGrants: opts.planCallerGrants }),
    ...(opts.planExternalRetry && { authorizeExternalRetry: opts.planExternalRetry }),
    principalCurrent: (principal, _plan, _signal, operation) => {
      const [, caller, subject] = principal;
      if (caller === "desktop") return true;
      if (caller === "cli" || caller === "http" || caller === "mcp") {
        return (
          opts.taskScanPrincipalCurrent?.(caller, subject) === true &&
          toolSelection(exposure.snapshot(), planManagementDescriptors[operation].name) === true
        );
      }
      return opts.planPrincipalCurrent?.(principal) === true;
    },
  });
  registerTerminalPlan(api, approvals.approvedFixedPlan);
  api.provide(TASK_AUTOMATION_ADMISSION_SERVICE, ((occurrenceId) =>
    runtime.allowsSourceWork(occurrenceId)) satisfies TaskAutomationAdmission);
  api.provide("taskScheduleAdmission", runtime.allowsTaskDispatch);
  api.provide(TASK_AUTOMATION_SELECTION_SERVICE, taskSelection);
  const currentTask = (id: string) => {
    try {
      return api.service<TaskQueryLike>("taskQuery")?.snapshot(id);
    } catch {
      return undefined;
    }
  };
  type TaskObservation = { comment(taskId: string, id: string, body: string): Promise<unknown> };
  const focus = opts.focusDeadline;
  const reminders: ReminderDeliveries | undefined = opts.reminderNotifications
    ? new ReminderDeliveries(
        stateFiles,
        api.vault.vaultId,
        mid,
        gate,
        () => api.service("taskDispatch"),
        (taskId) => currentTask(taskId)?.path,
        opts.reminderNotifications,
        now,
        (id) => {
          const task = currentTask(id);
          return task?.status === "open" && !task.readOnly;
        },
        async (taskId, id, body) => {
          const tasks = api.service<TaskObservation>("taskObservation");
          if (!tasks) throw errors.pluginDisabled("tasks");
          return tasks.comment(taskId, id, body);
        },
        focus,
        (taskId, id, body) =>
          currentTask(taskId)?.comments.some(
            (comment) =>
              comment.id === id &&
              comment.event === "observation" &&
              comment.source === "system" &&
              comment.body === body,
          ),
        (id) => runtime.allowsSourceWork(id),
      )
    : undefined;
  const skipPausedDeadline = () => {
    if (!focus || !reminders || stateFiles.readOnly || gate.view().paused) return;
    const deadline = focus.current();
    if (
      deadline?.state === "enabled" &&
      Date.parse(deadline.scheduledFor) <= now().getTime() &&
      !gate.allows(deadline.scheduledFor)
    )
      focus.skip(deadline);
  };
  if (reminders) {
    skipPausedDeadline();
    if (focus) registerFocus(api, focus, runtime.plans, reminders, (error) => ctx.logger.error(error));
    registerWorkbenchPlans(api, reminders);
    provideActivityPlans(api, runtime.plans.database, reminders);
    api.provide(TASK_AUTOMATION_NOTIFICATION_SERVICE, reminders.taskPlanNotifications);
  }
  if (focus && reminders && opts.schedule !== false) api.provide("focusDeadlines", true);
  ctx.effect(() => {
    let disposed = false;
    const start = () => {
      if (disposed || opts.schedule === false || stateFiles.readOnly) return;
      runtime.start();
      void runtime.tick().catch((error: unknown) => ctx.logger.error(error));
    };
    if (opts.schedulingReady) void opts.schedulingReady.then(start);
    else start();
    return () => {
      disposed = true;
      runtime.stop();
      return reminders?.close();
    };
  });
  api.events.subscribe((event) => {
    if (
      event.type === "plugin.stateChanged" &&
      "state" in event.payload &&
      "id" in event.payload &&
      event.payload.state !== "active" &&
      !opts.isClosing?.()
    )
      runtime.suspendSource(event.payload.id);
  });
  api.provide("automations", {
    holdRestoredInput: (taskId: string, inputHash: string) => holdStore.hold(taskId, inputHash),
    releaseHold: (taskId: string) => holdStore.release(taskId),
  });
  registerPlanCatalogue(api, {
    gate,
    database: runtime.plans.database,
    canRecover: (id) => runtime.allowsSourceWork(id, true),
    reminders,
    scheduleChanged: () => {
      skipPausedDeadline();
      api.events.publish("entity.changed", { kind: "automation-state", id: "schedule", op: "updated" });
    },
  });
  return { runtime };
}
