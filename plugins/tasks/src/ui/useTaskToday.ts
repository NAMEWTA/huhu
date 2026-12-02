import type { TaskDto } from "@huhu/contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { todayIn } from "../shared/categories.js";

/** 按工作台全局时区得出「今天」；时区未知时返回 null，调用方须等待或显示设置错误，不得用浏览器时区代算。 */
export function useTaskToday(zone: string | null | undefined): string | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((current) => current + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  return useMemo(() => (zone ? todayIn(zone) : null), [zone, tick]);
}

/** Re-read engine readiness at a local day change or when the first pending start arrives. */
export function useTaskReadinessClock(tasks: readonly Pick<TaskDto, "id" | "status" | "readiness" | "startAt">[] | undefined, day: string | null, refresh: () => void) {
  const prior = useRef(day);
  const checked = useRef(new Map<string, string>());
  useEffect(() => {
    if (day !== null && prior.current !== null && day !== prior.current) refresh();
    prior.current = day;
  }, [day, refresh]);
  useEffect(() => {
    const now = Date.now();
    let start = Infinity;
    const late = new Map<string, string>();
    const seen = new Map<string, string>();
    for (const task of tasks ?? []) {
      if (task.status !== "open" || task.readiness !== "waiting" || task.startAt === null) continue;
      const at = Date.parse(task.startAt);
      if (at > now) start = Math.min(at, start);
      else if (at <= now) {
        if (checked.current.get(task.id) === task.startAt) seen.set(task.id, task.startAt);
        else late.set(task.id, task.startAt);
      }
    }
    checked.current = seen;
    if (late.size === 0 && start - now > 2_147_483_647) return;
    const id = setTimeout(
      () => {
        // A late snapshot can still be waiting for another prerequisite or differ from the server's clock.
        for (const [id, at] of late) checked.current.set(id, at);
        refresh();
      },
      late.size ? 0 : start - now,
    );
    return () => clearTimeout(id);
  }, [tasks, day, refresh]);
}
