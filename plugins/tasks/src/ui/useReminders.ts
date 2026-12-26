import { useCapability, useEngine } from "@huhu/workbench";
import { useEffect, useMemo, useState } from "react";
import { readReminderPages, type PlanPage, type Reminder } from "./task-reminder-operations.js";

export function useReminders(taskId: string, enabled: boolean) {
  const engine = useEngine();
  const first = useCapability<PlanPage>("automations.plans.list", { limit: 100, reminderTaskId: taskId }, { enabled });

  const cursor = first.data?.nextCursor;
  const page = useMemo(
    () => ({ taskId, engine, cursor, enabled, stamp: first.dataUpdatedAt }),
    [taskId, engine, cursor, enabled, first.dataUpdatedAt],
  );
  const [tail, setTail] = useState<{ page: typeof page; rows: Reminder[]; error?: string }>();
  useEffect(() => {
    if (!enabled || !cursor) return;
    const controller = new AbortController();
    async function load() {
      const rows = await readReminderPages(
        engine,
        taskId,
        cursor ?? undefined,
        () => !controller.signal.aborted,
        controller.signal,
      );
      if (!controller.signal.aborted) setTail({ page, rows });
    }
    void load().catch((error) => {
      if (!controller.signal.aborted) setTail({ page, rows: [], error: String(error) });
    });
    return () => controller.abort();
  }, [cursor, enabled, engine, page, taskId]);
  const error = first.error?.message || (cursor && tail?.page === page ? tail?.error : undefined);
  const rows =
    enabled && first.data && !error && (!cursor || tail?.page === page)
      ? [
          ...new Map(
            [...first.data.plans, ...(cursor ? (tail?.rows ?? []) : [])].map((row) => [row.planId, row]),
          ).values(),
        ]
      : undefined;
  return { rows, error, reload: first.refetch };
}
