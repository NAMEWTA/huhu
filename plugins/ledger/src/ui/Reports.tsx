import { ledgerBusinessDate } from "@huhu/contracts";
import { DialogPresence, Banner, Button, CalendarDateRangeField, Card, ChoiceSwitch, Dialog, Select, useRetainedValue } from "@huhu/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCapability, useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { useContext, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Book } from "../shared/books.js";
import type { RecordFilters, RecordsPage } from "../shared/entries.js";
import { calendarMonth, HolidayData, ReportQuery, type ReportView } from "../shared/reports.js";
import { PeriodReview } from "./FinancialNotes.js";
import { LedgerLayout, LedgerNavigationContext } from "./LedgerLayout.js";
import { LedgerMoneySummary, RecordAmount, ledgerDatePresets, ledgerMonthRange } from "./presentation.js";
import { LedgerChart, ReportTable } from "./LedgerChart.js";
import { BalanceCharts, CategoryTrend, DistributionChart, HealthChart, MonthlyTrend, categoryFilter } from "./ReportCharts.js";
import { cartesianOption } from "./report-chart-options.js";
import { displayMoney, LedgerField, useLedgerAction } from "./primitives.js";

type Currency = ReportView["currencies"][number];
type Filter = { currency: Currency; includeOffset: boolean };
export type Drill = { title: string; filters: RecordFilters };
const day = 86_400_000;

function useScope(book: Book) {
  const settings = useWorkbenchTimeZone();
  const { lastKnownZone: zone } = settings;
  const today = zone ? ledgerBusinessDate(new Date().toISOString(), zone) : "";
  const [scope, setScope] = useState<Filter>({ currency: book.defaultCurrency, includeOffset: false });
  return { today, zone, settings, scope, setScope };
}

