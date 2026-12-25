import {
  type LedgerRecord,
  ledgerBusinessDate,
  ledgerDecimalToMinor,
  ledgerMinorToDecimal,
  ledgerSourceTime,
} from "@huhu/contracts";
import { FileInput, type DialogPresentation, Button, Dialog, FormDialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { createRequestId, useCapability, useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import type { Book } from "../shared/books.js";
import { maxAttachmentBytes, type AccountsView, type AttachmentRead, type RecordView } from "../shared/entries.js";
import { bookVersion, downloadFile, fieldValue, fileBase64, LedgerField, useLedgerAction } from "./primitives.js";

export const recordKinds = { expense: "支出", income: "收入", transfer: "转账" };
type RecordKind = keyof typeof recordKinds;

type AmountName = "amount" | "toAmount";

function AmountField({
  name,
  currency,
  value,
  invalid,
  clear,
}: {
  name: AmountName;
  currency: string | undefined;
  value: string;
  invalid: boolean;
  clear(): void;
}) {
  const id = useId();
  const incoming = name === "toAmount";
  return (
    <div className="hu-field">
      <label className="hu-field-label" htmlFor={id}>
        {incoming ? "转入实际金额" : "金额"}
      </label>
      <div className="ledger-amount-input">
        <input
          id={id}
          name={name}
          required={!incoming}
          inputMode="decimal"
          defaultValue={value}
          placeholder={currency ? ledgerMinorToDecimal("0", currency) : "先选转入账户"}
          aria-describedby={currency ? id + "-currency" : undefined}
          aria-invalid={invalid}
          onChange={clear}
        />
        {currency && <span id={id + "-currency"}>{currency}</span>}
      </div>
    </div>
  );
}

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
          <LedgerField label="事项">
            <input name="title" required maxLength={150} defaultValue={row?.title} />
          </LedgerField>
          {row?.offset ? (
            <p>此笔流水已平账。撤销整组后可修改金额、账户、方向和日期。</p>
          ) : (
            <>
              <LedgerField label="交易类型">
                <Select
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
              </LedgerField>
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
            <LedgerField label="分类">
              <Select name="category" value={category} onChange={(event) => setCategory(event.currentTarget.value)}>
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
            </LedgerField>
          )}
          <LedgerField label="备注">
            <textarea name="memo" rows={3} maxLength={500} defaultValue={previous?.memo ?? ""} />
          </LedgerField>
        </>
      }
      aside={
        <>
          {!row?.offset && (
            <>
              <LedgerField label={type === "transfer" ? "转出账户" : "资金账户"}>
                <Select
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
              </LedgerField>
              {type === "transfer" && (
                <LedgerField label="转入账户">
                  <Select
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
                </LedgerField>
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
          <LedgerField label="交易对方">
            <input name="payee" maxLength={500} defaultValue={previous?.payee ?? ""} />
          </LedgerField>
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

export function AttachmentsDialog({
  presentation,
  book,
  recordId,
  readOnly,
  onClose,
}: { book: Book; recordId: string; readOnly: boolean; onClose(): void } & { presentation?: DialogPresentation }) {
  const query = useCapability<RecordView>("ledger.records.get", { bookId: book.id, recordId });
  const action = useLedgerAction();
  const [file, setFile] = useState<File>();
  const [preparing, setPreparing] = useState(false);
  const formId = useId();
  const busy = preparing || action.working;
  const view = query.data;
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !view) return;
    const form = event.currentTarget;
    if (!file.size || file.size > maxAttachmentBytes) {
      action.setError("请选择不超过 2 MiB 的文件");
      return;
    }
    setPreparing(true);
    try {
      const base64 = await fileBase64(file);
      if (
        await action.run("ledger.attachments.upload", {
          ...bookVersion(book),
          recordId,
          recordRevision: view.record.revision,
          fileName: file.name,
          mediaType: file.type || "application/octet-stream",
          base64,
        })
      ) {
        form.reset();
        setFile(undefined);
      }
    } catch (error) {
      action.setError(error instanceof Error ? error.message : "无法读取凭证");
    } finally {
      setPreparing(false);
    }
  }

  async function download(attachmentId: string) {
    const result = await action.run<import("zod").infer<typeof AttachmentRead>>(
      "ledger.attachments.read",
      { bookId: book.id, attachmentId },
      false,
    );
    if (!result) return;
    if (result.status === "missing") {
      action.setError("凭证文件缺失或内容已变化");
      return;
    }
    const bytes = Uint8Array.from(atob(result.base64), (value) => value.charCodeAt(0));
    downloadFile(result.attachment.fileName, new Blob([bytes], { type: "application/octet-stream" }));
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="流水凭证"
      error={action.error ?? query.error?.message}
      onClose={() => {
        if (!busy) onClose();
      }}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            完成
          </Button>
          {!readOnly && (
            <Button form={formId} type="submit" variant="primary" disabled={busy || !file || !view}>
              上传凭证
            </Button>
          )}
        </>
      }
    >
      {query.isPending ? (
        <p role="status">正在读取凭证…</p>
      ) : (
        view && (
          <>
            <p>{view.title}</p>
            {view.attachments.length === 0 ? (
              <p>尚无凭证。</p>
            ) : (
              <ul className="hu-stack">
                {view.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    {attachment.fileName}{" "}
                    {attachment.missing ? (
                      <span>· 文件缺失</span>
                    ) : (
                      <Button
                        disabled={busy}
                        onClick={() => void download(attachment.id)}
                        aria-label={`下载 ${attachment.fileName}`}
                      >
                        下载
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <form id={formId} onSubmit={upload}>
                <LedgerField label="选择凭证文件">
                  <FileInput
                    disabled={busy}
                    name="attachment"
                    onChange={(event) => setFile(event.currentTarget.files?.[0])}
                  />
                </LedgerField>
              </form>
            )}
          </>
        )
      )}
    </Dialog>
  );
}
