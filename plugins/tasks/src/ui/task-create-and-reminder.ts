import type { TaskDto } from "@huhu/contracts";
import type { EngineClient } from "@huhu/workbench";
import { t } from "./i18n.js";
import { reminderWrite } from "./task-reminder-operations.js";
import type { TaskEditorProps } from "./task-editor-types.js";

/** Two different writes, both bound to the original intent. Never replay task creation to repair a reminder. */
export function taskCreateAndReminder(
  engine: EngineClient,
  writable: boolean,
  setReminderFailure: (notice: { id: string; message: string }) => void,
): NonNullable<TaskEditorProps["onCreate"]> {
  return async (input, reminderAt, intent, mayStartReminder) => {
    if (!writable) throw new Error(t.readOnlyVault);
    const saved = await engine.call<TaskDto>("tasks.create", input, {
      write: true,
      intentKey: intent.intentKey,
    });
    // 任务已有回执。提醒的失败只能重试提醒，不能让新建表单再提交任务。
    if (reminderAt) {
      // The first operation is already accepted. A changed owner or grant must not start the second one.
      if (!mayStartReminder()) return { task: saved, reminderDeferred: true };
      try {
        const reminder = reminderWrite(engine, saved.id, intent.reminderIntentId);
        const plan = await reminder.save(engine.call.bind(engine), {
          taskId: saved.id,
          scheduledFor: reminderAt,
        });
        if (!plan) {
          const { error, pending } = reminder.snapshot();
          const next = pending ? "提醒结果待核对，请在详情核对原提醒。" : "提醒未创建，请在详情重新添加。";
          setReminderFailure({ id: saved.id, message: `任务「${saved.title}」已创建。${next}${error}` });
        }
      } catch (error) {
        setReminderFailure({
          id: saved.id,
          message: `任务「${saved.title}」已创建。请在详情核对提醒。${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }
    return { task: saved, reminderDeferred: false };
  };
}
