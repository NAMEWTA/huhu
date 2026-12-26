import type { KnowledgeCapabilityOutput, Occurrence } from "@huhu/contracts";
import { useHasCapability, type useEngine } from "@huhu/workbench";
import { useCallback, useMemo } from "react";
import { consolidationResult } from "./KnowledgeReceipt.js";
import { useKnowledgeReceipt } from "./use-knowledge-receipt.js";

type Row = { planId: string; occurrenceId: string; state: Occurrence["state"] };
function identity({ planId, occurrenceId }: Pick<Row, "planId" | "occurrenceId">) {
  return JSON.stringify([planId, occurrenceId]);
}

// Keep only labels checked against this page's exact pairs, never the batch of private details.
export function usePageKnowledgeReceipts(rows: Row[], active: boolean) {
  const list = useHasCapability("knowledge.jobs.list");
  const unique = new Map(rows.map((row) => [identity(row), row] as const));
  const key = JSON.stringify([...unique.values()]);
  const requested = useMemo(() => JSON.parse(key) as Row[], [key]);
  const read = useCallback(
    async (engine: ReturnType<typeof useEngine>, signal: AbortSignal) => {
      const pairs = requested.map(({ planId, occurrenceId }) => ({ planId, occurrenceId }));
      const { jobs } = await engine.call<KnowledgeCapabilityOutput<"knowledge.jobs.list">>(
        "knowledge.jobs.list",
        { pairs },
        { signal },
      );
      const labels = new Map<string, string>();
      const found = new Map(jobs.map((job) => [identity(job), job] as const));
      for (const row of requested) {
        const id = identity(row),
          job = found.get(id);
        const receipt = job && consolidationResult(job, row.planId, row.occurrenceId, row.state);
        if (receipt) labels.set(id, receipt.label);
      }
      return labels;
    },
    [requested],
  );
  const page = useKnowledgeReceipt(active && list && requested.length ? read : null, (planId, occurrenceId) =>
    requested.some((row) => (!planId || row.planId === planId) && (!occurrenceId || row.occurrenceId === occurrenceId)),
  );
  return (planId: string, occurrenceId: string) => {
    if (!page.allowed) return "整理回执不可访问";
    if (page.isPending) return "正在读取整理回执…";
    if (!page.data) return "整理回执读取失败";
    return page.data.get(identity({ planId, occurrenceId })) ?? "无法核对本次整理回执";
  };
}
