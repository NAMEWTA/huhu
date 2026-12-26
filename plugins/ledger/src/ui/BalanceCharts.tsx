import { Card } from "@huhu/ui";
import { Button, Disclosure } from "@huhu/ui/controls";
import { useMemo, useCallback } from "react";
import { LedgerChart, ReportTable } from "./LedgerChart.js";
import { displayMoney } from "../shared/money.js";
import { cartesianOption, type ChartTheme } from "./report-chart-options.js";
import { type Charts, type OpenDrill, periodLabel, periodRange, AmountRow } from "./ReportCharts.js";
export function BalanceCharts({ currency, charts, open }: { currency: string; charts: Charts; open: OpenDrill }) {
  const dates = useMemo(() => charts.netWorth.map(({ date }) => date), [charts.netWorth]);
  const accounts = charts.accounts;
  const drill = (index: number, accountIndex?: number) => {
    const period = charts.periods[index];
    const account = accountIndex === undefined ? undefined : accounts[accountIndex];
    if (period)
      open(`${periodLabel(period)} ${account?.label ?? "净资产"}期间流水`, {
        ...periodRange(period),
        ...(account && { accountIds: [account.id] }),
      });
  };
  const buildAccounts = useCallback(
    (theme: ChartTheme) =>
      cartesianOption(
        theme,
        currency,
        dates,
        accounts.map(({ label: name, points }) => ({
          name,
          amounts: points.map(({ amountMinor }) => amountMinor),
        })),
        "line",
      ),
    [currency, dates, accounts],
  );
  const buildWorth = useCallback(
    (theme: ChartTheme) =>
      cartesianOption(
        theme,
        currency,
        dates,
        [
          {
            name: "资产净值",
            amounts: charts.netWorth.map(({ amountMinor }) => amountMinor),
            color: theme.accent,
            area: true,
          },
        ],
        "line",
      ),
    [currency, dates, charts.netWorth],
  );
  return (
    <div className="ledger-chart-grid">
      <Card title="账户余额变化">
        {dates.length === 1 ? (
          accounts.map(({ id, label, points }, i) => (
            <AmountRow
              key={id}
              label={label}
              amount={points[0]!.amountMinor}
              currency={currency}
              onClick={() => drill(0, i)}
            />
          ))
        ) : (
          <LedgerChart
            id="account-balances"
            build={buildAccounts}
            onSelect={({ dataIndex, seriesIndex }) => drill(dataIndex, seriesIndex)}
          />
        )}
        <Disclosure label="账户余额曲线数据" count={dates.length}>
          <ReportTable hideCaption title="账户余额曲线数据">
            <thead>
              <tr>
                <th scope="col">时点</th>
                {accounts.map(({ id, label }) => (
                  <th scope="col" key={id}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dates.map((date, index) => (
                <tr key={date}>
                  <th scope="row">{date}</th>
                  {accounts.map(({ id, label, points }, account) => (
                    <td key={id}>
                      <Button
                        variant="ghost"
                        aria-label={`${date} ${label} ${displayMoney(points[index]!.amountMinor, currency)}`}
                        onClick={() => drill(index, account)}
                      >
                        {displayMoney(points[index]!.amountMinor, currency)}
                      </Button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </Disclosure>
      </Card>
      <Card title="资产净值趋势">
        {dates.length === 1 ? (
          <AmountRow
            label={dates[0]!}
            amount={charts.netWorth[0]!.amountMinor}
            currency={currency}
            onClick={() => drill(0)}
          />
        ) : (
          <LedgerChart id="net-worth" build={buildWorth} onSelect={({ dataIndex }) => drill(dataIndex)} />
        )}
        <Disclosure label="资产净值曲线数据" count={dates.length}>
          <ReportTable hideCaption title="资产净值曲线数据">
            <thead>
              <tr>
                <th scope="col">时点</th>
                <th scope="col">资产</th>
                <th scope="col">负债</th>
                <th scope="col">净资产</th>
              </tr>
            </thead>
            <tbody>
              {charts.netWorth.map(({ date, assetsMinor, liabilitiesMinor, amountMinor }, index) => (
                <tr key={date}>
                  <th scope="row">
                    <Button variant="ghost" onClick={() => drill(index)}>
                      {date}
                    </Button>
                  </th>
                  <td>{displayMoney(assetsMinor, currency)}</td>
                  <td>{displayMoney(liabilitiesMinor, currency)}</td>
                  <td>{displayMoney(amountMinor, currency)}</td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </Disclosure>
      </Card>
    </div>
  );
}
