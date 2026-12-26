import { Field, DialogPresence, type DialogPresentation, Banner, Button, Card, Dialog, Select } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { useCapability } from "@huhu/workbench";
import { Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Book } from "../shared/books.js";
import type { BudgetDetail, BudgetOverview } from "../shared/budgets.js";
import { BudgetEditor, BudgetCopy, monthOptions } from "./BudgetForms.js";
import type { AccountsView } from "../shared/entries.js";
import { LedgerLayout } from "./LedgerLayout.js";
import { FinancialNotesButton } from "./FinancialNotes.js";
import { CategoryTrend, DistributionChart } from "./ReportCharts.js";
import { currencies, displayMoney } from "./primitives.js";

const pageSize = 10;
const budgetKind = (type: "fixed" | "free", direction?: "income" | "expense") =>
  type === "free" ? "自由预算" : direction === "income" ? "固定收入预算" : "固定支出预算";
type Filter = { year: string; month: string; currency: string };
type Progress = BudgetOverview["budgets"][number];
type BudgetDialog =
  | { kind: "detail"; budget: Progress }
  | { kind: "edit"; budgets: Progress[]; revision: string }
  | { kind: "copy"; revision: string };

export function BudgetTotals({ totals }: { totals: BudgetOverview["totals"] }) {
  return (
    <ul className="ledger-budget-totals">
      {totals.map(({ type, direction, currency, actualMinor, limitMinor }) => (
        <li key={`${type}/${direction}/${currency}`}>
          <span>{budgetKind(type, direction)}</span>
          <strong>
            {displayMoney(actualMinor, currency)} / {displayMoney(limitMinor, currency)}
          </strong>
        </li>
      ))}
    </ul>
  );
}

function BudgetProgress({ budget }: { budget: Progress }) {
  const { definition, actualMinor, limitMinor, remainingMinor, count } = budget;
  const ratio = (BigInt(actualMinor) * 100n) / BigInt(limitMinor);
  const difference = BigInt(remainingMinor);
  const income = definition.type === "fixed" && definition.direction === "income";
  const label = income ? (difference < 0n ? "超过目标" : "距目标") : difference < 0n ? "已超支" : "剩余";
  const actual = displayMoney(actualMinor, definition.currency);
  const limit = displayMoney(limitMinor, definition.currency);
  const remaining = displayMoney((difference < 0n ? -difference : difference).toString(), definition.currency);
  return (
    <div className="ledger-budget-progress">
      <progress
        max={100}
        value={Number(ratio > 100n ? 100n : ratio)}
        aria-label={`${definition.name}的预算进度`}
        aria-valuetext={`${actual} / ${limit}，${label} ${remaining}`}
      />
      <span>
        {actual} / {limit}
      </span>
      <small className="muted">
        {label} {remaining} · {count} 笔
      </small>
    </div>
  );
}

export function LedgerBudgets({
  book,
  readOnly,
  openResource,
}: {
  book: Book;
  readOnly: boolean;
  openResource(path: string): void;
}) {
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  if (!accounts.data)
    return (
      <LedgerLayout title="预算">
        {accounts.error ? (
          <Banner tone="danger">{accounts.error.message}</Banner>
        ) : (
          <Banner tone="blue">正在读取预算设置…</Banner>
        )}
      </LedgerLayout>
    );
  return <BudgetPage book={book} readOnly={readOnly} view={accounts.data} openResource={openResource} />;
}

