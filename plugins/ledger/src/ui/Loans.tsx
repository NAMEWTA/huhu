import { Field, DialogPresence, type DialogPresentation, Button, Dialog, Select } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { useCapability } from "@huhu/workbench";
import { useId, useState, type RefObject } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView } from "../shared/entries.js";
import type { Loan, LoanHistory, LoanList, LoanPayment } from "../shared/loans.js";
import { displayMoney, useLedgerAction } from "./primitives.js";

export function LedgerLoans({
  book,
  readOnly,
  onRecord,
  headingRef,
}: {
  book: Book;
  readOnly: boolean;
  onRecord(recordId: string): void;
  headingRef: RefObject<HTMLHeadingElement | null> | undefined;
}) {
  const list = useCapability<LoanList>("ledger.loans.list", { bookId: book.id });
  const [preview, setPreview] = useState<Loan>();
  return (
    <section className="hu-stack" aria-label="贷款">
      <h2 ref={headingRef} tabIndex={-1}>
        贷款
      </h2>
      {list.isPending ? <p role="status">正在读取贷款…</p> : null}
      {list.error ? <p role="alert">{list.error.message}</p> : null}
      {list.data && (
        <DataTable
          label="贷款"
          rows={list.data.rows}
          rowKey={({ id }) => id}
          empty={<p>还没有贷款。</p>}
          columns={[
            { id: "name", header: "贷款名称", cell: ({ definition }) => definition.name },
            {
              id: "method",
              header: "还款方式",
              cell: ({ definition }) => (definition.method === "equal-payment" ? "等额本息" : "等额本金"),
            },
            {
              id: "principal",
              header: "本金",
              compact: true,
              format: "amount",
              cell: ({ definition }) => displayMoney(definition.principalMinor, definition.currency),
            },
            { id: "months", header: "总期数", compact: true, cell: ({ definition }) => `${definition.months} 期` },
            { id: "generated", header: "补记", compact: true, cell: ({ generated }) => `已补记 ${generated} 期` },
          ]}
          rowActions={(loan) => <Button onClick={() => setPreview(loan)}>预览贷款历史补记</Button>}
        />
      )}
      <DialogPresence>
        {(presentation) =>
          preview && (
            <History
              presentation={presentation}
              key={preview.id}
              loan={preview}
              readOnly={readOnly || book.status !== "active"}
              close={() => setPreview(undefined)}
              onRecord={onRecord}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}

function History({
  presentation,
  loan,
  readOnly,
  close,
  onRecord,
}: { loan: Loan; readOnly: boolean; close(): void; onRecord(recordId: string): void } & {
  presentation?: DialogPresentation;
}) {
  const fieldId = useId();
  const { bookId, id, definition } = loan;
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId });
  const [accountId, setAccountId] = useState(definition.accountId);
  const [selected, setSelected] = useState<number[]>([]);
  const [feedback, setFeedback] = useState("");
  const history = useCapability<LoanHistory>("ledger.loans.previewHistory", { bookId, loanId: id, accountId });
  const action = useLedgerAction();
  const candidate =
    accounts.data?.accounts.filter(({ currency, status }) => currency === definition.currency && status === "active") ??
    [];
  const activeAccount = candidate.some(({ id }) => id === accountId);
  const due = history.data?.installments.filter(({ status }) => status === "due").map(({ number }) => number) ?? [];
  const eligible = selected.filter((number) => due.includes(number));
  const canSelect = !readOnly && history.data?.accountAvailable && !action.working && !history.isFetching;

  async function confirm() {
    if (!history.data || !canSelect || !eligible.length) return;
    const payments = await action.run<LoanPayment[]>("ledger.loans.confirmHistory", {
      ...history.data.preview,
      selected: eligible,
    });
    if (payments) {
      setSelected([]);
      setFeedback(`已确认 ${payments.length} 个所选期次。`);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      wide
      title="预览贷款历史补记"
      error={action.error ?? history.error?.message ?? accounts.error?.message}
      onClose={() => {
        if (!action.working) close();
      }}
      actions={
        <>
          <Button disabled={action.working} onClick={close}>
            {readOnly ? "关闭" : "取消"}
          </Button>
          {!readOnly && (
            <Button
              variant="primary"
              loading={action.working}
              disabled={!canSelect || eligible.length === 0}
              onClick={() => void confirm()}
            >
              确认所选期次
            </Button>
          )}
        </>
      }
    >
      <div className="hu-stack">
        <h3>{definition.name}</h3>
        {!readOnly && (
          <>
            <p>选中需要补记的到期期次。流水按各期原业务日入账。</p>
            <Field htmlFor={fieldId + "-account"} label="入账账户">
              <Select
                id={fieldId + "-account"}
                value={accountId}
                disabled={action.working || accounts.isPending}
                onChange={(event) => {
                  setAccountId(event.currentTarget.value);
                  setSelected([]);
                  setFeedback("");
                  action.clearError();
                }}
              >
                {!activeAccount && (
                  <option value={accountId} disabled>
                    原账户不可用
                  </option>
                )}
                {candidate.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            {history.data && !history.data.accountAvailable && <p role="status">请选择可用的同币种账户。</p>}
          </>
        )}
        {history.isPending && <p role="status">正在读取还款计划…</p>}
        {feedback && <p role="status">{feedback}</p>}
        {history.data && (
          <fieldset className="hu-stack">
            <legend>还款期次</legend>
            <DataTable
              label="还款计划"
              rows={history.data.installments}
              rowKey={({ number }) => String(number)}
              columns={[
                { id: "date", header: "到期日", cell: ({ date }) => <time dateTime={date}>{date}</time> },
                {
                  id: "payment",
                  header: "应付",
                  cell: ({ paymentMinor }) => displayMoney(paymentMinor, definition.currency),
                },
                {
                  id: "principal",
                  header: "本金",
                  cell: ({ principalMinor }) => displayMoney(principalMinor, definition.currency),
                },
                {
                  id: "interest",
                  header: "利息",
                  cell: ({ interestMinor }) => displayMoney(interestMinor, definition.currency),
                },
                {
                  id: "remaining",
                  header: "剩余本金",
                  cell: ({ remainingMinor }) => displayMoney(remainingMinor, definition.currency),
                },
                {
                  id: "status",
                  header: "状态",
                  cell: ({ status, number, date, recordId }) => {
                    if (status === "generated")
                      return recordId ? (
                        <Button disabled={action.working} onClick={() => onRecord(recordId)}>
                          查看第 {number} 期流水
                        </Button>
                      ) : (
                        "已补记 · 流水已移除"
                      );
                    if (status === "future") return "未到期";
                    if (status === "no-payment") return "无需记账";
                    if (readOnly) return "可补记";
                    return (
                      <label>
                        <input
                          type="checkbox"
                          aria-label={`补记第 ${number} 期 ${date}`}
                          disabled={!canSelect}
                          checked={eligible.includes(number)}
                          onChange={(event) =>
                            setSelected(
                              event.currentTarget.checked
                                ? [...selected, number]
                                : selected.filter((value) => value !== number),
                            )
                          }
                        />
                        可补记
                      </label>
                    );
                  },
                },
              ]}
            />
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
