import type { PlanSummary, Settings } from "@huhu/contracts";
import { Button, Field, FormDialog, ScheduledInstantField, Select, isScheduleTimeZone } from "@huhu/ui";
import { useCapability, useEngine, type ModuleProps } from "@huhu/workbench";
import { useId, useRef, useState } from "react";
import { uncertainPlanWrite } from "./plan-write.js";
import { useDraftDismissal } from "./use-draft-dismissal.js";
import { planIntentId } from "./PlanScheduleControls.js";

type Input = { taskId: string; scheduledFor: string; intentId: string; startPaused: true };

export function TaskReminderEditor({ onClose, onSaved, registerLeaveGuard }: { onClose(): void; onSaved(planId: string): void; registerLeaveGuard: ModuleProps["registerLeaveGuard"] }) {
  const engine = useEngine();
  const taskField = useId();
  const tasks = useCapability<{ id: string; title: string; status: string; readOnly: boolean }[]>("tasks.list");
  const settings = useCapability<Settings>("settings.get", {});
  const [pickedZone, setPickedZone] = useState<string | null>(null);
  const zone = pickedZone ?? settings.data?.dateTime.zone ?? null;
  const [taskId, setTaskId] = useState("");
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [pending, setPending] = useState<Input | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const { dismiss, confirmation } = useDraftDismissal({ dirty: Boolean(taskId || scheduledFor || pickedZone !== null), locked: busy || pending !== null, saving: busy, close: onClose, registerLeaveGuard });
  const validTime = scheduledFor !== null && Date.parse(scheduledFor) > Date.now();
  const canSave = !!taskId && validTime && isScheduleTimeZone(zone ?? "");

  async function save() {
    if (submitted.current || !scheduledFor || (!pending && !canSave)) return;
    submitted.current = true;
    setBusy(true);
    setError("");
    const input = pending ?? { taskId, scheduledFor, intentId: planIntentId(), startPaused: true };
    setPending(input);
    try {
      const plan = await engine.call<PlanSummary>("automations.plans.createTaskReminder", input, {
        write: true,
        intentKey: input.intentId,
        idempotencyKey: input.intentId,
      });
      onSaved(plan.planId);
    } catch (failure) {
      if (!uncertainPlanWrite(failure)) setPending(null);
      setError(failure instanceof Error ? failure.message : "暂时无法确认提醒是否已保存。");
    } finally {
      setBusy(false);
      submitted.current = false;
    }
  }

  return (
    <>
      <FormDialog
        open
        title="一次性任务提醒"
        error={error || tasks.error?.message || settings.error?.message}
        onClose={dismiss}
        dismissOnBackdrop
        actions={(formId) => (
          <>
            <Button disabled={busy || pending !== null} onClick={dismiss}>
              取消
            </Button>
            <Button type="submit" form={formId} variant="primary" disabled={busy || (!pending && !canSave)}>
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
            <h3>做什么</h3>
            <Field label="关联任务" htmlFor={taskField}>
              <Select id={taskField} value={taskId} required disabled={busy || pending !== null} onChange={(event) => setTaskId(event.target.value)}>
                <option value="">选择任务</option>
                {tasks.data
                  ?.filter((task) => !task.readOnly && task.status !== "completed")
                  .map(({ id, title }) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
              </Select>
            </Field>
            <p>新提醒保存为暂停，可在计划中启用。</p>
          </>
        }
        aside={
          <>
            <h3>何时</h3>
            <ScheduledInstantField
              label="提醒时间"
              value={scheduledFor}
              timeZone={zone}
              onChange={setScheduledFor}
              onTimeZoneChange={setPickedZone}
              disabled={busy || pending !== null}
              {...(scheduledFor && !validTime && { error: "请选择未来时刻。" })}
            />
          </>
        }
      />
      {confirmation}
    </>
  );
}
