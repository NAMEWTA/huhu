import { createTaskReminderWrite, futureReminderTime } from "@huhu/contracts";
import { Button, Field, FormDialog, ScheduledInstantField, Select } from "@huhu/ui";
import { CapabilityError, createPlanIntentId, useCapability, useEngine, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps } from "@huhu/workbench";
import { useId, useState, useSyncExternalStore } from "react";
import { useDraftDismissal } from "./use-draft-dismissal.js";

export function TaskReminderEditor({ onClose, onSaved, registerLeaveGuard }: { onClose(): void; onSaved(planId: string): void; registerLeaveGuard: ModuleProps["registerLeaveGuard"] }) {
  const engine = useEngine();
  const taskField = useId();
  const tasks = useCapability<{ id: string; title: string; status: string; readOnly: boolean }[]>("tasks.list");
  const settings = useWorkbenchTimeZone();
  const { zone } = settings;
  const [taskId, setTaskId] = useState("");
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [write] = useState(() => createTaskReminderWrite(createPlanIntentId, CapabilityError));
  const { pending, error, busy } = useSyncExternalStore(write.subscribe, write.snapshot);
  const { dismiss, confirmation } = useDraftDismissal({ dirty: Boolean(taskId || scheduledFor), locked: busy || pending !== null, saving: busy, close: onClose, registerLeaveGuard });
  const validTime = futureReminderTime(scheduledFor);
  const canSave = !!taskId && validTime && zone !== null;

  async function save() {
    const plan = await write.save(engine.call.bind(engine), scheduledFor && taskId && zone && futureReminderTime(scheduledFor) ? { taskId, scheduledFor, startPaused: true } : null);
    if (plan) onSaved(plan.planId);
  }

  return (
    <>
      <FormDialog
        open
        title="一次性任务提醒"
        error={error || tasks.error?.message}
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
            <WorkbenchTimeZoneStatus status={settings} />
            <ScheduledInstantField label="提醒时间" value={scheduledFor} timeZone={zone} onChange={setScheduledFor} disabled={busy || pending !== null} {...(scheduledFor && !validTime && { error: "请选择未来时刻。" })} />
          </>
        }
      />
      {confirmation}
    </>
  );
}
