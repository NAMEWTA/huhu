import {
  type LedgerRecord,
  ledgerBusinessDate,
  ledgerDecimalToMinor,
  ledgerMinorToDecimal,
  ledgerSourceTime,
} from "@huhu/contracts";
import { Field, Button, FormDialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { createRequestId, useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView, RecordView } from "../shared/entries.js";
import { bookVersion, fieldValue, useLedgerAction } from "./primitives.js";
import { AmountField, type AmountName } from "./AmountField.js";
export const recordKinds = { expense: "支出", income: "收入", transfer: "转账" };
type RecordKind = keyof typeof recordKinds;

export function RecordEditor({
  book,
  view,
  row,
  initialAccountId,
  onClose,
  onSaved,
}: {
  book: Book;
  view: AccountsView;
  row?: RecordView;
  initialAccountId?: string;
  onClose(): void;
  onSaved(id: string, businessDate: string): void;
}) {
  const fieldId = useId();
  const [open, setOpen] = useState(true);
  const action = useLedgerAction();
  const settings = useWorkbenchTimeZone();
  const previous = row?.record;
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const date =
    draftDate ?? (previous ? ledgerBusinessDate(previous.occurredAt, settings.zone ?? view.zone) : view.businessDate);
  const [type, setType] = useState<RecordKind>(previous?.type ?? "expense");
  const [category, setCategory] = useState(previous?.categoryId ?? "");
  const lastIntent = useRef<{ body: string; key: string }>(null);
  const source = previous?.type === "transfer" ? previous.fromAccountId : previous?.accountId;
  const oldTo = previous?.type === "transfer" ? previous.toAccountId : undefined;
  const [sourceId, setSourceId] = useState(
    source ?? initialAccountId ?? view.accounts.find(({ status }) => status === "active")?.id ?? "",
  );
  const [targetId, setTargetId] = useState(oldTo ?? "");
  const [invalid, setInvalid] = useState<AmountName>();
  const sourceCurrency = view.accounts.find(({ id }) => id === sourceId)?.currency;
  const targetCurrency = view.accounts.find(({ id }) => id === targetId)?.currency;
  const submitting = useRef(false);
  function clearAmountError() {
    if (invalid) {
      setInvalid(undefined);
      action.clearError();
    }
  }
  const currentAmount = previous
    ? previous.type === "transfer"
      ? ledgerMinorToDecimal(previous.fromAmountMinor, previous.fromCurrency)
      : ledgerMinorToDecimal(previous.amountMinor, previous.currency)
    : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const element = event.currentTarget;
    const form = new FormData(element);
    let checking: AmountName | undefined;
    setInvalid(undefined);
    try {
      const metadata = {
        payee: fieldValue(form, "payee") || null,
        memo: fieldValue(form, "memo") || null,
        // 转账不适用分类：界面隐藏该字段，已有转账原值保持不变。
        categoryId:
          type === "transfer"
            ? previous?.type === "transfer"
              ? (previous.categoryId ?? null)
              : null
            : category || null,
        tagIds: form.getAll("tag").map(String),
        attachmentIds: previous?.attachmentIds ?? [],
      };
      let record;
      if (row?.offset && previous) {
        const { id: _id, bookId: _bookId, revision: _revision, ...original } = previous;
        record = { ...original, ...metadata };
      } else {
        const account = view.accounts.find((entry) => entry.id === fieldValue(form, "account"));
        if (!account) throw new Error("请选择资金账户");
        const day = date;
        if (!settings.zone) return;
        const local = ledgerSourceTime(day + "T12:00", settings.zone, settings.zone);
        if (local.state !== "ready") throw new Error("该业务日需要明确有效的日期");
        checking = "amount";
        const from = ledgerDecimalToMinor(fieldValue(form, "amount"), account.currency);
        if (BigInt(from) <= 0n) throw new Error("请输入该账户币种可精确表示的正数");
        checking = undefined;
        const fields = {
          ...metadata,
          occurredAt:
            previous && ledgerBusinessDate(previous.occurredAt, settings.zone) === day
              ? previous.occurredAt
              : local.occurredAt,
        };
        if (type === "transfer") {
          const to = view.accounts.find((entry) => entry.id === fieldValue(form, "to"));
          if (!to || to.id === account.id) throw new Error("请选择不同的转出和转入账户");
          checking = "toAmount";
          const raw = fieldValue(form, "toAmount");
          const amount = raw ? ledgerDecimalToMinor(raw, to.currency) : to.currency === account.currency ? from : "0";
          if (BigInt(amount) <= 0n || (to.currency === account.currency && amount !== from))
            throw new Error("同币种转账金额须相同，跨币种须填写实际转入金额");
          checking = undefined;
          record = {
            ...fields,
            type,
            fromAccountId: account.id,
            fromCurrency: account.currency,
            fromAmountMinor: from,
            toAccountId: to.id,
            toCurrency: to.currency,
            toAmountMinor: amount,
          };
        } else record = { ...fields, type, accountId: account.id, currency: account.currency, amountMinor: from };
      }
      const payload = { ...bookVersion(book), record, title: fieldValue(form, "title") };
      const body = JSON.stringify(payload);
      if (lastIntent.current?.body !== body) lastIntent.current = { body, key: createRequestId() };
      const intent = lastIntent.current.key;
      const result = previous
        ? await action.run<LedgerRecord>(
            "ledger.records.update",
            { ...payload, recordId: previous.id, recordRevision: previous.revision },
            true,
            intent,
          )
        : await action.run<LedgerRecord>("ledger.records.create", { ...payload, intentKey: intent }, true, intent);
      if (result) {
        setOpen(false);
        onSaved(result.id, date);
      }
    } catch (error) {
      if (checking) {
        setInvalid(checking);
        element.querySelector<HTMLInputElement>(`input[name="${checking}"]`)?.focus();
      }
      action.setError(error instanceof Error ? error.message : "请输入有效的金额和日期");
    } finally {
      submitting.current = false;
    }
  }

  const offered = (stored?: string) => view.accounts.filter(({ id, status }) => status === "active" || id === stored);
  return (
    <FormDialog
      open={open}
      onClosed={onClose}
      busy={action.working}
      title={row ? "编辑流水" : "记一笔"}
      titleActions={
        <span className="ledger-form-book">
          {book.name} · {book.defaultCurrency}
        </span>
      }
      compact
      testId="ledger-record-form"
      error={action.error}
      onClose={() => setOpen(false)}
      onSubmit={submit}
      actions={(formId) => (
        <>
          <Button disabled={action.working} onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button
            form={formId}
            type="submit"
            variant="primary"
            disabled={action.working || (!row?.offset && !settings.zone)}
          >
            保存流水
          </Button>
        </>
      )}
      main={
        <>
          <Field htmlFor={fieldId + "-title"} label="事项">
            <input id={fieldId + "-title"} name="title" required maxLength={150} defaultValue={row?.title} />
          </Field>
          {row?.offset ? (
            <p>此笔流水已平账。撤销整组后可修改金额、账户、方向和日期。</p>
          ) : (
            <>
              <Field htmlFor={fieldId + "-type"} label="交易类型">
                <Select
                  id={fieldId + "-type"}
                  name="type"
                  value={type}
                  onChange={(event) => {
                    clearAmountError();
                    setType(event.currentTarget.value as RecordKind);
                  }}
                >
                  {Object.entries(recordKinds).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <AmountField
                name="amount"
                currency={sourceCurrency}
                value={currentAmount}
                invalid={invalid === "amount"}
                clear={clearAmountError}
              />
              {type === "transfer" && (
                <AmountField
                  name="toAmount"
                  currency={targetCurrency}
                  value={
                    previous?.type === "transfer"
                      ? ledgerMinorToDecimal(previous.toAmountMinor, previous.toCurrency)
                      : ""
                  }
                  invalid={invalid === "toAmount"}
                  clear={clearAmountError}
                />
              )}
            </>
          )}
          {type !== "transfer" && (
            <Field htmlFor={fieldId + "-category"} label="分类">
              <Select
                id={fieldId + "-category"}
                name="category"
                value={category}
                onChange={(event) => setCategory(event.currentTarget.value)}
              >
                <option value="">未分类</option>
                {view.dictionary
                  .filter(
                    (item) =>
                      item.kind === "category" && (item.status === "active" || item.id === previous?.categoryId),
                  )
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          <Field htmlFor={fieldId + "-memo"} label="备注">
            <textarea id={fieldId + "-memo"} name="memo" rows={3} maxLength={500} defaultValue={previous?.memo ?? ""} />
          </Field>
        </>
      }
      aside={
        <>
          {!row?.offset && (
            <>
              <Field htmlFor={fieldId + "-account"} label={type === "transfer" ? "转出账户" : "资金账户"}>
                <Select
                  id={fieldId + "-account"}
                  name="account"
                  required
                  value={sourceId}
                  onChange={(event) => {
                    clearAmountError();
                    const next = event.currentTarget.value;
                    setSourceId(next);
                    if (next === targetId) setTargetId("");
                  }}
                >
                  {offered(source).map(({ id, name, currency }) => (
                    <option key={id} value={id}>
                      {name} · {currency}
                    </option>
                  ))}
                </Select>
              </Field>
              {type === "transfer" && (
                <Field htmlFor={fieldId + "-to"} label="转入账户">
                  <Select
                    id={fieldId + "-to"}
                    name="to"
                    required
                    value={targetId}
                    onChange={(event) => {
                      clearAmountError();
                      setTargetId(event.currentTarget.value);
                    }}
                  >
                    <option value="" disabled>
                      选择转入账户
                    </option>
                    {offered(oldTo)
                      .filter(({ id }) => id !== sourceId)
                      .map(({ id, name, currency }) => (
                        <option key={id} value={id}>
                          {name} · {currency}
                        </option>
                      ))}
                  </Select>
                </Field>
              )}
              <WorkbenchTimeZoneStatus status={settings} />
              <CalendarDateField
                label="业务日期"
                showLabel
                timeZone={settings.zone ?? view.zone}
                required
                disabled={!settings.zone}
                value={date}
                onChange={setDraftDate}
              />
            </>
          )}
          <Field htmlFor={fieldId + "-payee"} label="交易对方">
            <input id={fieldId + "-payee"} name="payee" maxLength={500} defaultValue={previous?.payee ?? ""} />
          </Field>
          {view.dictionary.some(({ kind }) => kind === "tag") && (
            <fieldset className="ledger-record-tags">
              <legend>标签</legend>
              {view.dictionary
                .filter(
                  (item) => item.kind === "tag" && (item.status === "active" || previous?.tagIds.includes(item.id)),
                )
                .map(({ id, name }) => (
                  <label key={id}>
                    <input type="checkbox" name="tag" value={id} defaultChecked={previous?.tagIds.includes(id)} />{" "}
                    {name}
                  </label>
                ))}
            </fieldset>
          )}
        </>
      }
    />
  );
}
