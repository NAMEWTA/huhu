import type { KnowledgeCapabilityOutput, Occurrence } from "@huhu/contracts";
import { captureTransientIntentSource, useEngine, useHasCapability } from "@huhu/workbench";
import { useLayoutEffect, useState } from "react";
import { consolidationResult } from "./KnowledgeReceipt.js";

type Row = { planId: string; occurrenceId: string; state: Occurrence["state"] };
type Page = {
  engine: ReturnType<typeof useEngine>;
  key: string;
  labels: Map<string, string> | null;
  current(): boolean;
};
function identity({ planId, occurrenceId }: Pick<Row, "planId" | "occurrenceId">) {
  return JSON.stringify([planId, occurrenceId]);
}

// Page classification never grants permission to open a Notes receipt.
// Keep only checked labels for this engine and discard them when its scope ends.
export function usePageKnowledgeReceipts(rows: Row[], active: boolean) {
  const engine = useEngine();
  const read = useHasCapability("knowledge.jobs.read");
  const list = useHasCapability("knowledge.jobs.list");
  const allowed = active && read && list && engine.endpoint.host.kind === "desktop";
  const unique = new Map(rows.map((row) => [identity(row), row] as const));
  const key = allowed && unique.size ? JSON.stringify([...unique.values()]) : "";
  const [page, setPage] = useState<Page | null>(null);
  const connection = engine.connectionGeneration;
  useLayoutEffect(() => {
    setPage(null);
    if (!key) return;
    const { canDeliver: current } = captureTransientIntentSource(engine, "notes");
    if (!current()) return;
    const controller = new AbortController();
    const { signal } = controller;
    const requested = JSON.parse(key) as Row[];
    const pairs = requested.map(({ planId, occurrenceId }) => ({ planId, occurrenceId }));
    async function query() {
      try {
        const { jobs } = await engine.call<KnowledgeCapabilityOutput<"knowledge.jobs.list">>(
          "knowledge.jobs.list",
          { pairs },
          { signal },
        );
        if (signal.aborted || !current()) return;
        const labels = new Map<string, string>();
        const found = new Map(jobs.map((job) => [identity(job), job] as const));
        for (const row of requested) {
          const id = identity(row),
            job = found.get(id);
          const receipt = job && consolidationResult(job, row.planId, row.occurrenceId, row.state);
          if (receipt) labels.set(id, receipt.label);
        }
        setPage({ engine, key, current, labels });
      } catch {
        if (!signal.aborted && current()) setPage({ engine, key, current, labels: null });
      }
    }
    void query();
    return () => controller.abort();
  }, [engine, connection, key]);
  return (planId: string, occurrenceId: string) => {
    if (!allowed || (page && !page.current())) return "整理回执不可访问";
    if (page?.engine !== engine || page.key !== key) return "正在读取整理回执…";
    if (!page.labels) return "整理回执读取失败";
    return page.labels.get(identity({ planId, occurrenceId })) ?? "无法核对本次整理回执";
  };
}
