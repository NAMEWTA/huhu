import { createTaskReminderWrite, futureReminderTime, type PlanListPageSchema, type TaskDto } from "@huhu/contracts";
import { CapabilityError, createPlanIntentId, type EngineClient } from "@huhu/workbench";
import type { z } from "zod";

export type PlanPage = z.infer<typeof PlanListPageSchema>;
export type Reminder = PlanPage["plans"][number];

type ReminderWrite = ReturnType<typeof createTaskReminderWrite>;
const pendingWrites = new WeakMap<EngineClient, Map<string, ReminderWrite>>();

export function reminderWrite(engine: EngineClient, taskId: string, initialIntentId?: string) {
  const writes = pendingWrites.get(engine) ?? new Map<string, ReminderWrite>();
  pendingWrites.set(engine, writes);
  const existing = writes.get(taskId);
  if (existing) return existing;
  const write = createTaskReminderWrite(() => {
    const id = initialIntentId ?? createPlanIntentId();
    initialIntentId = undefined;
    return id;
  }, CapabilityError);
  write.subscribe(() => {
    if (write.snapshot().pending) writes.set(taskId, write);
    else if (writes.get(taskId) === write) writes.delete(taskId);
  });
  return write;
}

export async function readReminderPages(
  engine: EngineClient,
  taskId: string,
  first: string | undefined,
  active: () => boolean,
  signal?: AbortSignal,
) {
  const seen = new Set<string>();
  const rows: Reminder[] = [];
  let cursor = first;
  do {
    if (!active()) throw new Error("已停止核对提醒。");
    if (cursor && seen.has(cursor)) throw new Error("提醒列表游标重复，请重新读取。");
    if (cursor) seen.add(cursor);
    const page: PlanPage = await engine.call(
      "automations.plans.list",
      { limit: 100, reminderTaskId: taskId, ...(cursor && { cursor }) },
      signal ? { signal } : undefined,
    );
    rows.push(...page.plans);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return rows;
}

// Creation may have reached the task store, the reminder store, or both.
export async function recoverTaskReminder(
  engine: EngineClient,
  task: TaskDto,
  scheduledFor: string,
  intentId: string,
  active: () => boolean,
  mayCreate: () => boolean,
) {
  const rows = await readReminderPages(engine, task.id, undefined, active);
  if (!active()) throw new Error("已停止核对提醒。");
  const writes = pendingWrites.get(engine);
  const pending = writes?.get(task.id)?.snapshot().pending;
  if (rows.some((row) => row.nextAt && Date.parse(row.nextAt) === Date.parse(scheduledFor))) {
    if (pending?.intentId === intentId) writes?.delete(task.id);
    return;
  }
  if (rows.some((row) => !row.nextAt) || (pending && pending.intentId !== intentId))
    throw new Error("已有提醒的时间或结果无法确认，请先在任务详情核对。");
  if (task.readOnly || task.status !== "open" || !futureReminderTime(scheduledFor))
    throw new Error("当前任务或原计划时间已不允许添加提醒，请在任务详情核对。");
  // Readback may prove that the original reminder already exists without a write grant.
  if (!mayCreate()) throw new Error("当前不能补写提醒。原任务和提醒意图已保留。");
  const write = reminderWrite(engine, task.id, intentId);
  const plan = await write.save(engine.call.bind(engine), { taskId: task.id, scheduledFor });
  if (!plan) throw new Error(write.snapshot().error || "提醒保存结果尚待核对。");
}
