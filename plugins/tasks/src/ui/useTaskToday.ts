import { TZDate } from "@date-fns/tz";
import { useEffect, useRef, useState } from "react";
import { todayIn } from "../shared/categories.js";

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

/** 跨日后重读引擎计算的「接下来」分组。 */
export function useTaskDayRefresh(day: string | null, refresh: () => void) {
  const prior = useRef(day);
  useEffect(() => {
    if (day !== null && prior.current !== null && day !== prior.current) refresh();
    prior.current = day;
  }, [day, refresh]);
}
