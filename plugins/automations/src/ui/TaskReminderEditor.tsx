import { createTaskReminderWrite, futureReminderTime, TASK_AUTOMATION_ACTIONS } from "@huhu/contracts";
import { isLaterDstOverlap } from "@huhu/contracts/vault-time";
import { Button, Field, FormDialog, Select } from "@huhu/ui";
import { DateTimeField } from "@huhu/ui/date-controls";
import {
  CapabilityError,
  createPlanIntentId,
  useCapability,
  useDraftDismissal,
  useEngine,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  type ModuleProps,
} from "@huhu/workbench";
import { usePlanSubmission } from "@huhu/workbench/automation-plan-fields";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { reminderLabels, reminderSchedule, type ReminderRule } from "./plan-presentation.js";

export function useReminderSchedule(zone: string | null) {
  const [at, setAt] = useState<string | null>(null);
  const [rule, setRule] = useState<ReminderRule>("once");
  const [unresolved, setUnresolved] = useState(false);
  const [expiredAt, setExpiredAt] = useState<string | null>(null);
  useEffect(() => {
    if (!at) return;
    let timer: ReturnType<typeof setTimeout>;
    function check(value: string) {
      const delay = Date.parse(value) - Date.now();
      if (delay > 0) timer = setTimeout(() => check(value), Math.min(delay, 2_147_483_647));
      else setExpiredAt(value);
    }
    check(at);
    return () => clearTimeout(timer);
  }, [at]);
  const expired = !!at && (expiredAt === at || !futureReminderTime(at));
  const dstLaterRepeat = rule !== "once" && isLaterDstOverlap(at, zone);
  const trigger = at && zone && !unresolved && !expired && !dstLaterRepeat ? reminderSchedule(at, rule, zone) : null;
  return { at, rule, setAt, setRule, setUnresolved, zone, trigger, expired, dstLaterRepeat };
}

export function TaskReminderFields({
  schedule,
  disabled,
  error,
  changed,
}: {
  schedule: ReturnType<typeof useReminderSchedule>;
  disabled: boolean;
  error?: string | undefined;
  changed(): void;
}) {
  const { at, zone, rule, expired, dstLaterRepeat } = schedule;
  const warning =
    error ??
    (dstLaterRepeat
      ? "重复提醒按该日历时刻的首次出现排期，夏令时重叠的较晚一次请选择「一次性」或改选其他时刻。"
      : expired
        ? "请选择未来时刻。"
        : undefined);
  const errorId = useId();
  return (
    <div data-plan-field="trigger">
      <DateTimeField
        label="提醒时间"
        showLabel
        required
        field={{ kind: "instant", value: at }}
        timeZone={zone}
        disabled={disabled || !zone}
        onUnresolvedChange={schedule.setUnresolved}
        onChange={(next) => {
          if (next.kind === "instant") {
            changed();
            schedule.setAt(next.value);
          }
        }}
        {...(warning && { isInvalid: true, "aria-describedby": errorId })}
      />
      <label>
        重复规则
        <Select
          value={rule}
          disabled={disabled}
          onChange={(event) => {
            changed();
            schedule.setRule(event.currentTarget.value as ReminderRule);
          }}
        >
          {Object.entries(reminderLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      {warning && (
        <p role="alert" id={errorId}>
          {warning}
        </p>
      )}
    </div>
  );
}

export function TaskReminderEditor({
  onClose,
  onSaved,
  registerLeaveGuard,
}: {
  onClose(): void;
  onSaved(planId: string): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const engine = useEngine();
  const taskField = useId();
  const tasks = useCapability<{ id: string; title: string; status: string; readOnly: boolean }[]>("tasks.list");
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const settings = useWorkbenchTimeZone();
  const [taskId, setTaskId] = useState("");
  const schedule = useReminderSchedule(settings.zone);
  const [write] = useState(() => createTaskReminderWrite(createPlanIntentId, CapabilityError));
  const once = useSyncExternalStore(write.subscribe, write.snapshot);
  const calendar = usePlanSubmission("create:task-reminder");
  const busy = once.busy || calendar.busy;
  const pending = !!once.pending || !!calendar.original;
  const { dismiss, confirmation } = useDraftDismissal({
    dirty: Boolean(taskId || schedule.at || schedule.rule !== "once"),
    locked: busy || pending,
    saving: busy,
    close: onClose,
    registerLeaveGuard,
  });
  const choices = tasks.data?.filter((task) => !task.readOnly && task.status !== "completed") ?? [];
  const writable = !vault.error && !!vault.data && !vault.data.readOnly;
  const canSave = writable && !tasks.error && !!schedule.trigger && choices.some((item) => item.id === taskId);

  async function save() {
    if (busy || !writable || (!pending && (!canSave || !futureReminderTime(schedule.at)))) return;
    if (once.pending || (!calendar.original && schedule.trigger?.kind === "once")) {
      const plan = await write.save(
        engine.call.bind(engine),
        schedule.at ? { taskId, scheduledFor: schedule.at, startPaused: true } : null,
      );
      if (plan) onSaved(plan.planId);
      return;
    }
    const result = await calendar.submit("automations.plans.createUser", {
      actionId: TASK_AUTOMATION_ACTIONS.reminder,
      target: { kind: "task", id: taskId },
      params: {},
      trigger: schedule.trigger,
      intent: "paused",
    });
    if (result?.outcome === "completed") onSaved(result.plan.planId);
  }

  return (
    <>
      <FormDialog
        open
        title="任务提醒"
        error={once.error || calendar.message || tasks.error?.message || vault.error?.message}
        onClose={dismiss}
        dismissOnBackdrop
        actions={(formId) => (
          <>
            <Button disabled={busy || pending} onClick={dismiss}>
              取消
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={busy || !writable || (!pending && !canSave)}
            >
              {pending ? "核对原请求" : "保存提醒"}
            </Button>
          </>
        )}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        main={
          <>
            <Field label="关联任务" htmlFor={taskField}>
              <Select
                id={taskField}
                value={taskId}
                required
                disabled={busy || pending}
                onChange={(event) => setTaskId(event.target.value)}
              >
                <option value="">选择任务</option>
                {choices.map(({ id, title }) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </Select>
            </Field>
            <p>{vault.data?.readOnly ? "当前资料库只读。" : "新提醒保存为暂停，可在计划中启用。"}</p>
          </>
        }
        aside={
          <>
            <WorkbenchTimeZoneStatus status={settings} />
            <TaskReminderFields schedule={schedule} disabled={busy || pending} changed={write.clearError} />
          </>
        }
      />
      {confirmation}
    </>
  );
}
