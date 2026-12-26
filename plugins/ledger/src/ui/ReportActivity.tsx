import { Card } from "@huhu/ui";
import { useMemo } from "react";
import type { ReportView } from "../shared/reports.js";
import {
  CategoryTable,
  CategoryTrend,
  DailyFlow,
  DistributionChart,
  MonthlyTrend,
  categoryFilter,
  activeMonths,
  type OpenDrill,
} from "./ReportCharts.js";

type Flow = ReportView["series"][number];

export function ReportActivity({ row, open }: { row: Flow; open: OpenDrill }) {
  const { currency, charts } = row;
  const { periods, expenses, directions } = useMemo(() => {
    const periods =
      charts?.periods.map(({ from, to, categories }) => ({
        from,
        to,
        categories: categories.filter((item) => item.kind === "expense"),
      })) ?? [];
    const expenses = row.categories.filter((category) => category.kind === "expense");
    const directions = (["income", "expense"] as const).map((kind) => ({
      kind,
      label: kind === "income" ? "收入" : "支出",
      categories: kind === "expense" ? expenses : row.categories.filter((category) => category.kind === "income"),
      accounts: row.accounts
        .map((account) => ({ ...account, amountMinor: kind === "income" ? account.incomeMinor : account.expenseMinor }))
        .filter((account) => account.amountMinor !== "0"),
    }));
    return { periods, expenses, directions };
  }, [row, charts]);
  if (!row.count)
    return (
      <Card title="收支趋势">
        <p className="ledger-card-empty" role="status">
          所选期间没有流水。
        </p>
      </Card>
    );
  const spending = periods.filter((period) => period.categories.length);
  const compareMonths = charts && activeMonths(charts.months).length > 1;
  const openCategory = (category: { label: string; id: string | null }, { from, to }: { from: string; to: string }) =>
    open(category.label, { from, to, types: ["expense"], ...categoryFilter(category.id) });
  const daily = <DailyFlow days={row.days} currency={currency} open={open} />;
  return (
    <>
      <div className="ledger-chart-grid">
        <Card title={compareMonths ? "收支趋势" : "每日收支"}>
          {!compareMonths && daily}
          {charts && <MonthlyTrend id="monthly-trend" currency={currency} months={charts.months} open={open} />}
          {spending.length === 1 && <CategoryTable periods={spending} currency={currency} open={openCategory} />}
        </Card>
        {spending.length > 1 && (
          <CategoryTrend
            id="period-spending"
            currency={currency}
            categories={expenses}
            periods={periods}
            open={openCategory}
          />
        )}
      </div>
      {compareMonths && <Card title="每日收支">{daily}</Card>}
      {row.categories.length > 0 && (
        <div className="ledger-chart-grid ledger-distributions">
          {directions.map(
            ({ kind, label, categories }) =>
              categories.length > 0 && (
                <DistributionChart
                  key={kind}
                  id={"category-" + kind}
                  title={label + "分类分布"}
                  currency={currency}
                  entries={categories}
                  open={(category) => open(category.label, { types: [kind], ...categoryFilter(category.id) })}
                />
              ),
          )}
          {directions.map(
            ({ kind, label, accounts }) =>
              accounts.length > 0 && (
                <DistributionChart
                  key={"account-" + kind}
                  id={"account-" + kind}
                  title={label + "账户分布"}
                  currency={currency}
                  entries={accounts}
                  open={(account) => open(account.label, { types: [kind], accountIds: [account.id] })}
                />
              ),
          )}
        </div>
      )}
    </>
  );
}
