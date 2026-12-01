import { Button, Card } from "@huhu/ui";
import { useCapability, useWorkbenchTimeZone } from "@huhu/workbench";
import { Fragment, useState } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import type { OverviewActivity } from "../shared/overview.js";
import { shiftMonth, type ReportView } from "../shared/reports.js";
import { BudgetTotals } from "./Budgets.js";
import { DistributionChart, MonthlyTrend, categoryFilter, type OpenDrill } from "./ReportCharts.js";
import { RecordDrill, type Drill } from "./Reports.js";

export type CycleTarget = "fixed" | "loan";

export function OverviewReportCharts({ book, today, openReports }: { book: Book; today: string; openReports(): void }) {
  const [drill, setDrill] = useState<Drill | null>(null);
  const month = today.slice(0, 7);
  const from = shiftMonth(month, -5) + "-01";
  const result = useCapability<ReportView>("ledger.reports.query", { bookId: book.id, from, to: today, chartDetail: true });
  if (result.isPending) return <p role="status">正在读取近六个月的报表…</p>;
  if (result.isError) return <p role="alert">{result.error.message}</p>;
  const series = result.data.series.filter(({ count }) => count > 0);
  if (!series.length)
    return (
      <>
        <Card title="本月支出分类">
          <p className="ledger-card-empty">本月暂无支出分类。</p>
        </Card>
        <Card title="近六个月收支趋势" actions={<Button onClick={openReports}>查看报表</Button>}>
          <p className="ledger-card-empty">近六个月暂无流水。</p>
        </Card>
      </>
    );
  return (
    <>
      {series.map(({ currency, charts }) => {
        if (!charts) return null;
        const latest = charts.periods.at(-1);
        const open: OpenDrill = (title, filters) => setDrill({ title, filters: { ...filters, currency, offset: false } });
        return (
          <Fragment key={currency}>
            <DistributionChart
              id="overview-spending"
              compact
              title={`本月支出分类 · ${currency}`}
              currency={currency}
              entries={latest?.categories.filter(({ kind }) => kind === "expense") ?? []}
              open={(category) => open(category.label, { from: month + "-01", to: today, types: ["expense"], ...categoryFilter(category.id) })}
            />
            <Card title={`近六个月收支趋势 · ${currency}`} actions={<Button onClick={openReports}>查看报表</Button>}>
              <MonthlyTrend id="overview-trend" currency={currency} months={charts.months} open={open} compact />
            </Card>
          </Fragment>
        );
      })}
      {drill && <RecordDrill book={book} drill={drill} close={() => setDrill(null)} />}
    </>
  );
}

export function OverviewActivityCards({ book, openBudgets, openCycles }: { book: Book; openBudgets(): void; openCycles(target: CycleTarget): void }) {
  const { zone } = useWorkbenchTimeZone();
  const query = useCapability<z.infer<typeof OverviewActivity>>("ledger.overview.activity", { bookId: book.id });
  if (query.isPending) return <p role="status">正在读取预算和期次…</p>;
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  const { budgetTotals, recurring, loans } = query.data;
  const next = recurring.nextAt;
  const nextLabel =
    next &&
    zone &&
    new Intl.DateTimeFormat("zh-CN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zone,
    }).format(new Date(next));

  return (
    <div className="ledger-activity-cards">
      <Card title="当月预算" actions={<Button onClick={openBudgets}>查看本月预算</Button>}>
        {budgetTotals.length ? <BudgetTotals totals={budgetTotals} /> : <p>本月暂无预算。</p>}
      </Card>
      <Card title="固定收支下一期" actions={<Button onClick={() => openCycles("fixed")}>查看固定收支</Button>}>
        {next ? (
          <p>
            <time dateTime={next}>{nextLabel || next}</time> <span className="muted">{zone}</span>
          </p>
        ) : (
          <p>暂无已排定的下一期。</p>
        )}
        {(recurring.rules > 0 || recurring.failedPeriods > 0) && (
          <p className="muted">
            {recurring.enabled} 项启用 · {recurring.failedPeriods} 期需处理
          </p>
        )}
      </Card>
      <Card title="贷款补记" actions={<Button onClick={() => openCycles("loan")}>查看贷款补记</Button>}>
        {loans.count ? (
          <p>
            {loans.count} 项贷款 · 已补记 {loans.generated} / {loans.installments} 期
          </p>
        ) : (
          <p>暂无贷款。</p>
        )}
      </Card>
    </div>
  );
}
