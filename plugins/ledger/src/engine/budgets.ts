import { randomUUID } from "node:crypto";
import { checkLedgerReference, errors, ledgerBusinessDate } from "@huhu/contracts";
import type { z } from "zod";
import type {
  Budget,
  BudgetDetail,
  BudgetDetailQuery,
  BudgetOverview,
  BudgetQuery,
  CopyBudgetResult,
  CopyBudgets,
  SaveBudgets,
} from "../shared/budgets.js";
import { calendarMonth, reportPeriods } from "../shared/reports.js";
import { filteredRecords, recordView } from "./records.js";
import type { BookState, LedgerStore } from "./store.js";

const key = ({ name, ...definition }: Budget["definition"]) =>
  JSON.stringify([
    definition.type,
    definition.type === "fixed" ? definition.month : null,
    name.normalize("NFKC").toLowerCase(),
  ]);

export function readBudget(state: BookState, id: string) {
  const budget = state.budgets.find((row) => row.id === id && row.bookId === state.book.id);
  if (!budget) throw errors.notFound("当前账本没有这项预算");
  return budget;
}

function validateDimensions(state: BookState, definition: Budget["definition"], previous?: Budget["definition"]) {
  const kind = definition.type === "fixed" ? "category" : "tag";
  const ids = definition.type === "fixed" ? definition.categoryIds : definition.tagIds;
  const oldIds = previous?.type === "fixed" ? previous.categoryIds : previous?.tagIds;
  for (const id of ids) {
    const item = state.dictionary.find((entry) => entry.kind === kind && entry.id === id);
    const existing = previous?.type === definition.type && oldIds?.includes(id);
    if (!existing && checkLedgerReference(state.book.id, kind, item ?? null, "new").state === "unavailable") {
      throw errors.invalidInput("请选择当前账本可用的预算分类或标签");
    }
  }
}

export function saveBudgets(state: BookState, { budgets }: z.infer<typeof SaveBudgets>) {
  const replacing = new Set(budgets.flatMap(({ id }) => (id ? [id] : [])));
  if (replacing.size !== budgets.filter(({ id }) => id).length) throw errors.invalidInput("同一预算只能修改一次");
  const retained = state.budgets.filter(({ id }) => !replacing.has(id));
  const names = new Set(retained.map(({ definition }) => key(definition)));
  const saved = budgets.map(({ id, definition }): Budget => {
    const previous = id ? readBudget(state, id).definition : undefined;
    validateDimensions(state, definition, previous);
    const budgetKey = key(definition);
    if (names.has(budgetKey)) throw errors.nameConflict(definition.name);
    names.add(budgetKey);
    return { id: id ?? randomUUID(), bookId: state.book.id, revision: randomUUID(), definition };
  });
  state.budgets = [...retained, ...saved];
  return saved;
}

export function removeBudget(state: BookState, id: string) {
  const budget = readBudget(state, id);
  state.budgets = state.budgets.filter((row) => row !== budget);
  state.resourceReferences = state.resourceReferences.filter(({ owner }) => owner.kind !== "budget" || owner.id !== id);
  return budget;
}

export function copyBudgets(state: BookState, { source, targets }: z.infer<typeof CopyBudgets>): CopyBudgetResult {
  const originals = state.budgets.flatMap(({ definition }) =>
    definition.type === "fixed" && definition.month === source ? [definition] : [],
  );
  const names = new Map(state.budgets.map((budget) => [key(budget.definition), budget.id]));
  const result: CopyBudgetResult = { created: 0, skipped: [] };
  for (const month of targets) {
    for (const original of originals) {
      const definition = { ...original, month };
      const budgetKey = key(definition);
      const existingId = names.get(budgetKey);
      if (existingId) {
        result.skipped.push({ month, name: original.name, existingId });
      } else {
        const id = randomUUID();
        state.budgets.push({ id, bookId: state.book.id, revision: randomUUID(), definition });
        names.set(budgetKey, id);
        result.created++;
      }
    }
  }
  return result;
}

function selectPeriod(state: BookState, { year, month, currency }: z.infer<typeof BudgetQuery>) {
  const { from, to } = month ? calendarMonth(year + "-" + month) : { from: year + "-01-01", to: year + "-12-31" };
  const budgets = state.budgets.filter(({ definition }) => {
    if (currency && definition.currency !== currency) return false;
    if (definition.type === "fixed")
      return month ? definition.month === year + "-" + month : definition.month.startsWith(year + "-");
    return (!definition.from || definition.from <= to) && (!definition.to || definition.to >= from);
  });
  const records = filteredRecords(state, { from, to, currency, offset: false }).flatMap((record) =>
    record.type === "transfer" ? [] : [{ record, date: ledgerBusinessDate(record.occurredAt, state.zone) }],
  );
  return { budgets, records, from, to };
}

