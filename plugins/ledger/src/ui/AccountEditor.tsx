import { LedgerAccount, ledgerDecimalToMinor } from "@huhu/contracts";
import { Field, Button, Dialog, DialogPresence, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { useId, useState, type FormEvent } from "react";
import type { AccountsView } from "../shared/entries.js";
import { bookVersion, currencies, fieldValue, useLedgerAction } from "./primitives.js";

type AccountRow = AccountsView["accounts"][number];
export const accountTypes: Record<AccountRow["type"], string> = {
  bank: "银行账户",
  cash: "现金",
  wallet: "电子钱包",
  credit: "信用卡",
  investment: "投资账户",
  other: "其他",
};

export function AccountTypeField({ type }: { type?: AccountRow["type"] | undefined }) {
  const fieldId = useId();
  return (
    <Field htmlFor={fieldId + "-type"} label="账户类型">
      <Select id={fieldId + "-type"} name="type" defaultValue={type ?? "bank"}>
        {LedgerAccount.shape.type.options.map((key) => (
          <option key={key} value={key}>
            {accountTypes[key]}
          </option>
        ))}
      </Select>
    </Field>
  );
}

// 用打开表单时的账本版本提交。后台刷新不能把尚未核对的改动带入新版本。
export function useAccountEditor(view: AccountsView | undefined, disabled: boolean) {
  const [target, setTarget] = useState<{ view: AccountsView; row?: AccountRow }>();
  const formId = useId();
  const action = useLedgerAction();
  function open(row?: AccountRow) {
    if (!view || disabled) return;
    action.clearError();
    setTarget({ view, ...(row && { row }) });
  }

  function close() {
    if (!action.working) setTarget(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || disabled || action.working) return;
    const {
      row,
      view: { book },
    } = target;
    const version = bookVersion(book);
    const form = new FormData(event.currentTarget);
    try {
      const account = {
        name: fieldValue(form, "name"),
        currency: row?.currency ?? fieldValue(form, "currency"),
        type: fieldValue(form, "type"),
        labels: {
          accountTypeId: fieldValue(form, "accountTypeId") || null,
          bankId: fieldValue(form, "bankId") || null,
        },
      };
      const payload = row
        ? { ...version, account, accountId: row.id }
        : {
            ...version,
            account,
            effectiveBusinessDate: fieldValue(form, "day"),
            openingMinor: ledgerDecimalToMinor(fieldValue(form, "balance"), account.currency),
          };
      if (await action.run(row ? "ledger.accounts.update" : "ledger.accounts.create", payload)) setTarget(undefined);
    } catch (error) {
      action.setError(error instanceof Error ? error.message : "请输入有效金额");
    }
  }
  const dialog = (
    <DialogPresence>
      {(presentation) => {
        if (!target) return null;
        const { row, view } = target;
        const { book } = view;
        return (
          <Dialog
            {...presentation}
            title={row ? "编辑资金账户" : "新增资金账户"}
            onClose={close}
            error={action.error}
            busy={action.working}
            actions={
              <>
                <Button disabled={action.working} onClick={close}>
                  取消
                </Button>
                <Button type="submit" form={formId} variant="primary" disabled={disabled || action.working}>
                  保存账户
                </Button>
              </>
            }
          >
            <form id={formId} className="hu-stack" onSubmit={submit}>
              <p className="ledger-form-book" title={book.name}>
                所属账本 · {book.name}
              </p>
              <Field htmlFor={formId + "-name"} label="账户名称">
                <input
                  id={formId + "-name"}
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={row?.name}
                  placeholder="例如工资卡、微信、现金"
                />
              </Field>
              <div className="ledger-account-fields">
                <AccountTypeField type={row?.type} />
                <Field htmlFor={formId + "-currency"} label="账户币种">
                  <Select
                    id={formId + "-currency"}
                    name="currency"
                    defaultValue={row?.currency ?? book.defaultCurrency}
                    disabled={!!row}
                  >
                    {[...new Set([book.defaultCurrency, row?.currency ?? book.defaultCurrency, ...currencies])].map(
                      (value) => (
                        <option key={value}>{value}</option>
                      ),
                    )}
                  </Select>
                </Field>
              </div>
              {(["accountTypeId", "bankId"] as const).map((key) => {
                const kind = key === "accountTypeId" ? "account-type" : "bank";
                const choices = view.dictionary.filter(
                  (item) => item.kind === kind && (item.status === "active" || item.id === row?.labels[key]),
                );
                if (!choices.length) return null;
                return (
                  <Field
                    htmlFor={formId + "-label-" + key}
                    key={key}
                    label={key === "accountTypeId" ? "自定义账户类型" : "银行"}
                  >
                    <Select id={formId + "-label-" + key} name={key} defaultValue={row?.labels[key] ?? ""}>
                      <option value="">未选择</option>
                      {choices.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                );
              })}
              {!row && (
                <div className="ledger-account-fields">
                  <Field htmlFor={formId + "-balance"} label="期初余额">
                    <input id={formId + "-balance"} name="balance" inputMode="decimal" required defaultValue="0" />
                  </Field>
                  <CalendarDateField
                    label="期初业务日"
                    showLabel
                    timeZone={view.zone}
                    name="day"
                    required
                    defaultValue={view.businessDate}
                  />
                </div>
              )}
            </form>
          </Dialog>
        );
      }}
    </DialogPresence>
  );
  return { open, dialog };
}
