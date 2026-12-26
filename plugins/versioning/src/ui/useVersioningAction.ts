import { useWorkbenchFeedback } from "@huhu/ui";
import { CapabilityError, useEngine, useQueryClient } from "@huhu/workbench";
import { useRef, useState } from "react";
import { t } from "./i18n.js";

export function useAct() {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback("reminders");
  const inFlight = useRef<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const act = async <T>(
    cap: string,
    input: unknown,
    options?: {
      key?: string;
      success?: string;
      refresh?: () => Promise<unknown>;
    },
  ): Promise<T | null> => {
    if (inFlight.current) return null;
    const key = options?.key ?? cap;
    inFlight.current = key;
    setPending(key);
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await (options?.refresh ?? refresh)();
      if (cap === "history.checkpoint" && r === null) setError("未能保存当前版本，请重新读取文件后再试。");
      else if (options?.success) feedback(options.success);
      return r;
    } catch (e) {
      if (e instanceof CapabilityError && e.code === "VERSION_CONFLICT") {
        setError(t.conflict);
        await (options?.refresh ?? refresh)();
      } else setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      inFlight.current = null;
      setPending(null);
    }
  };
  return { engine, qc, act, pending, error, clearError: () => setError(null) };
}
