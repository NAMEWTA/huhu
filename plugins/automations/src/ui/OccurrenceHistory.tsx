import type { PlanHistoryPageSchema } from "@huhu/contracts";
import { Button, DataTable, Dialog } from "@huhu/ui";
import { useCapability, type ModuleProps } from "@huhu/workbench";
import { useState } from "react";
import type { z } from "zod";
import { OccurrenceDetail, occurrenceStateLabel } from "./OccurrenceDetail.js";

export function OccurrenceHistory({ planId, back, onNavigate, runs = false }: { planId: string | null; back(): void; onNavigate: ModuleProps["onNavigate"]; runs?: boolean }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const page = useCapability<z.infer<typeof PlanHistoryPageSchema>>("automations.plans.history", { limit: 30, ...(planId && { planId }), ...(cursors.length > 0 && { cursor: cursors.at(-1) }) });
  const title = runs ? "运行" : "触发记录";
  return (
    <section className="automations-plan-history" data-testid="automation-occurrence-history">
      <h1>{title}</h1>
      {planId && <Button onClick={back}>返回计划目录</Button>}
      {page.error && (
        <p role="alert">
          {page.error.message}
          <Button onClick={() => void page.refetch()}>重试</Button>
        </p>
      )}
      <DataTable
        label={title}
        rowKey={(row) => row.occurrenceId}
        rows={(page.data?.occurrences ?? []).filter((row) => !runs || row.phase !== "claimed")}
        loading={page.isPending}
        empty={"本页暂无" + title}
        columns={[
          { id: "occurrence", header: "发生", cell: (r) => <Button onClick={() => setSelected(r.occurrenceId)}>{r.occurrenceId}</Button> },
          { id: "plan", header: "计划", cell: (r) => r.plan.planId },
          { id: "at", header: "时间", cell: (r) => r.actualAt ?? (r.timing.trigger === "scheduled" ? r.timing.scheduledFor : "等待执行") },
          { id: "state", header: "结果", cell: (r) => occurrenceStateLabel[r.state] },
        ]}
      />
      {(cursors.length > 0 || page.data?.nextCursor) && (
        <>
          <Button disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>
            上一页
          </Button>
          <Button disabled={!page.data?.nextCursor} onClick={() => page.data?.nextCursor && setCursors([...cursors, page.data.nextCursor])}>
            下一页
          </Button>
        </>
      )}
      {selected && (
        <Dialog open wide title="发生详情" onClose={() => setSelected(null)}>
          <OccurrenceDetail id={selected} onNavigate={onNavigate} />
        </Dialog>
      )}
    </section>
  );
}
