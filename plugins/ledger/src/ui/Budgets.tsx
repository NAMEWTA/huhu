import { ledgerDecimalToMinor, ledgerMinorToDecimal } from "@huhu/contracts";
import { DialogPresence, type DialogPresentation, Banner, Button, Card, Dialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { useCapability } from "@huhu/workbench";
import { Plus } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Book } from "../shared/books.js";
import {
  SaveBudgets,
  type Budget,
  type BudgetDetail,
  type BudgetOverview,
  type CopyBudgetResult,
} from "../shared/budgets.js";
import type { AccountsView } from "../shared/entries.js";
import { LedgerLayout } from "./LedgerLayout.js";
import { FinancialNotesButton } from "./FinancialNotes.js";
import { CategoryTrend, DistributionChart } from "./ReportCharts.js";
import { currencies, displayMoney, fieldValue, LedgerField, useLedgerAction } from "./primitives.js";

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const monthOptions = months.map((value, index) => (
  <option key={value} value={value}>
    {index + 1} 月
  </option>
));
const monthPattern = "[0-9]{4}-(0[1-9]|1[0-2])";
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
  const current = view.businessDate.slice(0, 7);
  const [filter, setFilter] = useState<Filter>({ year: current.slice(0, 4), month: current.slice(5), currency: "" });
  const [year, setYear] = useState(filter.year);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [dialog, setDialog] = useState<BudgetDialog>();
  const [notice, setNotice] = useState("");
  const base = { bookId: book.id, year: filter.year, ...(filter.month && { month: filter.month }) };
  const all = useCapability<BudgetOverview>("ledger.budgets.list", base);
  const query = { ...base, ...(filter.currency && { currency: filter.currency }) };
  const filtered = useCapability<BudgetOverview>("ledger.budgets.list", query, { enabled: !!filter.currency });
  const { data, isError, error } = filter.currency ? filtered : all;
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
          <LedgerField label="预算年份">
            <input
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
          </LedgerField>
          <LedgerField label="预算月份">
            <Select value={filter.month} onChange={(event) => change({ month: event.currentTarget.value })}>
              <option value="">全年</option>
              {monthOptions}
            </Select>
          </LedgerField>
          <LedgerField label="预算币种">
            <Select value={filter.currency} onChange={(event) => change({ currency: event.currentTarget.value })}>
              <option value="">全部币种</option>
              {options.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </Select>
          </LedgerField>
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
  const base = useCapability<BudgetDetail>("ledger.budgets.detail", { ...query, page: 1, pageSize });
  const narrowed = slice || page !== 1;
  const filtered = useCapability<BudgetDetail>(
    "ledger.budgets.detail",
    {
      ...query,
      page,
      pageSize,
      ...(slice && { slice: { categoryId: slice.categoryId, from: slice.from, to: slice.to } }),
    },
    { enabled: !!narrowed },
  );
  const detail = narrowed ? filtered : base;
  const data = detail.data;
  const latest = base.data ?? budget;
  const count = data?.filteredCount ?? (slice ? undefined : latest.count);
  const last = Math.min(100_000, Math.max(1, Math.ceil((count ?? 0) / pageSize)));
  const shownPage = Math.min(page, last);
  if (count !== undefined && shownPage !== page) setPage(shownPage);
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
        {base.data && base.data.categories.length > 0 && (
          <div className="ledger-chart-grid">
            <DistributionChart
              id="budget-distribution"
              title="预算分类分布"
              currency={latest.definition.currency}
              entries={base.data.categories}
              open={(category) => select(category)}
            />
            <section className="ledger-chart-section">
              <h4>预算分类趋势</h4>
              <CategoryTrend
                id="budget-trend"
                currency={latest.definition.currency}
                categories={base.data.categories}
                periods={base.data.periods}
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

function BudgetEditor({
  presentation,
  view,
  budgets,
  revision,
  period,
  options,
  locked,
  close,
  saved,
}: {
  view: AccountsView;
  budgets: Budget[];
  revision: string;
  period: string;
  options: string[];
  locked: boolean;
  close(): void;
  saved(count: number): void;
} & { presentation?: DialogPresentation }) {
  const formId = useId();
  const action = useLedgerAction();
  const drafts = budgets.length ? budgets : [{ id: undefined, definition: undefined }];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const input = SaveBudgets.safeParse({
        bookId: view.book.id,
        expectedRevision: revision,
        budgets: drafts.map(({ id }, index) => {
          const value = (name: string) => fieldValue(form, `${index}-${name}`);
          const chosen = (name: string) => form.getAll(`${index}-${name}`);
          const currency = value("currency");
          const type = value("type");
          const shared = {
            name: value("name"),
            currency,
            type,
            limitMinor: ledgerDecimalToMinor(value("limit"), currency),
          };
          const tags = chosen("tag");
          if (type === "free" && !tags.length) throw new Error("自由预算需要至少一个支出标签");
          const definition =
            type === "fixed"
              ? { ...shared, month: value("month"), direction: value("direction"), categoryIds: chosen("category") }
              : { ...shared, from: value("from") || undefined, to: value("to") || undefined, tagIds: tags };
          return { id, definition };
        }),
      });
      if (!input.success) {
        action.setError(input.error.issues[0]?.message ?? "请检查预算设置");
        return;
      }
      const result = await action.run<Budget[]>("ledger.budgets.saveBatch", input.data);
      if (result) saved(result.length);
    } catch (failure) {
      action.setError(failure instanceof Error ? failure.message : "请检查预算设置");
    }
  }
  const dismiss = () => {
    if (!action.working) close();
  };
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      wide
      title={budgets.length ? "批量编辑预算" : "新增预算"}
      onClose={dismiss}
      error={action.error}
      actions={
        <>
          <Button disabled={action.working} onClick={dismiss}>
            取消
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={locked || action.working}>
            保存预算
          </Button>
        </>
      }
    >
      <form id={formId} className="hu-stack" onSubmit={submit}>
        {drafts.map(({ id, definition }, index) => (
          <BudgetFields
            key={id ?? "new"}
            definition={definition}
            index={index}
            view={view}
            period={period}
            options={options}
          />
        ))}
      </form>
    </Dialog>
  );
}

