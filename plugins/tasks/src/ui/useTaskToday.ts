import { useEffect, useMemo, useState } from "react";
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