function ScopeFields({ scope, setScope, currencies }: { scope: Filter; setScope(scope: Filter): void; currencies: Currency[] }) {
  return (
    <LedgerField label="报表币种">
      <Select
        value={scope.currency}
        onChange={(event) => {
          const currency = currencies.find((value) => value === event.currentTarget.value);
          if (currency) setScope({ ...scope, currency });
        }}
      >
        {currencies.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </Select>
    </LedgerField>
  );
}

function OffsetSwitch({ scope, setScope }: { scope: Filter; setScope(scope: Filter): void }) {
  return (
    <div className="ledger-option">
      <ChoiceSwitch label="包含已平账流水" checked={scope.includeOffset} onChange={(includeOffset) => setScope({ ...scope, includeOffset })} />
      <span aria-hidden>包含已平账流水</span>
    </div>
  );
}

function RecordDrill({ book, controller }: { book: Book; controller: Ref<(drill: Drill) => void> }) {
  const [drill, setDrill] = useState<Drill | null>(null);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  useImperativeHandle(
    controller,
    () => (next: Drill) => {
      setDrill(next);
      setPage(1);
      setOpen(true);
    },
    [],
  );
  const data = useCapability<RecordsPage>("ledger.records.list", { bookId: book.id, filters: drill?.filters, page }, { enabled: open });
  return (
    <Dialog open={open} title={drill?.title ?? "流水明细"} wide onClose={() => setOpen(false)} onClosed={() => setDrill(null)}>
      {data.isPending ? <p role="status">正在读取明细…</p> : null}
      {data.error ? <p role="alert">{data.error.message}</p> : null}
      {data.data && drill ? (
        <>
          <p role="status">{data.data.total} 笔</p>
          <ReportTable title={drill.title}>
            <thead>
              <tr>
                <th scope="col">业务日期</th>
                <th scope="col">事项</th>
                <th scope="col">金额</th>
              </tr>
            </thead>
            <tbody>
              {data.data.rows.map(({ businessDate, title, record }) => (
                <tr key={record.id} data-row-key={record.id}>
                  <td>{businessDate}</td>
                  <th scope="row">{title}</th>
                  <td className="ledger-amount">
                    <RecordAmount record={record} />
                  </td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
          {data.data.total > data.data.pageSize ? (
            <nav className="hu-toolbar" aria-label="流水明细分页">
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                上一页
              </Button>
              <Button disabled={page * data.data.pageSize >= data.data.total} onClick={() => setPage(page + 1)}>
                下一页
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </Dialog>
  );
}

export function useRecordDrill(book: Book) {
  const controller = useRef<((drill: Drill) => void) | null>(null);
  return {
    showDrill: (drill: Drill) => controller.current?.(drill),
    drillDialog: <RecordDrill book={book} controller={controller} />,
  };
}

export function LedgerReports({ book, readOnly, openResource }: { book: Book; readOnly: boolean; openResource(path: string): void }) {
  const { today, zone, settings, scope, setScope } = useScope(book);
  const [selectedDates, setDates] = useState<{ from: string; to: string } | null>();
  const navigation = useContext(LedgerNavigationContext);
  const dates = selectedDates ?? (today ? ledgerMonthRange(today, selectedDates === null ? undefined : navigation?.month) : { from: "", to: "" });
  const { showDrill, drillDialog } = useRecordDrill(book);
  const [review, setReview] = useState(false);
  const input = { bookId: book.id, ...dates, ...scope, chartDetail: true };
  const valid = Boolean(zone) && ReportQuery.safeParse(input).success;
  const result = useCapability<ReportView>("ledger.reports.query", input, { enabled: valid });
  const row = result.data?.series[0];
  const summary = useRetainedValue(row);
  const currencies = result.data?.currencies ?? [scope.currency];
  const filters: RecordFilters = { ...dates, currency: scope.currency, ...(!scope.includeOffset && { offset: false }) };
  const open = (title: string, extra: RecordFilters = {}) => showDrill({ title, filters: { ...filters, ...extra } });
  const charts = row?.charts;
  const recent = row?.days.slice(-10) ?? [];
  if (!zone) return <WorkbenchTimeZoneStatus status={settings} />;
  return (
    <LedgerLayout
      title="报表"
      actions={<Button onClick={() => setReview(true)}>期间复盘</Button>}
      toolbarStart={
        <search aria-label="筛选报表" className="ledger-report-filters">
          <WorkbenchTimeZoneStatus status={settings} />
          <CalendarDateRangeField label="报表期间" showLabel timeZone={zone} disabled={!settings.zone} value={selectedDates === null ? null : dates} onChange={setDates} presets={ledgerDatePresets(today)} />
          <ScopeFields scope={scope} setScope={setScope} currencies={currencies} />
        </search>
      }
      toolbarEnd={
        <>
          <span className="muted">业务时区 {zone}</span>
          <OffsetSwitch scope={scope} setScope={setScope} />
        </>
      }
    >
      <DialogPresence>
        {(presentation) => review && <PeriodReview presentation={presentation} book={book} readOnly={readOnly} initial={{ ...dates, ...scope }} currencies={currencies} close={() => setReview(false)} openResource={openResource} />}
      </DialogPresence>
      {!valid ? <Banner tone="danger">请选择顺序正确且不超过 366 天的期间。</Banner> : null}
      {valid && result.isPending ? <Banner tone="blue">正在计算报表…</Banner> : null}
      {result.error ? <Banner tone="danger">{result.error.message}</Banner> : null}
      {summary && (
        <div hidden={!row || !valid || result.isError}>
          <LedgerMoneySummary
            label="期间"
            currency={summary.currency}
            incomeMinor={summary.incomeMinor}
            expenseMinor={summary.expenseMinor}
            netMinor={(BigInt(summary.incomeMinor) - BigInt(summary.expenseMinor)).toString()}
            onOpen={(key) => {
              if (key === "net") open("期间收支明细", { types: ["income", "expense"] });
              else if (key !== "assets") open(key === "income" ? "收入明细" : "支出明细", { types: [key] });
            }}
          />
        </div>
      )}
      {row ? (
        <>
          {row.count ? (
            <>
              <div className="hu-toolbar">
                <Button onClick={() => open("收入明细", { types: ["income"] })}>查看收入明细</Button>
                <Button onClick={() => open("支出明细", { types: ["expense"] })}>查看支出明细</Button>
                <Button onClick={() => open("转账明细", { types: ["transfer"] })}>查看转账明细</Button>
              </div>
              <div className="ledger-chart-grid">
                {charts && (
                  <>
                    <Card title="收支趋势">
                      <MonthlyTrend id="monthly-trend" currency={row.currency} months={charts.months} open={open} />
                    </Card>
                    <CategoryTrend
                      id="period-spending"
                      currency={row.currency}
                      categories={row.categories.filter(({ kind }) => kind === "expense")}
                      periods={charts.periods.map((period) => ({ ...period, categories: period.categories.filter(({ kind }) => kind === "expense") }))}
                      open={(category, { from, to }) => open(category.label, { from, to, types: ["expense"], ...categoryFilter(category.id) })}
                    />
                  </>
                )}
              </div>
              <Card title="每日收支">
                <LedgerChart
                  id="daily-flow"
                  compact
                  build={(theme) => {
                    return cartesianOption(
                      theme,
                      row.currency,
                      recent.map(({ date }) => date),
                      [
                        { name: "收入", amounts: recent.map(({ incomeMinor }) => incomeMinor), color: theme.income },
                        { name: "支出", amounts: recent.map(({ expenseMinor }) => expenseMinor), color: theme.expense },
                      ],
                      "bar",
                    );
                  }}
                  onSelect={({ dataIndex }) => {
                    const entry = recent[dataIndex];
                    if (entry) open(`${entry.date} 流水`, { from: entry.date, to: entry.date });
                  }}
                />
                <details>
                  <summary>每日收支数据</summary>
                  <ReportTable title="有流水的业务日期">
                    <thead>
                      <tr>
                        <th scope="col">日期</th>
                        <th scope="col">收入</th>
                        <th scope="col">支出</th>
                      </tr>
                    </thead>
                    <tbody>
                      {row.days.map((entry) => (
                        <tr key={entry.date}>
                          <th scope="row">
                            <Button variant="ghost" onClick={() => open(`${entry.date} 流水`, { from: entry.date, to: entry.date })}>
                              {entry.date}
                            </Button>
                          </th>
                          <td>{displayMoney(entry.incomeMinor, row.currency)}</td>
                          <td>{displayMoney(entry.expenseMinor, row.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </ReportTable>
                </details>
              </Card>
              <div className="ledger-chart-grid">
                {(["income", "expense"] as const).map((kind) => (
                  <DistributionChart
                    key={kind}
                    id={`category-${kind}`}
                    title={kind === "income" ? "收入分类分布" : "支出分类分布"}
                    currency={row.currency}
                    entries={row.categories.filter((category) => category.kind === kind)}
                    open={(category) => open(category.label, { types: [kind], ...categoryFilter(category.id) })}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="ledger-chart-grid">
              <Card title="收支趋势">
                <p className="ledger-card-empty" role="status">
                  所选期间没有流水。
                </p>
              </Card>
              <Card title="每日收支">
                <p className="ledger-card-empty">所选期间没有收支数据。</p>
              </Card>
            </div>
          )}
          <div className="ledger-chart-grid">
            {(["income", "expense"] as const).map((kind) => (
              <DistributionChart
                key={kind}
                id={`account-${kind}`}
                title={kind === "income" ? "收入账户分布" : "支出账户分布"}
                currency={row.currency}
                entries={row.accounts.map((account) => ({ ...account, amountMinor: kind === "income" ? account.incomeMinor : account.expenseMinor })).filter(({ amountMinor }) => amountMinor !== "0")}
                open={(account) => open(account.label, { types: [kind], accountIds: [account.id] })}
              />
            ))}
          </div>
          {charts && <BalanceCharts currency={row.currency} charts={charts} open={open} />}
          <Card title="账户分布与余额">
            <ReportTable title="期末账户余额">
              <thead>
                <tr>
                  <th scope="col">账户</th>
                  <th scope="col">期间流水</th>
                  <th scope="col">余额</th>
                </tr>
              </thead>
              <tbody>
                {row.accounts.map((account) => (
                  <tr key={account.id}>
                    <th scope="row">
                      <Button variant="ghost" onClick={() => open(account.label, { accountIds: [account.id] })}>
                        {account.label}
                      </Button>
                    </th>
                    <td>{account.count} 笔</td>
                    <td>{displayMoney(account.balanceMinor, row.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </ReportTable>
          </Card>
          {charts && (
            <div className="ledger-chart-grid">
              <HealthChart id="health-overview" title="财务健康评估" metrics={charts.health} />
              <HealthChart id="health-period" title="期间财务健康" metrics={charts.periodHealth} />
            </div>
          )}
          <p>储蓄能力 {row.savingsScore === null ? "数据不足" : `${row.savingsScore} / 100`}</p>
        </>
      ) : null}
      {drillDialog}
    </LedgerLayout>
  );
}

export function LedgerCalendar({ book, readOnly }: { book: Book; readOnly: boolean }) {
  const { today, zone, settings, scope, setScope } = useScope(book);
  const navigation = useContext(LedgerNavigationContext);
  const [selectedMonth, setMonth] = useState<string>(navigation?.month ?? "");
  const [pickedDate, setSelectedDate] = useState<string>();
  const month = selectedMonth || (today ? today.slice(0, 7) : "1970-01");
  const selectedDate = pickedDate ?? today;
  const { showDrill, drillDialog } = useRecordDrill(book);
  const [feedback, setFeedback] = useState("");
  const action = useLedgerAction();
  const dates = calendarMonth(month);
  const date = selectedDate.startsWith(month) ? selectedDate : dates.from;
  const year = month.slice(0, 4);
  const holiday = useCapability<HolidayData | null>("ledger.calendar.holidays", { bookId: book.id, year }, { enabled: !!zone });
  const report = useCapability<ReportView>("ledger.reports.query", { bookId: book.id, ...dates, ...scope }, { enabled: !!zone });
  const dayFilters: RecordFilters = { from: date, to: date, currency: scope.currency, ...(!scope.includeOffset && { offset: false }) };
  const records = useCapability<RecordsPage>("ledger.records.list", { bookId: book.id, filters: dayFilters, pageSize: 5 }, { enabled: !!zone });
  const days = new Map(report.data?.series[0]?.days.map((row) => [row.date, row]));
  const holidays = new Map(holiday.data?.entries.map((row) => [row.date, row]));
  const first = Date.parse(dates.from);
  const before = (new Date(first).getUTCDay() + 6) % 7;
  const count = Number(dates.to.slice(-2));
  const cells = Array.from({ length: Math.ceil((before + count) / 7) * 7 }, (_, i) => (i < before || i >= before + count ? null : new Date(first + (i - before) * day).toISOString().slice(0, 10)));

  if (!zone) return <WorkbenchTimeZoneStatus status={settings} />;

  function step(delta: number) {
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth() + delta);
    const selected = next.toISOString().slice(0, 7);
    setMonth(selected);
    navigation?.selectMonth(selected);
    setFeedback("");
  }
  async function importHolidays(file: File) {
    setFeedback("");
    try {
      if (file.size > 512_000) throw new Error("节假日年份文件最多 512 KB");
      const data = HolidayData.parse(JSON.parse(await file.text()));
      if (data.year !== year) throw new Error(`请选择 ${year} 年的节假日文件`);
      if (await action.run("ledger.calendar.importHolidays", { bookId: book.id, expectedRevision: book.revision, data })) setFeedback(`${year} 年节假日已保存`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "无法读取节假日文件");
    }
  }

  return (
    <LedgerLayout
      title="日历"
      toolbarStart={
        <>
          <Button
            data-control-hit-box=""
            onClick={() => {
              setMonth(today.slice(0, 7));
              navigation?.selectMonth(undefined);
              setSelectedDate(today);
              setFeedback("");
            }}
          >
            本月
          </Button>
          <ScopeFields scope={scope} setScope={setScope} currencies={report.data?.currencies ?? [scope.currency]} />
        </>
      }
      toolbarEnd={<OffsetSwitch scope={scope} setScope={setScope} />}
    >
      {report.error || holiday.error || action.error ? <Banner tone="danger">{report.error?.message ?? holiday.error?.message ?? action.error}</Banner> : null}
      <div className="ledger-calendar-grid">
        <Card
          title={month + " 业务日历"}
          metadata={
            <div className="ledger-calendar-navigation">
              <Button data-control-hit-box="" icon={ChevronLeft} aria-label="上个月" onClick={() => step(-1)} />
              <Button data-control-hit-box="" icon={ChevronRight} aria-label="下个月" onClick={() => step(1)} />
            </div>
          }
        >
          <ReportTable title={month + " 业务日历"} hideCaption>
            <thead>
              <tr>
                {["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map((value) => (
                  <th key={value} scope="col">
                    {value}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: cells.length / 7 }, (_, i) => (
                <tr key={i}>
                  {cells.slice(i * 7, i * 7 + 7).map((cellDate, column) => {
                    const activity = cellDate ? days.get(cellDate) : undefined;
                    const marking = cellDate ? holidays.get(cellDate) : undefined;
                    return (
                      <td key={cellDate ?? column} data-calendar-selected={cellDate === date || undefined}>
                        {cellDate ? (
                          <>
                            <Button
                              data-control-hit-box=""
                              variant={cellDate === today ? "secondary" : "ghost"}
                              controlSize="compact"
                              aria-label={cellDate}
                              aria-pressed={cellDate === date}
                              aria-current={cellDate === today ? "date" : undefined}
                              onClick={() => setSelectedDate(cellDate)}
                            >
                              {Number(cellDate.slice(-2))}
                            </Button>
                            {marking ? (
                              <small>
                                {marking.name}
                                {marking.isWorkday ? " · 工作日" : ""}
                              </small>
                            ) : null}
                            {activity ? <p>{activity.count} 笔</p> : null}
                          </>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </Card>
        <Card
          title={`${date} 流水`}
          actions={
            records.data && records.data.total > 0 ? (
              <Button data-control-hit-box="" onClick={() => showDrill({ title: `${date} 流水`, filters: dayFilters })}>
                查看当日完整流水
              </Button>
            ) : null
          }
        >
          {records.isPending ? <Banner tone="blue">正在读取当日流水…</Banner> : null}
          {records.isError ? <Banner tone="danger">{records.error.message}</Banner> : null}
          {records.data &&
            (records.data.rows.length ? (
              <dl className="ledger-money-list">
                {records.data.rows.map(({ title, record }) => (
                  <div key={record.id}>
                    <dt>{title}</dt>
                    <dd className="ledger-amount">
                      <RecordAmount record={record} />
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="ledger-card-empty">当日没有流水。</p>
            ))}
        </Card>
      </div>
      <Card title="离线节假日">
        <div className="hu-stack">
          {holiday.isPending ? <Banner tone="blue">正在读取节假日…</Banner> : null}
          {holiday.data === null ? <p className="muted">{year} 年节假日未配置</p> : null}
          {holiday.data ? (
            <p className="muted">
              {year} 年节假日 · {holiday.data.source}
            </p>
          ) : null}
          {!readOnly && book.status === "active" ? (
            <LedgerField label="导入离线节假日 JSON">
              <input
                type="file"
                accept=".json,application/json"
                disabled={action.working}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void importHolidays(file);
                }}
              />
            </LedgerField>
          ) : null}
          {feedback ? <Banner tone="blue">{feedback}</Banner> : null}
        </div>
      </Card>
      {drillDialog}
    </LedgerLayout>
  );
}