function BudgetFields({
  definition,
  index,
  period,
  options,
  view,
}: {
  definition: Budget["definition"] | undefined;
  index: number;
  period: string;
  options: string[];
  view: AccountsView;
}) {
  const [type, setType] = useState(definition?.type ?? "fixed");
  const field = (name: string) => `${index}-${name}`;
  const fixed = definition?.type === "fixed" ? definition : undefined;
  const free = definition?.type === "free" ? definition : undefined;
  const dimensionFields = (kind: "category" | "tag", selected: string[]) => {
    const items = view.dictionary.filter(
      (entry) => entry.kind === kind && (entry.status === "active" || selected.includes(entry.id)),
    );
    return items.length ? (
      items.map(({ id, name, status }) => (
        <label key={id}>
          <input type="checkbox" name={field(kind)} value={id} defaultChecked={selected.includes(id)} /> {name}
          {status === "archived" && "（已归档）"}
        </label>
      ))
    ) : (
      <span className="muted">{kind === "category" ? "暂无分类" : "请先在「账户」中新增标签"}</span>
    );
  };
  return (
    <fieldset className="ledger-budget-fields">
      <legend>{definition?.name ?? "预算规则"}</legend>
      <div className="ledger-budget-fields-grid">
        <LedgerField label="预算名称">
          <input name={field("name")} required maxLength={100} defaultValue={definition?.name} />
        </LedgerField>
        <LedgerField label="预算类型">
          <Select
            name={field("type")}
            value={type}
            onChange={(event) => setType(event.currentTarget.value === "free" ? "free" : "fixed")}
          >
            <option value="fixed">固定预算</option>
            <option value="free">自由预算</option>
          </Select>
        </LedgerField>
        <LedgerField label="币种">
          <Select name={field("currency")} defaultValue={definition?.currency ?? view.book.defaultCurrency}>
            {options.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </LedgerField>
        <LedgerField label="预算额度">
          <input
            name={field("limit")}
            inputMode="decimal"
            required
            defaultValue={definition && ledgerMinorToDecimal(definition.limitMinor, definition.currency)}
          />
        </LedgerField>
      </div>
      <fieldset disabled={type !== "fixed"} hidden={type !== "fixed"}>
        <legend>固定预算范围</legend>
        <div className="ledger-budget-fields-grid">
          <LedgerField label="预算所属月份">
            <input name={field("month")} required pattern={monthPattern} defaultValue={fixed?.month ?? period} />
          </LedgerField>
          <LedgerField label="收支方向">
            <Select name={field("direction")} defaultValue={fixed?.direction ?? "expense"}>
              <option value="expense">支出</option>
              <option value="income">收入</option>
            </Select>
          </LedgerField>
        </div>
        <fieldset className="ledger-budget-fields">
          <legend>匹配分类（留空匹配全部）</legend>
          <div className="ledger-budget-options">{dimensionFields("category", fixed?.categoryIds ?? [])}</div>
        </fieldset>
      </fieldset>
      <fieldset disabled={type !== "free"} hidden={type !== "free"}>
        <legend>自由预算范围</legend>
        <div className="ledger-budget-fields-grid">
          <CalendarDateField
            label="开始日期"
            showLabel
            timeZone={view.zone}
            name={field("from")}
            defaultValue={free?.from}
          />
          <CalendarDateField
            label="结束日期"
            showLabel
            timeZone={view.zone}
            name={field("to")}
            defaultValue={free?.to}
          />
        </div>
        <fieldset className="ledger-budget-fields">
          <legend>至少选择一个支出标签</legend>
          <div className="ledger-budget-options">{dimensionFields("tag", free?.tagIds ?? [])}</div>
        </fieldset>
      </fieldset>
    </fieldset>
  );
}

function nextMonth(period: string, offset: number) {
  const [year, month] = period.split("-").map(Number) as [number, number];
  const monthIndex = month - 1 + offset;
  return `${String(year + Math.floor(monthIndex / 12)).padStart(4, "0")}-${months[monthIndex % 12]}`;
}

function BudgetCopyMonth({ label, name, initial }: { label: string; name: "source" | "target"; initial: string }) {
  const [initialYear, initialMonth] = initial.split("-");
  const [year, setYear] = useState(initialYear?.length === 4 ? initialYear : "");
  const [month, setMonth] = useState(initialMonth ?? "");
  return (
    <fieldset className="ledger-budget-fields">
      <legend>{label}</legend>
      <div className="ledger-budget-fields-grid">
        <LedgerField label="年份">
          <input
            inputMode="numeric"
            required
            pattern="(?!0000)[0-9]{4}"
            maxLength={4}
            value={year}
            onChange={(event) => setYear(event.currentTarget.value)}
          />
        </LedgerField>
        <LedgerField label="月份">
          <Select required value={month} onChange={(event) => setMonth(event.currentTarget.value)}>
            <option value="">请选择月份</option>
            {monthOptions}
          </Select>
        </LedgerField>
      </div>
      <input type="hidden" name={name} value={year && month ? `${year}-${month}` : ""} />
    </fieldset>
  );
}

function BudgetCopy({
  presentation,
  bookId,
  revision,
  period,
  locked,
  close,
}: { bookId: string; revision: string; period: string; locked: boolean; close(): void } & {
  presentation?: DialogPresentation;
}) {
  const formId = useId();
  const action = useLedgerAction();
  const [targets, setTargets] = useState(1);
  const [result, setResult] = useState<CopyBudgetResult>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const destinations = form.getAll("target").map(String);
    if (new Set(destinations).size !== destinations.length) {
      action.setError("目标月份不能重复");
      return;
    }
    const reply = await action.run<CopyBudgetResult>("ledger.budgets.copy", {
      bookId,
      expectedRevision: revision,
      source: fieldValue(form, "source"),
      targets: destinations,
    });
    if (reply) setResult(reply);
  }
  const dismiss = () => {
    if (!action.working) close();
  };
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="跨月复制固定预算"
      onClose={dismiss}
      error={action.error}
      actions={
        <>
          <Button disabled={action.working} onClick={dismiss}>
            {result ? "完成" : "取消"}
          </Button>
          {!result && (
            <Button type="submit" form={formId} variant="primary" disabled={locked || action.working}>
              确认复制
            </Button>
          )}
        </>
      }
    >
      {result ? (
        <div role="status" className="hu-stack">
          {result.created || result.skipped.length ? (
            <p>
              已复制 {result.created} 项 · 跳过 {result.skipped.length} 项同名预算
            </p>
          ) : (
            <p>所选来源月没有固定预算。</p>
          )}
          {!!result.skipped.length && (
            <ul>
              {result.skipped.map(({ month, name, existingId }) => (
                <li key={existingId}>
                  {month} · {name}（保留已有规则）
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <form id={formId} className="hu-stack" onSubmit={submit}>
          <BudgetCopyMonth name="source" label="源月份" initial={period} />
          {Array.from({ length: targets }, (_, index) => (
            <BudgetCopyMonth
              key={index}
              name="target"
              label={index ? `目标月份 ${index + 1}` : "目标月份"}
              initial={nextMonth(period, index + 1)}
            />
          ))}
          <div>
            <Button disabled={targets >= 120} onClick={() => setTargets(targets + 1)}>
              添加目标月
            </Button>
            {targets > 1 && <Button onClick={() => setTargets(targets - 1)}>移除最后一个目标月</Button>}
          </div>
          <p className="muted">跳过目标月份同名的固定预算，保留已有规则。</p>
        </form>
      )}
    </Dialog>
  );
}
