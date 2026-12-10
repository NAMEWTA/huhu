import type { Occurrence, PlanHistoryPageSchema } from "@huhu/contracts";
import { Button, DataTable, Dialog, SearchBox, useRetainedValue } from "@huhu/ui";
import { useCapability, useWorkbenchTimeZone, type ModuleProps } from "@huhu/workbench";
import { useState } from "react";
import type { z } from "zod";
import { formatMoment } from "../shared/schedule-summary.js";
import { OccurrenceDetail, occurrenceStateLabel } from "./OccurrenceDetail.js";

interface OccurrenceHistoryProps {
  active: boolean;
  planId: string | null;
  showAll?(): void;
  back(): void;
  onNavigate: ModuleProps["onNavigate"];
  runs?: boolean;
}
export function OccurrenceHistory({ active, planId, showAll, back, onNavigate, runs = false }: OccurrenceHistoryProps) {
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<Occurrence | null>(null);
  const shown = useRetainedValue(selected);
  const [search, setSearch] = useState("");
  const { zone } = useWorkbenchTimeZone();
  const page = useCapability<z.infer<typeof PlanHistoryPageSchema>>("automations.plans.history", { limit: 30, ...(planId && { planId }), ...(cursors.length > 0 && { cursor: cursors.at(-1) }) }, { enabled: active });
  const title = runs ? "计划运行回执" : "触发记录";
  const needle = search.trim().toLocaleLowerCase();
  const rows = (page.data?.occurrences ?? []).filter((row) => !runs || row.phase !== "claimed");
  const matched = rows.filter((row) => [when(row, zone), occurrenceStateLabel[row.state], trigger(row)].some((part) => part.toLocaleLowerCase().includes(needle)));

  return (
    <section className="automations-plan-history" data-testid="automation-occurrence-history">
      <header className="automations-plan-heading" data-control-toolbar>
        <h1>{title}</h1>
        {planId && (
          <div className="automations-history-actions">
            {showAll && (
              <Button variant="ghost" onClick={showAll}>
                查看全部触发记录
              </Button>
            )}
            <Button onClick={back}>返回计划目录</Button>
          </div>
        )}
      </header>
      <div className="automations-history-search" data-control-toolbar>
        <SearchBox label={`筛选本页${title}`} placeholder="筛选时间、触发方式或状态" value={search} onChange={setSearch} />
      </div>
      {page.error && (
        <p role="alert">
          {page.error.message}
          <Button onClick={() => void page.refetch()}>重新读取</Button>
        </p>
      )}
      <DataTable
        label={title}
        rowKey={(row) => row.occurrenceId}
        rowAttrs={(row) => ({ "data-occurrence-id": row.occurrenceId })}
        rows={matched}
        loading={page.isPending}
        empty={needle ? "本页没有匹配的记录" : "本页暂无" + title}
        columns={[
          { id: "plan", header: "计划", cell: (row) => <OccurrencePlanName planId={row.plan.planId} /> },
          { id: "trigger", header: "触发方式", cell: trigger },
          { id: "at", header: "时间", cell: (row) => <time dateTime={occurredAt(row) ?? undefined}>{when(row, zone)}</time> },
          { id: "state", header: "结果", cell: (row) => occurrenceStateLabel[row.state] },
        ]}
        rowActions={(row) => (
          <Button variant="ghost" controlSize="compact" aria-haspopup="dialog" aria-label={`查看${title} ${when(row, zone)}`} onClick={() => setSelected(row)}>
            查看
          </Button>
        )}
      />
      <nav className="automations-pagination" aria-label={`${title}分页`} data-control-toolbar>
        <span role="status">
          第 {cursors.length + 1} 页 · 显示 {matched.length} 条
        </span>
        <Button disabled={!cursors.length} onClick={() => setCursors((current) => current.slice(0, -1))}>
          上一页
        </Button>
        <Button disabled={!page.data?.nextCursor} onClick={() => page.data?.nextCursor && setCursors((current) => [...current, page.data!.nextCursor!])}>
          下一页
        </Button>
      </nav>
      {shown && (
        <Dialog open={selected !== null && active} wide title={runs ? "运行结果" : "触发记录详情"} onClose={() => setSelected(null)} onClosed={() => setSelected(null)}>
          <OccurrenceDetail id={shown.occurrenceId} expectedPlanId={shown.plan.planId} onNavigate={onNavigate} />
        </Dialog>
      )}
    </section>
  );
}

function OccurrencePlanName({ planId }: { planId: string }) {
  const plan = useCapability<{ title: string } | null>("automations.plans.read", { planId });
  return <>{plan.data?.title ?? (plan.isPending ? "正在读取计划…" : "原计划不可访问")}</>;
}

const occurredAt = (row: Occurrence) => row.actualAt ?? (row.timing.trigger === "scheduled" ? row.timing.scheduledFor : null);
const trigger = (row: Occurrence) => (row.timing.trigger === "manual" ? "手动运行" : "按排期触发");

function when(row: Occurrence, zone: string | null) {
  const at = occurredAt(row);
  return at ? (zone ? formatMoment(at, zone) : "—") : "等待执行";
}
