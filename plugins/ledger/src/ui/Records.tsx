import { ledgerDecimalToMinor, type LedgerRecord } from "@huhu/contracts";
import { Banner, Button, CalendarDateRangeField, Card, ChoiceSwitch, DataTable, Dialog, EmptyState, FormDialog, Select, SortableControls, SortableList, type DateRange } from "@huhu/ui";
import { host, useCapability } from "@huhu/workbench";
import { CircleAlert, ListFilter, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import { RecordKind, type AccountsView, type BatchPreview, type InputBatch, type RecordFilters, type RecordsPage, type RecordView } from "../shared/entries.js";
import type { CsvResult } from "../shared/imports.js";
import { defaultCards, type ReportCards } from "../shared/reports.js";
import { LedgerLayout } from "./LedgerLayout.js";
import { LedgerMoneySummary, ledgerDatePresets } from "./presentation.js";
import { FinancialNotesButton } from "./FinancialNotes.js";
import { ImportWizard } from "./ImportWizard.js";
import { OverviewActivityCards, OverviewReportCharts, type CycleTarget } from "./OverviewActivity.js";
import { ReconciliationDialog, type ReconciliationTarget } from "./ReconciliationDialog.js";
import { RecordFilterPicker } from "./RecordFilterPicker.js";
import { AttachmentsDialog, RecordEditor, recordKinds } from "./RecordEditor.js";
import { bookVersion, currencies, displayMoney, downloadFile, fieldValue, LedgerField, useLedgerAction, useNarrowContainer } from "./primitives.js";

type Editor = { book: Book; row?: RecordView };
type Batch = { input: z.infer<typeof InputBatch>; preview: BatchPreview };
type FilterDraft = {
  filters: RecordFilters;
  dates: DateRange | null;
  onlyOffset: boolean;
  values: Record<string, string>;
  version: number;
};

const pageSize = 25;
const typeOptions = RecordKind.options.map((id) => ({ id, label: recordKinds[id] }));

function amount(record: LedgerRecord) {
  return record.type === "transfer" ? `${displayMoney(record.fromAmountMinor, record.fromCurrency)} → ${displayMoney(record.toAmountMinor, record.toCurrency)}` : displayMoney(record.amountMinor, record.currency);
}

export function RecordsSection({
  book,
  readOnly,
  openResource,
  quickEntry,
  consumeQuickEntry,
  linkedRecordId,
  openLinkedRecord,
  closeLinkedRecord,
}: {
  book: Book;
  readOnly: boolean;
  quickEntry: boolean;
  consumeQuickEntry(): void;
  linkedRecordId: string | undefined;
  openLinkedRecord(id: string): void;
  closeLinkedRecord(): void;
  openResource(path: string): void;
}) {
  const [filters, setFilters] = useState<RecordFilters>({});
  const [page, setPage] = useState(1);
  const [dates, setDates] = useState<DateRange | null>(null);
  const [onlyOffset, setOnlyOffset] = useState(false);
  const includeOffset = filters.offset !== false;
  const [formVersion, setFormVersion] = useState(0);
  const records = useCapability<RecordsPage>("ledger.records.list", { bookId: book.id, filters, page, pageSize });
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  const [editor, setEditor] = useState<Editor>();
  const [attachment, setAttachment] = useState<string>();
  const [importOpen, setImportOpen] = useState(false);
  const [reconciliation, setReconciliation] = useState<ReconciliationTarget>();
  const [selection, setSelection] = useState<RecordView[]>([]);
  const [batchAction, setBatchAction] = useState<"update" | "delete">();
  const [batch, setBatch] = useState<Batch>();
  const [batchField, setBatchField] = useState("memo");
  const [localError, setLocalError] = useState<string>();
  // 窄于 760px 时筛选收成一个按钮并居中弹出；弹窗里的字段取自最近一次「应用」的值，没点「应用」的输入不会生效。
  const [filterDraft, setFilterDraft] = useState<FilterDraft | null>(null);
  const [applied, setApplied] = useState<Record<string, string>>({});
  const { narrow, attach } = useNarrowContainer(760);
  const draft = narrow ? filterDraft : null;
  const formFilters = draft?.filters ?? filters;
  const formDates = draft ? draft.dates : dates;
  const formOnlyOffset = draft?.onlyOffset ?? onlyOffset;
  const formValues = draft?.values ?? applied;
  const dialogForm = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useLedgerAction();
  const locked = readOnly || book.status === "archived";
  const view = accounts.data;
  const data = records.data;

  useEffect(() => {
    if (quickEntry && view && !locked) {
      setEditor({ book: view.book });
      consumeQuickEntry();
    }
  }, [consumeQuickEntry, locked, quickEntry, view]);

  useEffect(() => {
    if (!narrow) setFilterDraft(null);
  }, [narrow]);

  function openFilters() {
    setLocalError(undefined);
    setFilterDraft({
      filters,
      dates: filters.from && filters.to ? { from: filters.from, to: filters.to } : null,
      onlyOffset: filters.offset === true,
      values: applied,
      version: 0,
    });
  }

  function closeFilters() {
    setLocalError(undefined);
    setFilterDraft(null);
  }

  function replaceFilters(next: RecordFilters) {
    setFilters(next);
    setSelection([]);
    setPage(1);
  }

  function changePicked<K extends "types" | "accountIds">(key: K, value: NonNullable<RecordFilters[K]>) {
    const next = { ...formFilters };
    if (value.length) next[key] = value;
    else delete next[key];
    if (draft) setFilterDraft({ ...draft, filters: next });
    else replaceFilters(next);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(undefined);
    const form = new FormData(event.currentTarget);
    const value = (name: string) => fieldValue(form, name);
    const currency = value("currency") as RecordFilters["currency"];
    const min = value("min");
    const max = value("max");
    try {
      if ((min || max) && !currency) throw new Error("筛选金额时请选择对应币种");
      const minMinor = min ? ledgerDecimalToMinor(min, currency!) : undefined;
      const maxMinor = max ? ledgerDecimalToMinor(max, currency!) : undefined;
      if (minMinor && maxMinor && BigInt(minMinor) > BigInt(maxMinor)) throw new Error("最小金额须小于或等于最大金额");
      setApplied(Object.fromEntries(["query", "toAccountId", "currency", "categoryId", "tagId", "min", "max", "payee", "memo"].map((name) => [name, value(name)])));
      if (draft) {
        setDates(formDates);
        setOnlyOffset(formOnlyOffset);
        closeFilters();
      }
      replaceFilters({
        ...formDates,
        ...(formFilters.types && { types: formFilters.types }),
        ...(formFilters.accountIds && { accountIds: formFilters.accountIds }),
        ...(currency && { currency }),
        ...(minMinor && { minMinor }),
        ...(maxMinor && { maxMinor }),
        ...(formFilters.offset === false ? { offset: false } : formOnlyOffset ? { offset: true } : {}),
        ...Object.fromEntries(["query", "toAccountId", "categoryId", "tagId", "payee", "memo"].flatMap((name) => (value(name) ? [[name, value(name)]] : []))),
      });
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : "请检查筛选条件");
    }
  }

  function changeSelection(keys: ReadonlySet<string>) {
    if (!data) return;
    setSelection((previous) => {
      const kept = previous.filter(({ record }) => keys.has(record.id));
      const keptIds = new Set(kept.map(({ record }) => record.id));
      return [...kept, ...data.rows.filter(({ record }) => keys.has(record.id) && !keptIds.has(record.id))];
    });
  }

  function openBatch(kind: "update" | "delete") {
    action.clearError();
    setBatch(undefined);
    setBatchField("memo");
    setBatchAction(kind);
  }

  async function exportSelection() {
    const result = await action.run<import("zod").infer<typeof CsvResult>>("ledger.exports.csv", { bookId: book.id, filters }, false);
    if (!result) return;
    try {
      const desktop = host();
      if (desktop) await desktop.saveTextFile(result.fileName, result.csv);
      else downloadFile(result.fileName, new Blob([result.csv], { type: "text/csv;charset=utf-8" }));
    } catch {
      action.setError("无法保存导出的 CSV");
    }
  }

  async function submitBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !batchAction) return;
    if (batch) {
      if (await action.run("ledger.records.confirmBatch", { ...batch.input, previewId: batch.preview.previewId })) {
        setSelection([]);
        setPage(1);
        setBatchAction(undefined);
        setBatch(undefined);
      }
      return;
    }
    const form = new FormData(event.currentTarget);
    const next = fieldValue(form, "value");
    const patch = batchField === "tagIds" ? { tagIds: next ? [next] : [] } : batchField === "categoryId" ? { categoryId: next || null } : batchField === "payee" ? { payee: next || null } : { memo: next || null };
    const input: z.infer<typeof InputBatch> = {
      ...bookVersion(data.book),
      selection: selection.map(({ record }) => ({ recordId: record.id, recordRevision: record.revision })),
      action: batchAction === "delete" ? { kind: "delete" } : { kind: "update", patch },
    };
    const preview = await action.run<BatchPreview>("ledger.records.previewBatch", input, false);
    if (preview) setBatch({ input, preview });
  }

  if (!view) return <LedgerLayout title="流水">{accounts.error ? <Banner tone="danger">{accounts.error.message}</Banner> : <Banner tone="blue">正在读取资金账户…</Banner>}</LedgerLayout>;
  const currencyOptions = [...new Set([...currencies, book.defaultCurrency, ...view.accounts.map(({ currency }) => currency)])];
  const optionAccounts = view.accounts.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
  const dictionaryOptions = (kind: "category" | "tag", activeOnly = false) =>
    view.dictionary
      .filter((entry) => entry.kind === kind && (!activeOnly || entry.status === "active"))
      .map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ));

  const searchField = <input type="search" aria-label="搜索流水" placeholder="搜索备注、交易方…" name="query" maxLength={500} defaultValue={formValues["query"] ?? ""} />;
  const rangeField = (
    <CalendarDateRangeField label="流水期间" timeZone={view.zone} value={formDates} onChange={(next) => (draft ? setFilterDraft({ ...draft, dates: next }) : setDates(next))} presets={ledgerDatePresets(view.businessDate)} />
  );
  const pickers = (
    <>
      <RecordFilterPicker label="类型" options={typeOptions} value={formFilters.types ?? []} onChange={(types) => changePicked("types", types)} />
      <RecordFilterPicker label="账户" options={view.accounts.map(({ id, name }) => ({ id, label: name }))} value={formFilters.accountIds ?? []} onChange={(accountIds) => changePicked("accountIds", accountIds)} />
    </>
  );
  const advancedFields = (
    <div className="hu-toolbar">
      <LedgerField label="转入账户">
        <Select name="toAccountId" defaultValue={formValues["toAccountId"] ?? ""}>
          <option value="">全部</option>
          {optionAccounts}
        </Select>
      </LedgerField>
      <LedgerField label="币种">
        <Select name="currency" defaultValue={formValues["currency"] ?? ""}>
          <option value="">全部</option>
          {currencyOptions.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
      </LedgerField>
      <LedgerField label="分类">
        <Select name="categoryId" defaultValue={formValues["categoryId"] ?? ""}>
          <option value="">全部</option>
          {dictionaryOptions("category")}
        </Select>
      </LedgerField>
      <LedgerField label="标签">
        <Select name="tagId" defaultValue={formValues["tagId"] ?? ""}>
          <option value="">全部</option>
          {dictionaryOptions("tag")}
        </Select>
      </LedgerField>
      <label className="ledger-option">
        <input
          type="checkbox"
          checked={formOnlyOffset}
          disabled={formFilters.offset === false}
          onChange={(event) => (draft ? setFilterDraft({ ...draft, onlyOffset: event.currentTarget.checked }) : setOnlyOffset(event.currentTarget.checked))}
        />
        只看已平账流水
      </label>
      <LedgerField label="最小金额">
        <input name="min" inputMode="decimal" defaultValue={formValues["min"] ?? ""} />
      </LedgerField>
      <LedgerField label="最大金额">
        <input name="max" inputMode="decimal" defaultValue={formValues["max"] ?? ""} />
      </LedgerField>
      <LedgerField label="交易对方">
        <input name="payee" maxLength={500} defaultValue={formValues["payee"] ?? ""} />
      </LedgerField>
      <LedgerField label="备注包含">
        <input name="memo" maxLength={500} defaultValue={formValues["memo"] ?? ""} />
      </LedgerField>
    </div>
  );
  function clearFilters() {
    replaceFilters({});
    setFormVersion((version) => version + 1);
    setDates(null);
    setOnlyOffset(false);
    setApplied({});
    setLocalError(undefined);
  }

  function clearFilterDraft() {
    setLocalError(undefined);
    setFilterDraft((current) => current && { filters: {}, dates: null, onlyOffset: false, values: {}, version: current.version + 1 });
  }

  const bulkActions =
    selection.length > 0 && !locked ? (
      <>
        <Button onClick={() => openBatch("update")}>批量编辑 {selection.length} 笔</Button>
        <Button variant="danger" onClick={() => openBatch("delete")}>
          批量删除 {selection.length} 笔
        </Button>
        <Button onClick={() => setSelection([])}>取消选择</Button>
      </>
    ) : null;

  const displayBook = data?.book ?? book;
  const canAdd = !locked && view.accounts.some(({ status }) => status === "active");
  const createRecord = () => setEditor({ book: view.book });
  const editRecord = (row: RecordView) => setEditor({ book: displayBook, row });
  const filtered = Object.keys(filters).length > 0;

  return (
    <LedgerLayout
      title="流水"
      actions={
        <Button icon={Plus} variant="primary" disabled={!canAdd} onClick={createRecord}>
          记一笔
        </Button>
      }
      toolbarStart={
        <>
          <Button disabled={locked} onClick={() => setImportOpen(true)}>
            导入账单
          </Button>
          <Button disabled={action.working} onClick={() => void exportSelection()}>
            导出筛选 CSV
          </Button>
          <Button disabled={locked} onClick={() => setReconciliation({ mode: "merge" })}>
            去重
          </Button>
          <Button disabled={locked} onClick={() => setReconciliation({ mode: "offset" })}>
            查找平账
          </Button>
        </>
      }
      toolbarEnd={
        <div className="ledger-option">
          <ChoiceSwitch
            label="包含已平账流水"
            checked={includeOffset}
            onChange={(checked) => {
              if (!checked) setOnlyOffset(false);
              const { offset: _offset, ...remaining } = filters;
              replaceFilters(checked ? remaining : { ...remaining, offset: false });
            }}
          />
          <span aria-hidden>包含已平账流水</span>
        </div>
      }
    >
      <span ref={attach} hidden data-ledger-measure="" />
      {narrow ? (
        <div className="hu-toolbar">
          <Button icon={ListFilter} aria-haspopup="dialog" data-active={Object.keys(filters).length ? "" : undefined} onClick={openFilters}>
            筛选
          </Button>
          {Object.keys(filters).length ? <Button onClick={clearFilters}>清除筛选</Button> : null}
        </div>
      ) : (
        <form key={formVersion} className="ledger-record-filters" aria-label="筛选流水" onSubmit={applyFilters}>
          <div className="hu-toolbar">
            {searchField}
            {rangeField}
            {pickers}
            <Button type="submit">应用筛选</Button>
            <Button onClick={clearFilters}>清除筛选</Button>
          </div>
          <details className="hu-form-advanced">
            <summary>更多筛选</summary>
            {advancedFields}
          </details>
        </form>
      )}
      {((!draft && localError) || (!batchAction && action.error)) && <Banner tone="danger">{(!draft && localError) || action.error}</Banner>}
      <section className="ledger-record-table">
        <div className="hu-toolbar">
          <h3>流水明细</h3>
          {data && !records.isError ? <p role="status">{data.total} 笔</p> : null}
        </div>
        {data?.totals.length && !records.isError ? (
          <ul className="ledger-record-totals" aria-label="筛选汇总">
            {data.totals.map((total) => (
              <li key={total.currency}>
                {total.currency} · 收入 {displayMoney(total.incomeMinor, total.currency)} · 支出 {displayMoney(total.expenseMinor, total.currency)}
                {" · 净收入 "}
                {displayMoney(total.netMinor, total.currency)} · 转入 {displayMoney(total.transferInMinor, total.currency)} · 转出 {displayMoney(total.transferOutMinor, total.currency)}
              </li>
            ))}
          </ul>
        ) : null}
        <DataTable
          label="流水明细"
          rows={records.isError ? [] : (data?.rows ?? [])}
          rowKey={(row) => row.record.id}
          loading={records.isPending}
          loadingLabel="正在读取流水…"
          empty={
            records.error ? (
              <EmptyState
                icon={CircleAlert}
                title={records.error.message}
                action={
                  <Button icon={RotateCcw} controlSize="compact" variant="ghost" onClick={() => void records.refetch()}>
                    重试
                  </Button>
                }
              />
            ) : filtered ? (
              <EmptyState
                title="没有匹配的流水。"
                action={
                  <Button icon={X} controlSize="compact" variant="ghost" onClick={clearFilters}>
                    清除筛选
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="尚无账本流水。"
                action={
                  canAdd && (
                    <Button icon={Plus} controlSize="compact" variant="ghost" onClick={createRecord}>
                      记一笔
                    </Button>
                  )
                }
              />
            )
          }
          {...(!locked && {
            onOpen: editRecord,
            selection: {
              keys: new Set(selection.map(({ record }) => record.id)),
              onChange: changeSelection,
              actions: bulkActions,
            },
          })}
          columns={[
            {
              id: "title",
              header: "事项",
              width: 176,
              cell: (row) => (
                <span>
                  <Button variant="ghost" onClick={() => openLinkedRecord(row.record.id)}>{row.title}</Button>
                  {row.offset ? " · 已平账" : ""}
                  {row.legacyOffset ? " · 旧报表排除" : ""}
                </span>
              ),
            },
            { id: "date", header: "业务日", width: 112, className: "ledger-nowrap", cell: (row) => row.businessDate },
            { id: "type", header: "类型", width: 80, className: "ledger-nowrap", cell: ({ record }) => recordKinds[record.type] },
            {
              id: "account",
              header: "资金账户",
              width: 124,
              cell: ({ record }) => {
                const name = (id: string) => view.accounts.find((row) => row.id === id)?.name ?? "原账户已缺失";
                return record.type === "transfer" ? name(record.fromAccountId) + " → " + name(record.toAccountId) : name(record.accountId);
              },
            },
            { id: "amount", header: "金额", width: 132, compact: true, className: "ledger-amount", cell: ({ record }) => amount(record) },
          ]}
          rowActionsWidth={300}
          rowActions={(row) => (
            <div className="ledger-record-actions">
              <Button disabled={locked} variant="ghost" controlSize="compact" aria-label={`编辑 ${row.title}`} onClick={() => editRecord(row)}>
                编辑
              </Button>
              <Button
                disabled={locked || action.working}
                variant="ghost"
                controlSize="compact"
                aria-label={`复制 ${row.title}`}
                onClick={() =>
                  void action.run("ledger.records.clone", {
                    ...bookVersion(displayBook),
                    recordId: row.record.id,
                    recordRevision: row.record.revision,
                  })
                }
              >
                复制
              </Button>
              <Button variant="ghost" controlSize="compact" aria-label={`凭证 ${row.title}`} onClick={() => setAttachment(row.record.id)}>
                凭证{row.attachments.some(({ missing }) => missing) ? " · 缺失" : row.attachments.length ? ` ${row.attachments.length}` : ""}
              </Button>
              <FinancialNotesButton book={book} owner={{ kind: "record", id: row.record.id }} title={row.title} readOnly={readOnly} openResource={openResource} />
              {row.record.type !== "transfer" && (
                <Button
                  variant="ghost"
                  controlSize="compact"
                  disabled={locked}
                  aria-label={`${row.offset ? "撤销平账" : "平账"} ${row.title}`}
                  onClick={() => setReconciliation({ mode: row.offset ? "undo" : "offset", recordId: row.record.id })}
                >
                  {row.offset ? "撤销平账" : "平账"}
                </Button>
              )}
              {row.legacyOffset && (
                <Button
                  disabled={locked || action.working}
                  variant="ghost"
                  controlSize="compact"
                  onClick={() =>
                    void action.run("ledger.reconciliation.clearLegacyOffset", {
                      ...bookVersion(displayBook),
                      recordId: row.record.id,
                    })
                  }
                >
                  清除旧平账标记
                </Button>
              )}
            </div>
          )}
        />
        {data && !records.isError ? (
          <div className="hu-toolbar" aria-label="分页">
            <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
              上一页
            </Button>
            <span>第 {page} 页</span>
            <Button disabled={page * pageSize >= data.total} onClick={() => setPage(page + 1)}>
              下一页
            </Button>
          </div>
        ) : null}
      </section>
      {editor && <RecordEditor book={editor.book} view={view} {...(editor.row && { row: editor.row })} onClose={() => setEditor(undefined)} />}
      <FormDialog
        open={draft !== null}
        title="筛选流水"
        error={localError}
        onClose={closeFilters}
        dismissOnBackdrop
        main={
          <div className="hu-stack" key={draft?.version ?? 0}>
            {searchField}
            {rangeField}
            {pickers}
            {advancedFields}
          </div>
        }
        onSubmit={applyFilters}
        actions={(formId) => (
          <>
            <Button onClick={closeFilters}>取消</Button>
            <Button onClick={clearFilterDraft}>清除筛选</Button>
            <Button type="submit" form={formId} variant="primary">
              应用筛选
            </Button>
          </>
        )}
      />
      {linkedRecordId && <LinkedRecord book={book} recordId={linkedRecordId} close={closeLinkedRecord} />}
      {importOpen && <ImportWizard view={view} onClose={() => setImportOpen(false)} />}
      {reconciliation && <ReconciliationDialog view={view} target={reconciliation} filters={filters} onClose={() => setReconciliation(undefined)} />}
      {attachment && <AttachmentsDialog book={data?.book ?? view.book} recordId={attachment} readOnly={locked} onClose={() => setAttachment(undefined)} />}
      {batchAction && (
        <Dialog
          open
          title={batchAction === "delete" ? "批量删除流水" : "批量编辑流水"}
          error={action.error}
          onClose={() => {
            if (!action.working) setBatchAction(undefined);
          }}
          initialFocusRef={cancel}
          actions={
            <>
              <Button ref={cancel} disabled={action.working} onClick={() => setBatchAction(undefined)}>
                取消
              </Button>
              <Button type="submit" form={dialogForm} variant={batchAction === "delete" && batch ? "danger" : "primary"} disabled={action.working}>
                {batch ? (batchAction === "delete" ? "确认删除" : "确认修改") : "预览变更"}
              </Button>
            </>
          }
        >
          <form id={dialogForm} className="hu-stack" onSubmit={submitBatch}>
            <p>已选 {selection.length} 笔流水。</p>
            {batch ? (
              <p>
                此次变更涉及 {batch.preview.count} 笔和 {batch.preview.attachmentCount} 份受管凭证。
              </p>
            ) : (
              batchAction === "update" && (
                <>
                  <LedgerField label="修改字段">
                    <Select value={batchField} onChange={(event) => setBatchField(event.currentTarget.value)}>
                      <option value="memo">备注</option>
                      <option value="payee">交易对方</option>
                      <option value="categoryId">分类</option>
                      <option value="tagIds">标签</option>
                    </Select>
                  </LedgerField>
                  <LedgerField label="新值">
                    {batchField === "categoryId" || batchField === "tagIds" ? (
                      <Select key={batchField} name="value">
                        <option value="">清空</option>
                        {dictionaryOptions(batchField === "categoryId" ? "category" : "tag", true)}
                      </Select>
                    ) : (
                      <input key={batchField} name="value" maxLength={500} />
                    )}
                  </LedgerField>
                </>
              )
            )}
          </form>
        </Dialog>
      )}
    </LedgerLayout>
  );
}

function LinkedRecord({ book, recordId, close }: { book: Book; recordId: string; close(): void }) {
  const result = useCapability<RecordView>("ledger.records.get", { bookId: book.id, recordId });
  return (
    <Dialog open title="查看流水" error={result.error?.message} onClose={close} actions={<Button onClick={close}>关闭</Button>}>
      {result.isPending && <p role="status">正在读取流水…</p>}
      {result.data && (
        <div className="hu-stack">
          <h3>{result.data.title}</h3>
          <p>
            <time dateTime={result.data.businessDate}>{result.data.businessDate}</time> · {amount(result.data.record)}
          </p>
          {result.data.record.memo && <p>{result.data.record.memo}</p>}
        </div>
      )}
    </Dialog>
  );
}

const cardLabels = { summary: "本月汇总", recent: "最近流水", balances: "账户余额" };

export function Overview({ book, readOnly, openResource, onSection, onCycle }: { book: Book; readOnly: boolean; openResource(path: string): void; onSection(section: string): void; onCycle(target: CycleTarget): void }) {
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  const prefs = useCapability<{ revision: string; cards: ReportCards }>("ledger.reports.preferences", { bookId: book.id });
  const action = useLedgerAction();
  const [recordBook, setRecordBook] = useState<Book>();
  const [draft, setDraft] = useState<{ revision: string; cards: ReportCards } | null>(null);
  const cards = prefs.data?.cards ?? defaultCards;
  const open = book.status === "active" && !readOnly;
  const day = accounts.data?.businessDate;
  const showSummary = cards.some(({ id, visible }) => id === "summary" && visible);
  const monthly = useCapability<RecordsPage>(
    "ledger.records.list",
    {
      bookId: book.id,
      pageSize: 1,
      filters: day ? { from: day.slice(0, 7) + "-01", to: day, offset: false } : {},
    },
    { enabled: !!day && showSummary },
  );
  const recent = useCapability<RecordsPage>("ledger.records.list", { bookId: book.id, pageSize: 5, filters: { offset: false } }, { enabled: cards.some(({ id, visible }) => id === "recent" && visible) });
  const assets = new Map<Book["defaultCurrency"], bigint>([[book.defaultCurrency, 0n]]);
  for (const account of accounts.data?.accounts ?? []) {
    assets.set(account.currency, (assets.get(account.currency) ?? 0n) + BigInt(account.balanceMinor));
  }
  const totals = new Map(monthly.data?.totals.map((total) => [total.currency, total] as const));
  const overviewCurrencies = new Set([...assets.keys(), ...totals.keys()]);

  async function save() {
    if (!draft) return;
    const updated = await action.run("ledger.reports.savePreferences", { bookId: book.id, expectedRevision: draft.revision, cards: draft.cards });
    if (updated) setDraft(null);
  }
  return (
    <LedgerLayout
      title="总览"
      label="账本总览"
      actions={
        <Button icon={Plus} variant="primary" disabled={!open || !accounts.data?.accounts.some(({ status }) => status === "active")} onClick={() => setRecordBook(accounts.data?.book)}>
          记一笔
        </Button>
      }
      toolbarEnd={
        <>
          <FinancialNotesButton book={book} owner={{ kind: "book" }} title={book.name} readOnly={readOnly} openResource={openResource} />
          {open && prefs.data ? (
            <Button
              onClick={() => {
                action.clearError();
                setDraft(structuredClone(prefs.data!));
              }}
            >
              调整总览卡片
            </Button>
          ) : null}
        </>
      }
    >
      {accounts.error || monthly.error || recent.error || prefs.error ? <Banner tone="danger">{accounts.error?.message ?? monthly.error?.message ?? recent.error?.message ?? prefs.error?.message}</Banner> : null}
      {showSummary &&
        monthly.data &&
        accounts.data &&
        [...overviewCurrencies].map((currency) => {
          const total = totals.get(currency);
          return (
            <LedgerMoneySummary
              key={currency}
              label="本月"
              currency={currency}
              assetsMinor={(assets.get(currency) ?? 0n).toString()}
              incomeMinor={total?.incomeMinor ?? "0"}
              expenseMinor={total?.expenseMinor ?? "0"}
              netMinor={total?.netMinor ?? "0"}
            />
          );
        })}
      <div className="ledger-overview-grid">
        {cards
          .filter(({ visible }) => visible)
          .flatMap(({ id }) => {
            if (id === "summary") return day ? [<OverviewReportCharts key={id} book={book} today={day} openReports={() => onSection("reports")} />] : [];
            return [
              <Card key={id} title={cardLabels[id]} actions={<Button onClick={() => onSection(id === "recent" ? "records" : "accounts")}>{id === "recent" ? "全部流水" : "管理账户"}</Button>}>
                {id === "recent" && recent.data ? (
                  recent.data.rows.length ? (
                    <dl className="ledger-money-list">
                      {recent.data.rows.map(({ record, title, businessDate }) => (
                        <div key={record.id}>
                          <dt>
                            <time dateTime={businessDate}>{businessDate.slice(5).replace("-", "/")}</time> {title}
                          </dt>
                          <dd className="ledger-amount">{amount(record)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="ledger-card-empty">还没有流水。</p>
                  )
                ) : null}
                {id === "balances" && accounts.data && (
                  <dl className="ledger-money-list">
                    {accounts.data.accounts.map((account) => (
                      <div key={account.id}>
                        <dt>{account.name}</dt>
                        <dd className="ledger-amount">{displayMoney(account.balanceMinor, account.currency)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </Card>,
            ];
          })}
      </div>
      <OverviewActivityCards book={book} openBudgets={() => onSection("budgets")} openCycles={onCycle} />
      {recordBook && accounts.data && <RecordEditor book={recordBook} view={accounts.data} onClose={() => setRecordBook(undefined)} />}
      {draft ? (
        <OverviewCardsDialog
          cards={draft.cards}
          error={action.error}
          working={action.working}
          onChange={(cards) => setDraft({ ...draft, cards })}
          onSave={() => void save()}
          onClose={() => {
            if (!action.working) setDraft(null);
          }}
        />
      ) : null}
    </LedgerLayout>
  );
}

/** 总览卡片顺序与显示：手柄拖动、方向键和上/下移走同一条路径，真实顺序写进草稿，保存才落库，取消还原。 */
export function OverviewCardsDialog({ cards, error, working, onChange, onSave, onClose }: { cards: ReportCards; error: string | undefined; working: boolean; onChange(cards: ReportCards): void; onSave(): void; onClose(): void }) {
  function reorder(ids: string[]) {
    const byId = new Map(cards.map((card) => [card.id, card]));
    onChange(ids.flatMap((id) => byId.get(id as ReportCards[number]["id"]) ?? []));
  }
  return (
    <Dialog
      open
      title="调整总览卡片"
      error={error}
      busy={working}
      onClose={onClose}
      actions={
        <Button loading={working} onClick={onSave}>
          保存卡片
        </Button>
      }
    >
      <SortableList
        aria-label="总览卡片顺序"
        items={cards}
        getId={({ id }) => id}
        getLabel={({ id }) => cardLabels[id]}
        disabled={working}
        onReorder={reorder}
        renderItem={({ id, visible }, controls) => (
          <div className="hu-toolbar">
            <label>
              <input type="checkbox" checked={visible} onChange={(event) => onChange(cards.map((card) => (card.id === id ? { ...card, visible: event.currentTarget.checked } : card)))} /> {cardLabels[id]}
            </label>
            <SortableControls controls={controls} label={cardLabels[id]} />
          </div>
        )}
      />
    </Dialog>
  );
}
