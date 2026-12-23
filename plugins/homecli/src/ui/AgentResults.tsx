import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { agentActivity, displayAgent, type WorkbenchAgent } from "../shared/workbench-agents.js";

// The Core's done flag belongs to the process. Reading it is local to this workbench.
export function useAgentResults(rows: WorkbenchAgent[]) {
  const [seen, setSeen] = useState<ReadonlyMap<string, number>>(() => new Map());
  const acknowledge = useCallback((id: string, completedAt: number) => {
    setSeen((previous) => {
      if (previous.get(id) === completedAt) return previous;
      const next = new Map(previous);
      next.set(id, completedAt);
      return next;
    });
  }, []);
  useEffect(() => {
    // Some providers omit status_ms. A fresh work cycle invalidates the fallback stamp.
    const changed = rows.filter(
      (row) => seen.has(row.id) && !row.offline && row.activity !== "unknown" && row.activity !== "done",
    );
    if (changed.length)
      setSeen((previous) => {
        const next = new Map(previous);
        for (const row of changed) next.delete(row.id);
        return next;
      });
  }, [rows, seen]);
  return { agents: rows.map((row) => displayAgent(row, seen)), acknowledge };
}

export const ActiveResult = createContext<{
  sessionId: string;
  agent: WorkbenchAgent;
  acknowledge(id: string, completedAt: number): void;
} | null>(null);

export function useViewedResult(sessionId: string | undefined, open: boolean) {
  const result = useContext(ActiveResult);
  const agent = result?.agent;
  const completedAt = agent && agentActivity(agent) === "done" ? agent.completedAt : undefined;
  const id = agent?.id;
  const acknowledge = result?.acknowledge;
  const selected = !!sessionId && sessionId === result?.sessionId;
  useEffect(() => {
    if (!open || !selected || !acknowledge || !id || completedAt === undefined) return;
    const read = () => {
      if (!document.hidden) acknowledge(id, completedAt);
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [selected, open, acknowledge, id, completedAt]);
}
