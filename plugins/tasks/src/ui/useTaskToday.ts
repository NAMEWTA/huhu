import { TZDate } from "@date-fns/tz";
import type { TaskDto } from "@huhu/contracts";
import { useEffect, useRef, useState } from "react";
import { todayIn } from "../shared/categories.js";
import { startTimeWaitingReason } from "../shared/task-board.js";

/** 按工作台全局时区计算日历日，在当地午夜和页面重新可见时更新。 */
export function useTaskToday(zone: string | null | undefined): string | null {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!zone) return;
    const now = new TZDate(Date.now(), zone);
    const midnight = new TZDate(now.getFullYear(), now.getMonth(), now.getDate() + 1, zone);
    const update = () => setTick((current) => current + 1);
    const id = setTimeout(update, Math.max(1, midnight.getTime() - now.getTime()));
    const onVisibility = () => {
      if (!document.hidden) update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [zone, tick]);
  return zone ? todayIn(zone) : null;
}

const MAX_SKEW = 60_000;
type StartCheck = { startAt: string; next: number; delay: number; deadline: number };
type Snapshot = Pick<TaskDto, "id" | "status" | "waitingReasons" | "startAt">;

/** 服务端仍报告开始时间未到时，在有限窗口内退避重读；同一快照也可能被查询缓存复用。 */
export function useTaskReadinessClock(tasks: readonly Snapshot[] | undefined, day: string | null, refresh: () => void) {
  const prior = useRef(day);
  const checked = useRef(new Map<string, StartCheck>());
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (day !== null && prior.current !== null && day !== prior.current) refresh();
    prior.current = day;
  }, [day, refresh]);
  useEffect(() => {
    const now = Date.now();
    let next = Infinity;
    const active = new Map<string, StartCheck>();
    for (const { id, status, startAt, waitingReasons } of tasks ?? []) {
      if (status !== "open" || !startAt || !waitingReasons.includes(startTimeWaitingReason(startAt))) continue;
      const at = Date.parse(startAt);
      if (!Number.isFinite(at)) continue;
      const saved = checked.current.get(id);
      const retry = saved?.startAt === startAt ? saved : { startAt, next: at, delay: 1_000, deadline: Math.max(at, now) + MAX_SKEW };
      active.set(id, retry);
      next = Math.min(retry.next, next);
    }
    checked.current = active;
    if (next - now > 2_147_483_647) return;
    const timer = setTimeout(
      () => {
        const stamp = Date.now();
        for (const retry of active.values()) {
          if (retry.next > stamp) continue;
          retry.next = stamp >= retry.deadline ? Infinity : Math.min(stamp + retry.delay, retry.deadline);
          retry.delay = Math.min(15_000, retry.delay * 2);
        }
        refresh();
        setTick((current) => current + 1);
      },
      Math.max(0, next - now),
    );
    return () => clearTimeout(timer);
  }, [tasks, day, refresh, tick]);
}
