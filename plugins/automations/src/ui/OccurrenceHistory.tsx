import { ledgerBusinessDayRange } from "@huhu/contracts";
import { Badge, Button, CalendarDateField, DataTable, Dialog, EmptyState, Select } from "@huhu/ui";
import { useCapability, useWorkbenchTimeZone, WorkbenchTimeZoneStatus, type ModuleProps } from "@huhu/workbench";
import { ArrowUpRight, CircleAlert, History, Plus, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { HistoryState, type HistoryInput, type HistoryPage, type HistoryRow } from "../shared/occurrence-history.js";
import { planSourceName } from "../shared/plan-directory.js";
import { OccurrenceDetail } from "./OccurrenceDetail.js";
import { formatMoment, occurrenceLabel } from "./plan-presentation.js";
import { t } from "./i18n.js";

type Filter = { source: string; query: string; day: string; state: "" | NonNullable<HistoryInput["state"]> };
const empty: Filter = { source: "", query: "", day: "", state: "" };

export function OccurrenceHistory({ planId, back, onNavigate, onCreatePlan }: { planId: string | null; back(): void; onNavigate: ModuleProps["onNavigate"]; onCreatePlan?: () => void }) {
  const settings = useWorkbenchTimeZone();
  const { zone } = settings;
  const [filter, setFilter] = useState(empty);
  const [pagination, setPagination] = useState<{ zone: string | null; pages: NonNullable<HistoryInput["cursor"]>[] }>();
  const pages = pagination?.zone === zone ? pagination.pages : [];
  const setPages = (next: NonNullable<HistoryInput["cursor"]>[]) => setPagination({ zone, pages: next });
  const [selected, setSelected] = useState<HistoryRow | null>(null);
  const page = useCapability<HistoryPage>(
    "automations.plans.history",
    {
      ...(planId && { planId }),
      ...(filter.source && { source: filter.source }),
      ...(filter.query && { query: filter.query }),
      ...(filter.state && { state: filter.state }),
      ...(filter.day && zone && ledgerBusinessDayRange(filter.day, zone)),
      cursor: pages.at(-1),
    },
    { enabled: !filter.day || !!zone },
  );
  function change(patch: Partial<Filter>) {
    setFilter({ ...filter, ...patch });
    setPages([]);
  }
  const filtered = Boolean(filter.source || filter.query || filter.day || filter.state);
  return (
    <div className="automations-plan-history" data-testid="automation-occurrence-history">
      <h1>{t.nav.activations}</h1>
      {planId ? <Button onClick={back}>返回计划目录</Button> : null}
      <search aria-label="筛选发生" className="hu-toolbar">
        <label>
          搜索发生 <input type="search" maxLength={256} value={filter.query} onChange={(event) => change({ query: event.currentTarget.value })} />
        </label>
        <label>
          来源{" "}
          <Select value={filter.source} onChange={(event) => change({ source: event.currentTarget.value })}>
            <option value="">全部来源</option>
            {[...new Set([...(page.data?.sources ?? []), ...(filter.source ? [filter.source] : [])])].map((source) => (
              <option key={source} value={source}>
                {source === "unknown" ? "未知来源" : planSourceName(source)}
              </option>
            ))}
          </Select>
        </label>
        <label>
          发生状态{" "}
          <Select
            value={filter.state}
            onChange={(event) => {
              const value = event.currentTarget.value;
              change({ state: value === "attention" || value === "" ? value : HistoryState.parse(value) });
            }}
          >
            <option value="">全部状态</option>
            <option value="attention">待处理</option>
            {HistoryState.options.map((state) => (
              <option key={state} value={state}>
                {occurrenceLabel[state]}
              </option>
            ))}
          </Select>
        </label>
        <CalendarDateField label="发生日期" showLabel disabled={!zone} {...(zone && { timeZone: zone })} value={filter.day || null} onChange={(value) => change({ day: value ?? "" })} />
      </search>
      <WorkbenchTimeZoneStatus status={settings} />
      <DataTable<HistoryRow>
        label={t.nav.activations}
        rows={page.error ? [] : (page.data?.rows ?? [])}
        rowKey={(row) => row.id}
        rowTestId="activation-row"
        onOpen={setSelected}
        selectedKey={selected?.id ?? null}
        loading={page.isPending}
        loadingLabel="正在读取激活记录…"
        empty={
          page.error ? (
            <EmptyState
              icon={CircleAlert}
              title={page.error.message}
              action={
                <Button icon={RotateCcw} controlSize="compact" variant="ghost" onClick={() => void page.refetch()}>
                  重试
                </Button>
              }
            />
          ) : filtered ? (
            <EmptyState
              icon={History}
              title="没有符合筛选的发生记录"
              action={
                <Button icon={X} controlSize="compact" variant="ghost" onClick={() => change(empty)}>
                  清除筛选
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={History}
              title={t.noActivations}
              action={
                !planId &&
                onCreatePlan && (
                  <Button icon={Plus} controlSize="compact" variant="ghost" onClick={onCreatePlan}>
                    新建计划
                  </Button>
                )
              }
            />
          )
        }
        columns={[
          {
            id: "title",
            header: "名称",
            width: 194,
            cell: (row) => (
              <div>
                <button type="button" className="automations-table-title" aria-haspopup="dialog" onClick={() => setSelected(row)}>
                  {row.title}
                </button>
                {row.counts ? <p className="automations-occurrence-counts">{t.summary(row.counts)}</p> : null}
              </div>
            ),
          },
          { id: "time", header: "时间", width: 184, className: "automations-table-time", cell: (row) => <time dateTime={row.at}>{formatMoment(row.at, zone)}</time> },
          { id: "trigger", header: "触发方式", width: 106, cell: (row) => <Badge>{row.trigger === "manual" ? "立即运行" : row.trigger === "scheduled" ? "按排期触发" : "来源事件"}</Badge> },
          {
            id: "state",
            header: "状态",
            width: 132,
            cell: (row) => (
              <div className="automations-occurrence-status">
                <Badge>{row.counts && row.state === "completed" ? "受理检查结束" : occurrenceLabel[row.state]}</Badge>
                {row.needsAttention ? <Badge tone="warning">子运行待处理</Badge> : null}
              </div>
            ),
          },
        ]}
        rowActionsWidth={96}
        rowActions={(row) => (
          <Button icon={ArrowUpRight} variant="ghost" controlSize="compact" aria-haspopup="dialog" aria-label={`查看 ${row.title}`} onClick={() => setSelected(row)}>
            查看
          </Button>
        )}
      />
      {pages.length || page.data?.next ? (
        <nav className="hu-toolbar" aria-label="发生记录分页">
          <Button disabled={!pages.length || page.isFetching} onClick={() => setPages(pages.slice(0, -1))}>
            上一页
          </Button>
          <Button
            disabled={!page.data?.next || page.isFetching}
            onClick={() => {
              if (page.data?.next) setPages([...pages, page.data.next]);
            }}
          >
            更早记录
          </Button>
        </nav>
      ) : null}
      <Dialog open={selected !== null} title={selected?.title ?? "运行详情"} wide testId="occurrence-inspector" onClose={() => setSelected(null)}>
        {selected ? <OccurrenceDetail key={selected.id} id={selected.id} {...(selected.terminalRunId && { terminalRunId: selected.terminalRunId })} onNavigate={onNavigate} /> : null}
      </Dialog>
    </div>
  );
}
