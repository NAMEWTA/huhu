import { useEngine } from "@huhu/workbench";
import { useCallback, useRef, useState } from "react";

export type DependencyAction = "add" | "remove";

/**
 * 先后关系的唯一写入口：详情里的前置/后续面板和关系图（连线、删边、键盘入口）都经过这里，
 * 调用同一个 tasks.dependencies.add / remove，带 expectedGraphVersion，冲突与环路错误用同一份提示。
 * 无论成败都通知调用方重读，让图、列表与详情回到同一份数据。
 */
export function useDependencyEdit(onChanged: () => void | Promise<void>) {
  const engine = useEngine();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useCallback(
    async (
      action: DependencyAction,
      beforeId: string,
      afterId: string,
      expectedGraphVersion: string,
    ): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      setBusy(true);
      setError("");
      try {
        await engine.call(`tasks.dependencies.${action}`, { beforeId, afterId, expectedGraphVersion }, { write: true });
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
        return false;
      } finally {
        try {
          await onChanged();
        } finally {
          running.current = false;
          setBusy(false);
        }
      }
    },
    [engine, onChanged],
  );
  const clear = useCallback(() => setError(""), []);
  return { busy, error, run, clear, isBusy: () => running.current };
}
