import { Dialog, type DialogPresentation } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useCapability } from "@huhu/workbench";
import { Fragment } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView, RecordView } from "../shared/entries.js";
import { RecordAmount } from "./presentation.js";
import { recordKinds } from "./RecordEditor.js";

export function LinkedRecord({
  presentation,
  book,
  view,
  recordId,
  close,
}: { book: Book; view: AccountsView; recordId: string; close(): void } & { presentation?: DialogPresentation }) {
  const result = useCapability<RecordView>("ledger.records.get", { bookId: book.id, recordId });
  const record = result.data?.record;
  const account = (id: string) => view.accounts.find((row) => row.id === id)?.name ?? "原账户已缺失";
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="查看流水"
      error={result.error?.message}
      onClose={close}
      actions={<Button onClick={close}>返回流水</Button>}
    >
      {result.isPending && <p role="status">正在读取流水…</p>}
      {result.data && (
        <div className="hu-stack">
          <h3>{result.data.title}</h3>
          <p>
            <time dateTime={result.data.businessDate}>{result.data.businessDate}</time> ·{" "}
            <RecordAmount record={result.data.record} />
          </p>
          {record && (
            <dl className="ledger-book-details">
              <dt>账本</dt>
              <dd>{book.name}</dd>
              <dt>{recordKinds[record.type]}</dt>
              <dd>
                {record.type === "transfer"
                  ? account(record.fromAccountId) + " → " + account(record.toAccountId)
                  : account(record.accountId)}
              </dd>
              {record.categoryId && (
                <>
                  <dt>分类</dt>
                  <dd>{view.dictionary.find((item) => item.id === record.categoryId)?.name ?? "原分类已缺失"}</dd>
                </>
              )}
              {record.payee && (
                <>
                  <dt>交易对方</dt>
                  <dd>{record.payee}</dd>
                </>
              )}
              {record.memo && (
                <>
                  <dt>备注</dt>
                  <dd>{record.memo}</dd>
                </>
              )}
              {result.data.attachments.map((item) => (
                <Fragment key={item.id}>
                  <dt>凭证</dt>
                  <dd>
                    {item.fileName}
                    {item.missing && "（缺失）"}
                  </dd>
                </Fragment>
              ))}
            </dl>
          )}
        </div>
      )}
    </Dialog>
  );
}
