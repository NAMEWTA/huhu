import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Card } from "@huhu/ui";
import { Button, Disclosure } from "@huhu/ui/controls";
import { useCapability, useWorkbenchTimeZone } from "@huhu/workbench";
import { Fragment } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import type { OverviewActivity } from "../shared/overview.js";
import { shiftMonth, type ReportView } from "../shared/reports.js";
import { displayGroupedMoney } from "../shared/money.js";
import { BudgetTotals } from "./Budgets.js";
import { MonthlyTrend, categoryFilter, type OpenDrill } from "./ReportCharts.js";
import { useRecordDrill } from "./Reports.js";

export type CycleTarget = "fixed" | "loan";

type Category = ReportView["series"][number]["categories"][number];
function Spending({
  currency,
  title,
  entries,
  open,
}: {
  currency: Book["defaultCurrency"];
  title: string;
  entries: Category[];
  open(category: Category): void;
}) {
  // 引擎已按原始金额降序排列，筛选支出不改变顺序。
  const largest = BigInt(entries[0]?.amountMinor ?? "0");
  function list(rows: Category[]) {
    return (
      <ul className="ledger-spending">
        {rows.map((category) => (
          <li key={category.id}>
            <Button layout="item" variant="ghost" title={category.label} onClick={() => open(category)}>
              <span className="ledger-overview-label">
                <span>{category.label}</span>
              </span>
              <small>{category.count} 笔</small>
              {entries.length > 1 && largest > 0n && (
                <progress aria-hidden max={10000} value={Number((BigInt(category.amountMinor) * 10000n) / largest)} />
              )}
              <span className="ledger-amount">{displayGroupedMoney(category.amountMinor, currency)}</span>
            </Button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <Card title={title}>
      {entries.length ? list(entries.slice(0, 5)) : <p className="muted">此期间没有支出。</p>}
      {entries.length > 5 && (
        <Disclosure label="其余支出分类" count={entries.length - 5}>
          {list(entries.slice(5))}
        </Disclosure>
      )}
    </Card>
  );
}

export function OverviewReportCharts({
  book,
  today,
  label,
  openReports,
}: {
  book: Book;
  today: string;
  label: string;
  openReports(): void;
}) {
  const { showDrill, drillDialog } = useRecordDrill(book);
  const month = today.slice(0, 7);
  const from = shiftMonth(month, -5) + "-01";
  const result = useCapability<ReportView>("ledger.reports.query", {
    bookId: book.id,
    from,
    to: today,
    chartDetail: true,
  });
  if (result.isPending) return <p role="status">正在读取近六个月的报表…</p>;
  if (result.isError) return <p role="alert">{result.error.message}</p>;
  const series = result.data.series.filter(({ count }) => count > 0);
  if (!series.length)
    return (
      <>
        <Card title={label + "支出分类"}>
          <p className="muted">{label}暂无支出分类。</p>
        </Card>
        <Card
          title="近六个月收支趋势"
          metadata={
            <Button variant="ghost" controlSize="compact" onClick={openReports}>
              查看报表
            </Button>
          }
        >
          <p className="muted">近六个月暂无流水。</p>
        </Card>
      </>
    );
  return (
    <>
      {series.map(({ currency, charts }) => {
        if (!charts) return null;
        const latest = charts.periods.at(-1);
        const open: OpenDrill = (title, filters) =>
          showDrill({ title, filters: { ...filters, currency, offset: false } });
        return (
          <Fragment key={currency}>
            <Spending
              title={label + "支出分类 · " + currency}
              currency={currency}
              entries={latest?.categories.filter(({ kind }) => kind === "expense") ?? []}
              open={(category) =>
                open(category.label, {
                  from: month + "-01",
                  to: today,
                  types: ["expense"],
                  ...categoryFilter(category.id),
                })
              }
            />
            <Card
              title={`近六个月收支趋势 · ${currency}`}
              metadata={
                <Button variant="ghost" controlSize="compact" onClick={openReports}>
                  查看报表
                </Button>
              }
            >
              <MonthlyTrend id="overview-trend" currency={currency} months={charts.months} open={open} compact />
            </Card>
          </Fragment>
        );
      })}
      {drillDialog}
    </>
  );
}

export function OverviewActivityCards({
  book,
  openBudgets,
  openCycles,
}: {
  book: Book;
  openBudgets(): void;
  openCycles(target: CycleTarget): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const query = useCapability<z.infer<typeof OverviewActivity>>("ledger.overview.activity", { bookId: book.id });
  if (query.isPending) return <p role="status">正在读取预算和期次…</p>;
  if (query.isError) return <p role="alert">{query.error.message}</p>;
  const { budgetTotals, recurring, loans } = query.data;
  const next = recurring.nextAt;

  return (
    <div className="ledger-activity-cards">
      <Card
        title="当月预算"
        metadata={
          <Button variant="ghost" controlSize="compact" onClick={openBudgets}>
            查看本月预算
          </Button>
        }
      >
        {budgetTotals.length ? <BudgetTotals totals={budgetTotals} /> : <p className="muted">本月暂无预算。</p>}
      </Card>
      <Card
        title="固定收支下一期"
        metadata={
          <Button variant="ghost" controlSize="compact" onClick={() => openCycles("fixed")}>
            查看固定收支
          </Button>
        }
      >
        {next ? (
          <p>
            <time dateTime={next}>{formatVaultInstant(next, zone)}</time>
          </p>
        ) : (
          <p className="muted">暂无已排定的下一期。</p>
        )}
        {(recurring.rules > 0 || recurring.failedPeriods > 0) && (
          <p className="muted">
            {recurring.enabled} 项启用 · {recurring.failedPeriods} 期需处理
          </p>
        )}
      </Card>
      <Card
        title="贷款补记"
        metadata={
          <Button variant="ghost" controlSize="compact" onClick={() => openCycles("loan")}>
            查看贷款补记
          </Button>
        }
      >
        {loans.count ? (
          <p>
            {loans.count} 项贷款 · 已补记 {loans.generated} / {loans.installments} 期
          </p>
        ) : (
          <p className="muted">暂无贷款。</p>
        )}
      </Card>
    </div>
  );
}
