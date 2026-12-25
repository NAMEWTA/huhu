import type { Occurrence, PlanHistoryPageSchema } from "@huhu/contracts";
import { Button, Dialog, SearchBox, Select, SlideDrawer, useRetainedValue } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { useCapability, useWorkbenchTimeZone, type ModuleProps } from "@huhu/workbench";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { KnowledgeReceipt } from "./KnowledgeReceipt.js";
import { OccurrenceDetail, occurrenceStateLabel } from "./OccurrenceDetail.js";

interface OccurrenceHistoryProps {
  active: boolean;
  planId: string | null;
  showAll?(): void;
  openPlan(planId: string): void;
  back(): void;
  onNavigate: ModuleProps["onNavigate"];
  runs?: boolean;
}
export function OccurrenceHistory({
  active,
  planId,
  showAll,
  openPlan,
  back,
  onNavigate,
  runs = false,
}: OccurrenceHistoryProps) {
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<Occurrence | null>(null);
  const shown = useRetainedValue(selected);
  const pendingPlan = useRef<string | null>(null);
  const invoker = useRef<HTMLElement | null>(null);
  function inspect(row: Occurrence) {
    invoker.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelected(row);
  }
  function closed() {
    const id = pendingPlan.current;
    pendingPlan.current = null;
    if (active && id) openPlan(id);
    else if (active && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [order, setOrder] = useState("recent");
  const heading = useRef<HTMLHeadingElement>(null);
  const { zone } = useWorkbenchTimeZone();
  useEffect(() => {
    if (active && planId) heading.current?.focus({ preventScroll: true });
  }, [active, planId]);
  const page = useCapability<z.infer<typeof PlanHistoryPageSchema>>(
    "automations.plans.history",
    { limit: 30, ...(planId && { planId }), ...(cursors.length > 0 && { cursor: cursors.at(-1) }) },
    { enabled: active },
  );
  const title = runs ? "计划运行回执" : "触发记录";
  const needle = search.trim().toLocaleLowerCase();
  const rows = (page.error ? [] : (page.data?.occurrences ?? [])).filter(
    (row) => (!planId || row.plan.planId === planId) && (!runs || row.phase !== "claimed"),
  );
  const planTitles = new Map((page.error ? [] : (page.data?.planTitles ?? [])).map((entry) => [entry.planId, entry]));
  const sources = new Set(rows.map((row) => row.plan.planId));
  if (source) sources.add(source);
  const matched = rows.filter(
    (row) =>
      (!source || row.plan.planId === source) &&
      [
        when(row, zone),
        occurrenceStateLabel[row.state],
        trigger(row),
        row.planTitle ?? "",
        planTitles.get(row.plan.planId)?.title ?? "",
      ].some((part) => part.toLocaleLowerCase().includes(needle)),
  );
  if (order === "earliest") matched.reverse();

  const detail = shown && (
    <OccurrenceDetail
      key={shown.occurrenceId}
      id={shown.occurrenceId}
      expectedPlanId={shown.plan.planId}
      onNavigate={onNavigate}
      onOpenPlan={() => {
        pendingPlan.current = shown.plan.planId;
        setSelected(null);
      }}
    />
  );
  return (
    <section
      className="automations-plan-history"
      data-testid="automation-occurrence-history"
      onKeyDown={(event) => {
        if (
          active &&
          planId &&
          !selected &&
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          !(event.target as HTMLElement).closest("dialog")
        ) {
          event.preventDefault();
          event.stopPropagation();
          back();
        }
      }}
    >
      <header className="automations-plan-heading" data-control-toolbar>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {planId && (
          <div>
            {showAll && (
              <Button variant="ghost" onClick={showAll}>
                查看全部触发记录
              </Button>
            )}
            <Button onClick={back}>返回计划详情</Button>
          </div>
        )}
      </header>
      {planId && (
        <p className="automations-scope">
          {planTitles.get(planId)?.title ?? (page.isPending ? "正在读取计划…" : "原计划不可访问")}
        </p>
      )}
      <div className="automations-history-search" data-control-toolbar>
        <SearchBox
          label={`筛选本页${title}`}
          placeholder="计划名、时间、触发方式或状态"
          value={search}
          onChange={setSearch}
        />
        {!planId && (
          <Select
            aria-label="筛选本页来源计划"
            value={source}
            onChange={(event) => setSource(event.currentTarget.value)}
          >
            <option value="">本页全部计划</option>
            {[...sources].map((id) => (
              <option key={id} value={id}>
                {planTitles.get(id)?.title ?? "原计划不可访问"}
              </option>
            ))}
          </Select>
        )}
        <Select aria-label="本页触发顺序" value={order} onChange={(event) => setOrder(event.currentTarget.value)}>
          <option value="recent">本页从新到旧</option>
          <option value="earliest">本页从旧到新</option>
        </Select>
      </div>
      {page.error && (
        <p role="alert">
          {page.error.message}
          <Button onClick={() => void page.refetch()}>重新读取</Button>
        </p>
      )}
      <DataTable<Occurrence>
        label={title}
        rowKey={(row) => row.occurrenceId}
        rowAttrs={(row) => ({ "data-occurrence-id": row.occurrenceId })}
        rows={matched}
        {...(!runs && { onActivate: inspect })}
        loading={page.isPending}
        empty={
          page.error ? (
            "无法显示本页记录"
          ) : needle || source ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSource("");
                setSearch("");
              }}
            >
              本页没有匹配的记录，清除筛选
            </Button>
          ) : planId && !cursors.length ? (
            "尚未触发"
          ) : (
            "本页暂无" + title
          )
        }
        columns={[
          {
            id: "plan",
            header: "计划",
            cell: (row) => {
              const historical = row.planTitle ?? "未记录历史计划名";
              const current = planTitles.get(row.plan.planId)?.title;
              return (
                <>
                  <span>{historical}</span>
                  {current && current !== row.planTitle && <small>当前：{current}</small>}
                </>
              );
            },
          },
          { id: "trigger", header: "触发方式", cell: trigger },
          {
            id: "at",
            header: "时间",
            cell: (row) => <time dateTime={occurredAt(row) ?? undefined}>{when(row, zone)}</time>,
          },
          {
            id: "state",
            header: "结果",
            cell: (row) => (
              <OccurrenceResult
                row={row}
                consolidation={active && planTitles.get(row.plan.planId)?.knowledgeConsolidation === true}
              />
            ),
          },
        ]}
        rowActions={(row) => (
          <Button
            variant="ghost"
            controlSize="compact"
            aria-haspopup="dialog"
            aria-label={`查看${title} ${when(row, zone)}`}
            onClick={() => inspect(row)}
          >
            查看
          </Button>
        )}
      />
      <nav className="automations-pagination" aria-label={`${title}分页`} data-control-toolbar>
        <span role="status">
          第 {cursors.length + 1} 页 · 显示 {matched.length} 条
        </span>
        <Button
          disabled={!cursors.length}
          onClick={() => {
            setSource("");
            setCursors((current) => current.slice(0, -1));
          }}
        >
          上一页
        </Button>
        <Button
          disabled={!page.data?.nextCursor}
          onClick={() => {
            const cursor = page.data?.nextCursor;
            if (cursor) {
              setSource("");
              setCursors((current) => [...current, cursor]);
            }
          }}
        >
          下一页
        </Button>
      </nav>
      {runs ? (
        <Dialog
          open={selected !== null && active}
          wide
          title="运行结果"
          onClosed={closed}
          onClose={() => setSelected(null)}
        >
          {detail}
        </Dialog>
      ) : (
        <SlideDrawer
          variant="panel"
          side="right"
          panelWidth={420}
          title="触发记录详情"
          returnFocusRef={invoker}
          onClosed={closed}
          open={selected !== null && active}
          onClose={() => setSelected(null)}
        >
          <section className="automations-plan-inspector">{detail}</section>
        </SlideDrawer>
      )}
    </section>
  );
}

function OccurrenceResult({ row, consolidation }: { row: Occurrence; consolidation: boolean }) {
  if (consolidation) {
    // Preserve the existing subject-authorized knowledge capability. The
    // page flag categorizes a plan; it does not authorize its receipt.
    return <KnowledgeReceipt compact planId={row.plan.planId} occurrenceId={row.occurrenceId} state={row.state} />;
  }
  return <>{occurrenceStateLabel[row.state]}</>;
}

const occurredAt = (row: Occurrence) =>
  row.actualAt ?? (row.timing.trigger === "scheduled" ? row.timing.scheduledFor : null);
const trigger = (row: Occurrence) => (row.timing.trigger === "manual" ? "手动运行" : "按排期触发");

function when(row: Occurrence, zone: string | null) {
  const at = occurredAt(row);
  return at ? formatVaultInstant(at, zone) : row.state === "waiting" ? "等待执行" : "暂无时间记录";
}
