import { ledgerDecimalToMinor, ledgerMinorToDecimal } from "@huhu/contracts";
import { Field, DialogPresence, Banner, Button, Dialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { useCapability } from "@huhu/workbench";
import { Plus } from "lucide-react";
import { useContext, useId, useRef, useState, type FormEvent } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView, BasePreview, DictionaryItem } from "../shared/entries.js";
import { displayGroupedMoney } from "../shared/money.js";
import { accountTypes, useAccountEditor } from "./AccountEditor.js";
import { LedgerLayout, LedgerNavigationContext } from "./LedgerLayout.js";
import { bookVersion, displayMoney, fieldValue, useLedgerAction } from "./primitives.js";

type AccountRow = AccountsView["accounts"][number];
const dictionaryKinds: Record<DictionaryItem["kind"], string> = {
  "account-type": "账户类型",
  bank: "银行",
  category: "流水分类",
  tag: "流水标签",
};
type Editor =
  | { kind: "balance"; book: Book; row: AccountRow }
  | { kind: "dictionary"; book: Book; row?: DictionaryItem };

export function AccountsSection({ book, readOnly }: { book: Book; readOnly: boolean }) {
  const navigation = useContext(LedgerNavigationContext);
  const query = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  const action = useLedgerAction();
  const [editor, setEditor] = useState<Editor>();
  const [preview, setPreview] = useState<BasePreview>();
  const formId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const disabled = readOnly || book.status === "archived" || action.working;
  const accountEditor = useAccountEditor(query.data, disabled);
  if (!query.data)
    return (
      <LedgerLayout title="账户">
        {query.error ? (
          <Banner tone="danger">{query.error.message}</Banner>
        ) : (
          <Banner tone="blue">正在读取资金账户…</Banner>
        )}
      </LedgerLayout>
    );
  const view = query.data;

  function open(next: Editor) {
    action.clearError();
    setPreview(undefined);
    setEditor(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const version = bookVersion(editor.book);
    try {
      if (editor.kind === "dictionary") {
        if (
          await action.run("ledger.dictionaries.save", {
            ...version,
            id: editor.row?.id,
            kind: editor.row?.kind ?? fieldValue(form, "kind"),
            name: fieldValue(form, "name"),
            status: editor.row?.status ?? "active",
          })
        )
          setEditor(undefined);
      } else if (preview) {
        const { currentBalanceMinor: _balance, ...confirm } = preview;
        if (await action.run("ledger.accounts.confirmBalance", confirm)) setEditor(undefined);
      } else {
        const data = await action.run<BasePreview>(
          "ledger.accounts.previewBalance",
          {
            ...version,
            accountId: editor.row.id,
            effectiveBusinessDate: fieldValue(form, "day"),
            balanceMinor: ledgerDecimalToMinor(fieldValue(form, "balance"), editor.row.currency),
          },
          false,
        );
        if (data) setPreview(data);
      }
    } catch (error) {
      action.setError(error instanceof Error ? error.message : "请输入有效金额");
    }
  }

  return (
    <LedgerLayout
      title="账户"
      actions={
        <Button icon={Plus} disabled={disabled} onClick={() => accountEditor.open()}>
          新增账户
        </Button>
      }
    >
      {!editor && action.error && <Banner tone="danger">{action.error}</Banner>}
      <DataTable
        label="资金账户"
        rows={view.accounts}
        rowKey={(row) => row.id}
        empty={<p>还没有资金账户。</p>}
        columns={[
          {
            id: "name",
            header: "账户",
            cell: (row) => (
              <Button
                variant="ghost"
                controlSize="compact"
                title="查看账户流水"
                onClick={() => navigation?.showRecords({ accountIds: [row.id] })}
              >
                {row.name}
              </Button>
            ),
          },
          {
            id: "type",
            header: "类型",
            cell: (row) =>
              view.dictionary.find(({ id }) => id === row.labels.accountTypeId)?.name ?? accountTypes[row.type],
          },
          {
            id: "bank",
            header: "银行",
            cell: (row) => view.dictionary.find(({ id }) => id === row.labels.bankId)?.name ?? "—",
          },
          {
            id: "balance",
            header: "余额",
            compact: true,
            format: "amount",
            cell: (row) => displayGroupedMoney(row.balanceMinor, row.currency),
          },
          { id: "status", header: "状态", cell: (row) => (row.status === "active" ? "使用中" : "已归档") },
          {
            id: "actions",
            header: "操作",
            compact: true,
            cell: (row) => (
              <div className="hu-toolbar ledger-row-actions">
                <Button disabled={disabled} aria-label={`编辑账户 ${row.name}`} onClick={() => accountEditor.open(row)}>
                  编辑
                </Button>
                <Button
                  disabled={disabled || row.status === "archived"}
                  aria-label={`校准余额 ${row.name}`}
                  onClick={() => open({ kind: "balance", book: view.book, row })}
                >
                  校准余额
                </Button>
                <Button
                  disabled={disabled}
                  onClick={() =>
                    void action.run("ledger.accounts.setStatus", {
                      ...bookVersion(view.book),
                      accountId: row.id,
                      status: row.status === "active" ? "archived" : "active",
                    })
                  }
                >
                  {row.status === "active" ? "归档" : "恢复"}
                </Button>
              </div>
            ),
          },
        ]}
      />
      <section className="hu-stack" aria-label="分类与标签">
        <div className="hu-toolbar">
          <h2>分类与标签</h2>
          <Button icon={Plus} disabled={disabled} onClick={() => open({ kind: "dictionary", book: view.book })}>
            新增字典条目
          </Button>
        </div>
        {view.dictionary.length === 0 ? (
          <p>还没有自定义字典条目。</p>
        ) : (
          <DataTable
            label="分类与标签"
            rows={view.dictionary}
            rowKey={(row) => row.id}
            columns={[
              { id: "kind", header: "分类", cell: (row) => dictionaryKinds[row.kind] },
              { id: "name", header: "名称", cell: (row) => row.name },
              { id: "status", header: "状态", cell: (row) => (row.status === "active" ? "使用中" : "已归档") },
              {
                id: "actions",
                header: "操作",
                cell: (row) => (
                  <div className="hu-toolbar">
                    <Button
                      disabled={disabled}
                      aria-label={`编辑字典 ${row.name}`}
                      onClick={() => open({ kind: "dictionary", book: view.book, row })}
                    >
                      编辑
                    </Button>
                    <Button
                      disabled={disabled}
                      onClick={() =>
                        void action.run("ledger.dictionaries.save", {
                          ...bookVersion(view.book),
                          id: row.id,
                          kind: row.kind,
                          name: row.name,
                          status: row.status === "active" ? "archived" : "active",
                        })
                      }
                    >
                      {row.status === "active" ? "归档" : "恢复"}
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </section>
      {accountEditor.dialog}
      <DialogPresence>
        {(presentation) =>
          editor && (
            <Dialog
              {...presentation}
              title={editor.kind === "balance" ? "校准余额" : "编辑分类与标签"}
              onClose={() => {
                if (!action.working) setEditor(undefined);
              }}
              error={action.error}
              {...(preview && { initialFocusRef: cancel })}
              actions={
                <>
                  <Button ref={cancel} disabled={action.working} onClick={() => setEditor(undefined)}>
                    取消
                  </Button>
                  <Button type="submit" form={formId} variant="primary" disabled={disabled}>
                    {editor.kind === "balance" ? (preview ? "确认校准" : "预览校准") : "保存字典条目"}
                  </Button>
                </>
              }
            >
              <form id={formId} className="hu-stack" onSubmit={submit}>
                {editor.kind === "dictionary" ? (
                  <>
                    <Field htmlFor={formId + "-kind"} label="字典类别">
                      <Select id={formId + "-kind"} name="kind" disabled={!!editor.row} defaultValue={editor.row?.kind}>
                        {Object.entries(dictionaryKinds).map(([kind, label]) => (
                          <option key={kind} value={kind}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field htmlFor={formId + "-name"} label="字典名称">
                      <input
                        id={formId + "-name"}
                        name="name"
                        required
                        maxLength={100}
                        defaultValue={editor.row?.name}
                      />
                    </Field>
                  </>
                ) : preview ? (
                  <>
                    <p>
                      {preview.effectiveBusinessDate} 的现有余额为{" "}
                      {displayMoney(preview.currentBalanceMinor, editor.row.currency)}。
                    </p>
                    <p>
                      新日初基准为 {displayMoney(preview.balanceMinor, editor.row.currency)}。
                      {preview.replacedRevision && "同日旧基准将保留在历史中。"}
                    </p>
                    <Button onClick={() => setPreview(undefined)}>修改校准</Button>
                  </>
                ) : (
                  <>
                    <p>
                      {editor.row.name} · {editor.row.currency}
                    </p>
                    <CalendarDateField
                      label="生效业务日"
                      showLabel
                      timeZone={view.zone}
                      name="day"
                      required
                      defaultValue={view.businessDate}
                    />
                    <Field htmlFor={formId + "-balance"} label="日初校准余额">
                      <input
                        id={formId + "-balance"}
                        name="balance"
                        inputMode="decimal"
                        required
                        defaultValue={ledgerMinorToDecimal(editor.row.balanceMinor, editor.row.currency)}
                      />
                    </Field>
                    <ul aria-label="余额基准历史">
                      {editor.row.bases.map((base) => (
                        <li key={base.revision}>
                          {base.effectiveBusinessDate} · {displayMoney(base.balanceMinor, editor.row.currency)}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </form>
            </Dialog>
          )
        }
      </DialogPresence>
    </LedgerLayout>
  );
}
