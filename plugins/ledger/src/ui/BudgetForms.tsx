import { ledgerDecimalToMinor, ledgerMinorToDecimal } from "@huhu/contracts";
import { Field, type DialogPresentation, Button, Dialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { useId, useState, type FormEvent } from "react";
import { SaveBudgets, type Budget, type CopyBudgetResult } from "../shared/budgets.js";
import type { AccountsView } from "../shared/entries.js";
import { fieldValue, useLedgerAction } from "./primitives.js";
const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
export const monthOptions = months.map((value, index) => (
  <option key={value} value={value}>
    {index + 1} 月
  </option>
));
const monthPattern = "[0-9]{4}-(0[1-9]|1[0-2])";
export function BudgetEditor({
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
  const fieldId = useId();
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
        <Field htmlFor={fieldId + "-name"} label="预算名称">
          <input id={fieldId + "-name"} name={field("name")} required maxLength={100} defaultValue={definition?.name} />
        </Field>
        <Field htmlFor={fieldId + "-type"} label="预算类型">
          <Select
            id={fieldId + "-type"}
            name={field("type")}
            value={type}
            onChange={(event) => setType(event.currentTarget.value === "free" ? "free" : "fixed")}
          >
            <option value="fixed">固定预算</option>
            <option value="free">自由预算</option>
          </Select>
        </Field>
        <Field htmlFor={fieldId + "-currency"} label="币种">
          <Select
            id={fieldId + "-currency"}
            name={field("currency")}
            defaultValue={definition?.currency ?? view.book.defaultCurrency}
          >
            {options.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </Field>
        <Field htmlFor={fieldId + "-limit"} label="预算额度">
          <input
            id={fieldId + "-limit"}
            name={field("limit")}
            inputMode="decimal"
            required
            defaultValue={definition && ledgerMinorToDecimal(definition.limitMinor, definition.currency)}
          />
        </Field>
      </div>
      <fieldset disabled={type !== "fixed"} hidden={type !== "fixed"}>
        <legend>固定预算范围</legend>
        <div className="ledger-budget-fields-grid">
          <Field htmlFor={fieldId + "-month"} label="预算所属月份">
            <input
              id={fieldId + "-month"}
              name={field("month")}
              required
              pattern={monthPattern}
              defaultValue={fixed?.month ?? period}
            />
          </Field>
          <Field htmlFor={fieldId + "-direction"} label="收支方向">
            <Select id={fieldId + "-direction"} name={field("direction")} defaultValue={fixed?.direction ?? "expense"}>
              <option value="expense">支出</option>
              <option value="income">收入</option>
            </Select>
          </Field>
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
  const fieldId = useId();
  const [initialYear, initialMonth] = initial.split("-");
  const [year, setYear] = useState(initialYear?.length === 4 ? initialYear : "");
  const [month, setMonth] = useState(initialMonth ?? "");
  return (
    <fieldset className="ledger-budget-fields">
      <legend>{label}</legend>
      <div className="ledger-budget-fields-grid">
        <Field htmlFor={fieldId + "-year"} label="年份">
          <input
            id={fieldId + "-year"}
            inputMode="numeric"
            required
            pattern="(?!0000)[0-9]{4}"
            maxLength={4}
            value={year}
            onChange={(event) => setYear(event.currentTarget.value)}
          />
        </Field>
        <Field htmlFor={fieldId + "-month"} label="月份">
          <Select
            id={fieldId + "-month"}
            required
            value={month}
            onChange={(event) => setMonth(event.currentTarget.value)}
          >
            <option value="">请选择月份</option>
            {monthOptions}
          </Select>
        </Field>
      </div>
      <input type="hidden" name={name} value={year && month ? `${year}-${month}` : ""} />
    </fieldset>
  );
}

export function BudgetCopy({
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