function BudgetPage({
  book,
  view,
  readOnly,
  openResource,
}: {
  book: Book;
  view: AccountsView;
  readOnly: boolean;
  openResource(path: string): void;
}) {
  const fieldId = useId();
  const current = view.businessDate.slice(0, 7);
  const [filter, setFilter] = useState<Filter>({ year: current.slice(0, 4), month: current.slice(5), currency: "" });
  const [year, setYear] = useState(filter.year);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [dialog, setDialog] = useState<BudgetDialog>();
  const [notice, setNotice] = useState("");
  const base = { bookId: book.id, year: filter.year, ...(filter.month && { month: filter.month }) };
  const all = useCapability<BudgetOverview>("ledger.budgets.list", base);
  const query = { ...base, ...(filter.currency && { currency: filter.currency }) };
  const { isError, error } = all;
  const data =
    filter.currency && all.data
      ? {
          ...all.data,
          budgets: all.data.budgets.filter(({ definition }) => definition.currency === filter.currency),
          totals: all.data.totals.filter(({ currency }) => currency === filter.currency),
        }
      : all.data;
  const locked = readOnly || book.status !== "active";
  const period = `${filter.year}-${filter.month || current.slice(5)}`;
  const chosen = data?.budgets.filter(({ id }) => selected.has(id)) ?? [];
  const options = [
    ...new Set([
      ...currencies,
      book.defaultCurrency,
      ...view.accounts.map(({ currency }) => currency),
      ...(all.data?.totals.map(({ currency }) => currency) ?? []),
      ...[filter.currency].filter(Boolean),
    ]),
  ];

  function change(next: Partial<Filter>) {
    setFilter((previous) => ({ ...previous, ...next }));
    setSelected(new Set());
    setNotice("");
  }

  function edit(budgets: Progress[]) {
    if (data) {
      setNotice("");
      setDialog({ kind: "edit", budgets, revision: data.revision });
    }
  }

  return (
    <LedgerLayout
      title="预算"
      actions={
        <Button icon={Plus} variant="primary" disabled={locked || !data} onClick={() => edit([])}>
          新增预算
        </Button>
      }
      toolbarEnd={
        <Button
          disabled={locked || !data}
          onClick={() => {
            if (data) setDialog({ kind: "copy", revision: data.revision });
          }}
        >
          跨月复制
        </Button>
      }
      toolbarStart={
        <form
          className="hu-toolbar"
          aria-label="筛选预算"
          onSubmit={(event) => {
            event.preventDefault();
            if (/^\d{4}$/.test(year)) change({ year });
          }}
        >
          <Field htmlFor={fieldId + "-year"} label="预算年份">
            <input
              id={fieldId + "-year"}
              inputMode="numeric"
              required
              pattern="[0-9]{4}"
              maxLength={4}
              value={year}
              onChange={(event) => setYear(event.currentTarget.value)}
              onBlur={() => {
                if (year !== filter.year && /^\d{4}$/.test(year)) change({ year });
                else setYear(filter.year);
              }}
            />
          </Field>
          <Field htmlFor={fieldId + "-month"} label="预算月份">
            <Select
              id={fieldId + "-month"}
              value={filter.month}
              onChange={(event) => change({ month: event.currentTarget.value })}
            >
              <option value="">全年</option>
              {monthOptions}
            </Select>
          </Field>
          <Field htmlFor={fieldId + "-currency"} label="预算币种">
            <Select
              id={fieldId + "-currency"}
              value={filter.currency}
              onChange={(event) => change({ currency: event.currentTarget.value })}
            >
              <option value="">全部币种</option>
              {options.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </Select>
          </Field>
        </form>
      }
    >
      {notice && <Banner tone="blue">{notice}</Banner>}
      {isError ? (
        <Banner tone="danger">{error.message}</Banner>
      ) : !data ? (
        <Banner tone="blue">正在读取预算…</Banner>
      ) : (
        <>
          {data.totals.length > 0 && (
            <Card title={filter.month ? "月度汇总" : "年度汇总"}>
              <BudgetTotals totals={data.totals} />
            </Card>
          )}
          <h2>预算列表</h2>
          <DataTable
            label="预算列表"
            rows={data.budgets}
            rowKey={({ id }) => id}
            rowAttrs={({ id }) => ({ "data-testid": `ledger-budget-${id}` })}
            empty={<p>所选期间和币种没有预算。</p>}
            {...(!locked && {
              selection: {
                keys: selected,
                onChange: setSelected,
                actions: (
                  <>
                    <Button onClick={() => edit(chosen)}>批量编辑（{chosen.length}）</Button>
                    <Button onClick={() => setSelected(new Set())}>取消选择</Button>
                  </>
                ),
              },
            })}
            columns={[
              { id: "name", header: "预算名称", cell: ({ definition }) => definition.name },
              {
                id: "kind",
                header: "类型",
                cell: ({ definition }) =>
                  budgetKind(definition.type, definition.type === "fixed" ? definition.direction : undefined),
              },
              {
                id: "period",
                header: "期间",
                cell: ({ definition }) =>
                  definition.type === "fixed"
                    ? definition.month
                    : definition.from && definition.to
                      ? `${definition.from} 至 ${definition.to}`
                      : definition.from
                        ? `自 ${definition.from}`
                        : definition.to
                          ? `至 ${definition.to}`
                          : "不限期间",
              },
              { id: "progress", header: "进度", cell: (budget) => <BudgetProgress budget={budget} /> },
            ]}
            rowActions={(budget) => (
              <div className="hu-toolbar">
                <Button
                  aria-label={`查看 ${budget.definition.name} 明细`}
                  onClick={() => setDialog({ kind: "detail", budget })}
                >
                  明细
                </Button>
                <FinancialNotesButton
                  book={book}
                  owner={{ kind: "budget", id: budget.id }}
                  title={budget.definition.name}
                  readOnly={readOnly}
                  openResource={openResource}
                />
              </div>
            )}
          />
        </>
      )}
      <DialogPresence>
        {(presentation) =>
          dialog?.kind === "detail" && (
            <BudgetDetails
              presentation={presentation}
              query={{ ...query, budgetId: dialog.budget.id }}
              budget={dialog.budget}
              view={view}
              readOnly={readOnly}
              openResource={openResource}
              close={() => setDialog(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          dialog?.kind === "edit" && (
            <BudgetEditor
              presentation={presentation}
              view={view}
              budgets={dialog.budgets}
              revision={dialog.revision}
              period={period}
              options={options}
              locked={locked}
              close={() => setDialog(undefined)}
              saved={(count) => {
                setDialog(undefined);
                setSelected(new Set());
                setNotice(`已保存 ${count} 项预算。`);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          dialog?.kind === "copy" && (
            <BudgetCopy
              presentation={presentation}
              bookId={book.id}
              revision={dialog.revision}
              period={period}
              locked={locked}
              close={() => setDialog(undefined)}
            />
          )
        }
      </DialogPresence>
    </LedgerLayout>
  );
}

function BudgetDetails({
  presentation,
  query,
  budget,
  view,
  readOnly,
  openResource,
  close,
}: {
  query: { bookId: string; budgetId: string; year: string; month?: string; currency?: string };
  budget: Progress;
  view: AccountsView;
  readOnly: boolean;
  openResource(path: string): void;
  close(): void;
} & { presentation?: DialogPresentation }) {
  const [page, setPage] = useState(1);
  const [slice, setSlice] = useState<{ label: string; categoryId: string | null; from?: string; to?: string }>();
  const caption = useId();
  const done = useRef<HTMLButtonElement>(null);
  const detail = useCapability<BudgetDetail>("ledger.budgets.detail", {
    ...query,
    page,
    pageSize,
    ...(slice && { slice: { categoryId: slice.categoryId, from: slice.from, to: slice.to } }),
  });

  const data = detail.data;
  const latest = data ?? budget;
  const count = data?.filteredCount;
  const last = Math.min(100_000, Math.max(1, Math.ceil((count ?? 0) / pageSize)));
  const shownPage = count === undefined ? page : Math.min(page, last);
  useEffect(() => {
    if (count !== undefined && shownPage !== page) setPage(shownPage);
  }, [count, page, shownPage]);
  const select = (category: { id: string | null; label: string }, period?: { from: string; to: string }) => {
    setPage(1);
    setSlice({ categoryId: category.id, label: category.label, ...period });
  };
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      wide
      title={`预算明细 · ${budget.definition.name}`}
      onClose={close}
      error={detail.error?.message}
      initialFocusRef={done}
      actions={
        <>
          <FinancialNotesButton
            book={view.book}
            owner={{ kind: "budget", id: budget.id }}
            title={budget.definition.name}
            readOnly={readOnly}
            openResource={openResource}
          />
          <Button ref={done} onClick={close}>
            完成
          </Button>
        </>
      }
    >
      <div className="hu-stack">
        <BudgetProgress budget={latest} />
        {data && data.categories.length > 0 && (
          <div className="ledger-chart-grid">
            <DistributionChart
              id="budget-distribution"
              title="预算分类分布"
              currency={latest.definition.currency}
              entries={data.categories}
              open={(category) => select(category)}
            />
            <section className="ledger-chart-section">
              <h4>预算分类趋势</h4>
              <CategoryTrend
                id="budget-trend"
                currency={latest.definition.currency}
                categories={data.categories}
                periods={data.periods}
                open={select}
              />
            </section>
          </div>
        )}
        {slice && (
          <div className="hu-toolbar">
            <p role="status">
              筛选 {slice.label}
              {slice.from ? ` · ${slice.from} 至 ${slice.to}` : ""}
            </p>
            <Button
              onClick={() => {
                setPage(1);
                setSlice(undefined);
              }}
            >
              查看全部预算流水
            </Button>
          </div>
        )}
        {detail.isPending && <p role="status">正在读取预算明细…</p>}
        {data &&
          (data.rows.length ? (
            <div className="ledger-budget-table" tabIndex={0} role="region" aria-labelledby={caption}>
              <table className="hu-table">
                <caption id={caption}>预算匹配流水</caption>
                <thead>
                  <tr>
                    <th scope="col">事项</th>
                    <th scope="col">业务日期</th>
                    <th scope="col">账户</th>
                    <th scope="col">金额</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map(
                    ({ record, title, businessDate }) =>
                      record.type !== "transfer" && (
                        <tr key={record.id}>
                          <th scope="row">{title}</th>
                          <td>
                            <time dateTime={businessDate}>{businessDate}</time>
                          </td>
                          <td>{view.accounts.find(({ id }) => id === record.accountId)?.name ?? "原账户已缺失"}</td>
                          <td>{displayMoney(record.amountMinor, record.currency)}</td>
                        </tr>
                      ),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <p>该预算没有匹配流水。</p>
          ))}
        <div className="hu-toolbar" aria-label="预算明细分页">
          <Button disabled={shownPage <= 1} onClick={() => setPage(shownPage - 1)}>
            上一页
          </Button>
          <span role="status">
            {count === undefined ? "正在读取筛选条数…" : `第 ${shownPage} / ${last} 页 · 共 ${count} 笔`}
          </span>
          <Button disabled={shownPage >= last} onClick={() => setPage(shownPage + 1)}>
            下一页
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