function match({ definition }: Budget, records: ReturnType<typeof selectPeriod>["records"]) {
  if (definition.type === "fixed") {
    const categories = new Set(definition.categoryIds);
    return records.filter(
      ({ record, date }) =>
        record.currency === definition.currency &&
        record.type === definition.direction &&
        date.startsWith(definition.month + "-") &&
        (categories.size === 0 || (record.categoryId !== null && categories.has(record.categoryId))),
    );
  }
  const tags = new Set(definition.tagIds);
  return records.filter(
    ({ record, date }) =>
      record.currency === definition.currency &&
      record.type === "expense" &&
      (!definition.from || date >= definition.from) &&
      (!definition.to || date <= definition.to) &&
      record.tagIds.some((id) => tags.has(id)),
  );
}

const amounts = (limit: bigint, actual: bigint) => ({
  limitMinor: limit.toString(),
  actualMinor: actual.toString(),
  remainingMinor: (limit - actual).toString(),
});
const actualAmount = (matched: ReturnType<typeof match>) =>
  matched.reduce((sum, { record }) => sum + BigInt(record.amountMinor), 0n);

export function expenseBudgetTotals(
  state: BookState,
  rows: ReturnType<typeof match>,
  currency: string,
  from: string,
  to: string,
) {
  let budgetLimit = 0n;
  let budgetActual = 0n;
  for (const budget of state.budgets) {
    const { definition } = budget;
    if (
      definition.type !== "fixed" ||
      definition.direction !== "expense" ||
      definition.currency !== currency ||
      definition.month < from.slice(0, 7) ||
      definition.month > to.slice(0, 7)
    )
      continue;
    budgetLimit += BigInt(definition.limitMinor);
    budgetActual += actualAmount(match(budget, rows));
  }
  return { budgetLimit, budgetActual };
}

export function budgetOverview(state: BookState, query: z.infer<typeof BudgetQuery>): BudgetOverview {
  const { budgets, records } = selectPeriod(state, query);
  type Bucket = Pick<BudgetOverview["totals"][number], "type" | "direction" | "currency">;
  const groups = new Map<string, { bucket: Bucket; limit: bigint; actual: bigint }>();
  const rows = budgets.map((budget) => {
    const { definition } = budget;
    const matched = match(budget, records);
    const limit = BigInt(definition.limitMinor);
    const actual = actualAmount(matched);
    const bucket = {
      type: definition.type,
      direction: definition.type === "fixed" ? definition.direction : "expense",
      currency: definition.currency,
    } as const;
    const groupKey = JSON.stringify(bucket);
    const group = groups.get(groupKey) ?? { bucket, limit: 0n, actual: 0n };
    // Each configured budget contributes its own progress, even when different budgets overlap.
    group.limit += limit;
    group.actual += actual;
    groups.set(groupKey, group);
    return { ...budget, ...amounts(limit, actual), count: matched.length };
  });
  return {
    revision: state.book.revision,
    budgets: rows,
    totals: [...groups.values()].map(({ bucket, limit, actual }) => ({ ...bucket, ...amounts(limit, actual) })),
  };
}

export function budgetDetail(
  store: LedgerStore,
  state: BookState,
  query: z.infer<typeof BudgetDetailQuery>,
): BudgetDetail {
  const budget = readBudget(state, query.budgetId);
  const { budgets, records, from, to } = selectPeriod(state, query);
  const matched = budgets.includes(budget) ? match(budget, records) : [];
  const { page, pageSize, slice } = query;
  const filtered = slice
    ? matched.filter(
        ({ record, date }) =>
          (!slice.from || date >= slice.from) &&
          (!slice.to || date <= slice.to) &&
          (slice.categoryId === undefined || record.categoryId === slice.categoryId),
      )
    : matched;
  const names = new Map(state.dictionary.filter(({ kind }) => kind === "category").map(({ id, name }) => [id, name]));
  function distributions(rows: typeof matched) {
    const totals = new Map<string | null, bigint>();
    for (const {
      record: { categoryId, amountMinor },
    } of rows)
      totals.set(categoryId, (totals.get(categoryId) ?? 0n) + BigInt(amountMinor));
    return [...totals].map(([id, amount]) => ({
      id,
      label: id ? (names.get(id) ?? "已移除的分类") : "未分类",
      amountMinor: amount.toString(),
    }));
  }
  const daily = query.month !== undefined;
  const grouped = new Map<string, typeof matched>();
  for (const row of matched) {
    const key = daily ? row.date : row.date.slice(0, 7);
    const group = grouped.get(key);
    if (group) group.push(row);
    else grouped.set(key, [row]);
  }
  const start = (page - 1) * pageSize;
  return {
    ...budget,
    ...amounts(BigInt(budget.definition.limitMinor), actualAmount(matched)),
    count: matched.length,
    page,
    pageSize,
    rows: filtered.slice(start, start + pageSize).map(({ record }) => recordView(store, state, record, false)),
    filteredCount: filtered.length,
    categories: distributions(matched),
    periods: reportPeriods(from, to, daily).map((period) => ({
      ...period,
      categories: distributions(grouped.get(daily ? period.from : period.from.slice(0, 7)) ?? []),
    })),
  };
}
