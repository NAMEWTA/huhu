import { LedgerCurrency, ledgerDecimalToMinor, type LedgerRecord } from "@huhu/contracts";
import {
  DialogPresence,
  type DialogPresentation,
  ActionMenu,
  Banner,
  IconButton,
  useRetainedValue,
  useWorkbenchFeedback,
  type MenuAction,
  AnchoredPopover,
  ChoiceSwitch,
  Dialog,
  EmptyState,
  FormDialog,
  SearchBox,
  Select,
} from "@huhu/ui";
import { CalendarDateRangeField, type DateRange } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { Button } from "@huhu/ui/controls";
import { host, useCapability, useEngine } from "@huhu/workbench";
import { CircleAlert, ListFilter, MoreHorizontal, Plus, RotateCcw, X } from "lucide-react";
import { Fragment, memo, useContext, useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import {
  RecordKind,
  type AccountsView,
  type BatchPreview,
  type InputBatch,
  type RecordFilters,
  type RecordsPage,
  type RecordView,
} from "../shared/entries.js";
import type { CsvResult } from "../shared/imports.js";
import { useRecordDeletion } from "./record-deletion.js";
import { LedgerLayout, LedgerNavigationContext } from "./LedgerLayout.js";
import { LedgerMonth, RecordAmount, ledgerDatePresets, ledgerMonthRange } from "./presentation.js";
import { FinancialNotes } from "./FinancialNotes.js";
import { ImportWizard } from "./ImportWizard.js";
import { ReconciliationDialog, type ReconciliationTarget } from "./ReconciliationDialog.js";
import { RecordFilterPicker } from "./RecordFilterPicker.js";
import { AttachmentsDialog, RecordEditor, recordKinds } from "./RecordEditor.js";
import {
  bookVersion,
  currencies,
  displayMoney,
  downloadFile,
  fieldValue,
  LedgerField,
  useLedgerAction,
  useNarrowContainer,
} from "./primitives.js";

type Editor = { book: Book; row?: RecordView; accountId?: string };
type Batch = { input: z.infer<typeof InputBatch>; preview: BatchPreview };
const textFilterKeys = ["toAccountId", "categoryId", "tagId", "payee", "memo"] as const;

function resolveRecordAmounts(min: string, max: string, currency: RecordFilters["currency"]) {
  if (!min && !max) return {};
  if (!currency) return { error: "筛选金额时请选择对应币种" };
  try {
    const minMinor = min ? ledgerDecimalToMinor(min, currency) : undefined;
    const maxMinor = max ? ledgerDecimalToMinor(max, currency) : undefined;
    if (minMinor && maxMinor && BigInt(minMinor) > BigInt(maxMinor)) return { error: "最小金额须小于或等于最大金额" };
    return { currency, minMinor, maxMinor };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "请检查金额范围" };
  }
}

const pageSize = 25;
const typeOptions = RecordKind.options.map((id) => ({ id, label: recordKinds[id] }));

function RecordActions({
  row,
  locked,
  edit,
  items,
}: {
  row: RecordView;
  locked: boolean;
  edit(): void;
  items: MenuAction[];
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const label = `${row.title}的更多操作`;
  return (
    <div className="ledger-record-actions">
      <Button disabled={locked} variant="ghost" controlSize="compact" aria-label={`编辑 ${row.title}`} onClick={edit}>
        编辑
      </Button>
      <IconButton
        ref={setAnchor}
        icon={MoreHorizontal}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      <ActionMenu anchor={anchor} align="end" label={label} open={open} onOpenChange={setOpen} items={items} />
    </div>
  );
}

export type RecordFilterDraft = {
  bookId: string;
  picked: Pick<RecordFilters, "types" | "accountIds">;
  dates: DateRange | null;
  offset: boolean | undefined;
  search: string;
  formValues: Record<string, string>;
};

type RecordsSectionProps = {
  savedFilters?: RecordFilterDraft | undefined;
  rememberFilters?(draft: RecordFilterDraft): void;
  book: Book;
  readOnly: boolean;
  quickEntry: boolean;
  consumeQuickEntry(): void;
  linkedRecordId: string | undefined;
  openLinkedRecord(id: string): void;
  closeLinkedRecord(): void;
  openResource(path: string): void;
};

export function RecordsSection(props: RecordsSectionProps) {
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: props.book.id });
  const [editor, setEditor] = useState<Editor>();
  const navigation = useContext(LedgerNavigationContext);
  return (
    <>
      <RecordsList {...props} view={accounts.data} accountError={accounts.error?.message} openEditor={setEditor} />
      {editor && accounts.data && (
        <RecordEditor
          book={editor.book}
          view={accounts.data}
          {...(editor.accountId && { initialAccountId: editor.accountId })}
          {...(editor.row && { row: editor.row })}
          onSaved={(id, date) => navigation?.saved(id, date, !!editor.row)}
          onClose={() => setEditor(undefined)}
        />
      )}
    </>
  );
}

const RecordsList = memo(function RecordsList({
  book,
  readOnly,
  openResource,
  quickEntry,
  consumeQuickEntry,
  linkedRecordId,
  openLinkedRecord,
  closeLinkedRecord,
  view,
  accountError,
  openEditor,
  savedFilters,
  rememberFilters,
}: RecordsSectionProps & {
  view: AccountsView | undefined;
  accountError: string | undefined;
  openEditor(target: Editor): void;
}) {
  const dialogForm = useId();
  const navigation = useContext(LedgerNavigationContext);
  const initial = navigation?.filters;
  const saved = !initial && savedFilters?.bookId === book.id ? savedFilters : undefined;
  const [picked, setPicked] = useState<RecordFilterDraft["picked"]>(
    () =>
      saved?.picked ?? {
        ...(initial?.types && { types: initial.types }),
        ...(initial?.accountIds && { accountIds: initial.accountIds }),
      },
  );
  const { vaultId } = useEngine();
  const [dates, setDates] = useState<DateRange | null>(() =>
    initial?.from && initial.to ? { from: initial.from, to: initial.to } : (saved?.dates ?? null),
  );
  const [offset, setOffset] = useState<boolean | undefined>(saved?.offset ?? initial?.offset);
  const includeOffset = offset !== false;
  const [search, setSearch] = useState(saved?.search ?? "");
  const [query, setQuery] = useState(saved?.search.trim() ?? "");
  const [formValues, setFormValues] = useState<Record<string, string>>(
    () => saved?.formValues ?? (initial?.currency ? { currency: initial.currency } : {}),
  );
  // Overview and account drill-downs are temporary and must not replace the regular list filters.
  useEffect(() => {
    if (!initial) rememberFilters?.({ bookId: book.id, picked, dates, offset, search, formValues });
  }, [initial, rememberFilters, book.id, picked, dates, offset, search, formValues]);
  const bookCurrencies = new Set(view?.accounts.map(({ currency }) => currency) ?? [book.defaultCurrency]);
  const inferredCurrency = bookCurrencies.size === 1 ? bookCurrencies.values().next().value : undefined;
  const chosenCurrency = LedgerCurrency.safeParse(formValues["currency"]).data;
  const range = resolveRecordAmounts(
    formValues["min"]?.trim() ?? "",
    formValues["max"]?.trim() ?? "",
    chosenCurrency ?? inferredCurrency,
  );
  const currency = chosenCurrency ?? range.currency;
  const filters: RecordFilters = {
    ...picked,
    ...dates,
    ...(query && { query }),
    ...(offset !== undefined && { offset }),
    ...(currency && { currency }),
    ...(range.minMinor && { minMinor: range.minMinor }),
    ...(range.maxMinor && { maxMinor: range.maxMinor }),
    ...Object.fromEntries(
      textFilterKeys.flatMap((key) => (formValues[key]?.trim() ? [[key, formValues[key].trim()]] : [])),
    ),
  };
  const filterKey = JSON.stringify(filters);
  const [paging, setPaging] = useState({ key: filterKey, page: 1 });
  const page = paging.key === filterKey ? paging.page : 1;
  const setPage = (next: number) => setPaging({ key: filterKey, page: next });
  const records = useCapability<RecordsPage>("ledger.records.list", { bookId: book.id, filters, page, pageSize });
  const { query: _query, ...scopeFilters } = filters;
  const rowScope = JSON.stringify([vaultId, book.id, page, scopeFilters]);
  // A text query can begin while an existing row owns an open menu. Keep its
  // anchor until the same page supplies the replacement rows, keyed by record ID.
  const lastRows = useRetainedValue(
    records.data && !records.isError ? { scope: rowScope, data: records.data } : undefined,
  );
  const updating = records.isPending && lastRows?.scope === rowScope;
  const data = records.data ?? (updating ? lastRows?.data : undefined);
  const [attachment, setAttachment] = useState<string>();
  const [financialRecord, setFinancialRecord] = useState<RecordView>();
  const { owner: deletion, pending, reviewPhase, review } = useRecordDeletion();
  const pendingDelete = pending?.vaultId === vaultId && pending.bookId === book.id ? pending : undefined;
  const [importOpen, setImportOpen] = useState(false);
  const [reconciliation, setReconciliation] = useState<ReconciliationTarget>();
  const [selection, setSelection] = useState<RecordView[]>([]);
  const [batchAction, setBatchAction] = useState<"update" | "delete">();
  const [batch, setBatch] = useState<Batch>();
  const [batchField, setBatchField] = useState("memo");
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null);
  const moreId = useId();
  const { narrow, attach } = useNarrowContainer(760);
  useEffect(() => {
    if (narrow) setMoreOpen(false);
    else setFilterOpen(false);
  }, [narrow]);
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useLedgerAction();
  const feedback = useWorkbenchFeedback("reminders");
  const locked = readOnly || book.status === "archived";
  if (paging.key !== filterKey) {
    setPage(1);
    setSelection([]);
  }

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!quickEntry || (!view && !accountError)) return;
    consumeQuickEntry();
    if (locked) action.setError("当前账本不可写，请切换到使用中的可写账本。");
    else if (view?.accounts.some(({ status }) => status === "active")) openEditor({ book: view.book });
    else if (view) action.setError("请先在账户页添加可用的资金账户。");
  }, [consumeQuickEntry, locked, openEditor, quickEntry, view, accountError, action.setError]);

  function changePicked<K extends "types" | "accountIds">(key: K, value: NonNullable<RecordFilters[K]>) {
    setPicked((current) => {
      const next = { ...current };
      if (value.length) next[key] = value;
      else delete next[key];
      return next;
    });
  }

  function changeField(name: string, value: string) {
    setFormValues((current) => ({ ...current, [name]: value }));
  }

  function changeSelection(keys: ReadonlySet<string>) {
    const confirmed = records.data;
    if (!confirmed) return;
    setSelection((previous) => {
      const kept = previous.filter(({ record }) => keys.has(record.id));
      const keptIds = new Set(kept.map(({ record }) => record.id));
      return [...kept, ...confirmed.rows.filter(({ record }) => keys.has(record.id) && !keptIds.has(record.id))];
    });
  }

  function openBatch(kind: "update" | "delete") {
    action.clearError();
    setBatch(undefined);
    setBatchField("memo");
    setBatchAction(kind);
  }

  async function exportSelection() {
    const term = search.trim();
    const exportFilters = { ...scopeFilters, ...(term && { query: term }) };
    const result = await action.run<import("zod").infer<typeof CsvResult>>(
      "ledger.exports.csv",
      { bookId: book.id, filters: exportFilters },
      false,
    );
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
    // Confirm the frozen preview selection, even if the table has changed.
    const blocked = batch
      ? batch.input.action.kind === "delete" &&
        batch.input.selection.some(({ recordId }) => deletion.blocksDelete(batch.input.bookId, recordId))
      : batchAction === "delete" && selection.some(({ record }) => deletion.blocksDelete(book.id, record.id));
    if (blocked) {
      action.setError("请先核对待删流水的删除结果。");
      return;
    }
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
    const patch =
      batchField === "tagIds"
        ? { tagIds: next ? [next] : [] }
        : batchField === "categoryId"
          ? { categoryId: next || null }
          : batchField === "payee"
            ? { payee: next || null }
            : { memo: next || null };
    const input: z.infer<typeof InputBatch> = {
      ...bookVersion(data.book),
      selection: selection.map(({ record }) => ({ recordId: record.id, recordRevision: record.revision })),
      action: batchAction === "delete" ? { kind: "delete" } : { kind: "update", patch },
    };
    const preview = await action.run<BatchPreview>("ledger.records.previewBatch", input, false);
    if (preview) setBatch({ input, preview });
  }

  const reviewBanner = review && (
    <Banner
      tone="blue"
      action={
        <Button onClick={() => deletion.recheck(review)} disabled={review.phase === "checking"}>
          {review.phase === "checking" ? "正在核对…" : "重新核对删除结果"}
        </Button>
      }
    >
      有一笔流水的删除结果尚未确认。{review.reason}
    </Banner>
  );
  if (!view)
    return (
      <LedgerLayout title="流水">
        {reviewBanner}
        {accountError ? <Banner tone="danger">{accountError}</Banner> : <Banner tone="blue">正在读取资金账户…</Banner>}
      </LedgerLayout>
    );
  const currencyOptions = [
    ...new Set([...currencies, book.defaultCurrency, ...view.accounts.map(({ currency }) => currency)]),
  ];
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

  const searchField = (
    <SearchBox label="搜索流水" placeholder="搜索备注、交易方…" maxLength={500} value={search} onChange={setSearch} />
  );
  const rangeField = (
    <CalendarDateRangeField
      label="流水期间"
      timeZone={view.zone}
      value={dates}
      onChange={(range) => {
        setDates(range);
        navigation?.selectMonth(
          range && range.from.slice(0, 7) === range.to.slice(0, 7) ? range.from.slice(0, 7) : undefined,
        );
      }}
      presets={ledgerDatePresets(view.businessDate)}
    />
  );
  const pickers = (
    <>
      <RecordFilterPicker
        label="类型"
        options={typeOptions}
        value={picked.types ?? []}
        onChange={(types) => changePicked("types", types)}
      />
      <RecordFilterPicker
        label="账户"
        options={view.accounts.map(({ id, name }) => ({ id, label: name }))}
        value={picked.accountIds ?? []}
        onChange={(accountIds) => changePicked("accountIds", accountIds)}
      />
    </>
  );
  const advancedCount = Object.values(formValues).filter((value) => value.trim()).length + Number(offset === true);
  const filterCount =
    advancedCount +
    Number(!!dates) +
    Number(!!search.trim()) +
    (picked.accountIds?.length ?? 0) +
    (picked.types?.length ?? 0);
  const advancedFields = (
    <div className="ledger-advanced-fields">
      <LedgerField label="转入账户">
        <Select
          name="toAccountId"
          value={formValues["toAccountId"] ?? ""}
          onChange={(event) => changeField("toAccountId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {optionAccounts}
        </Select>
      </LedgerField>
      <LedgerField label="币种">
        <Select
          name="currency"
          value={formValues["currency"] ?? ""}
          onChange={(event) => changeField("currency", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {currencyOptions.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
      </LedgerField>
      <LedgerField label="分类">
        <Select
          name="categoryId"
          value={formValues["categoryId"] ?? ""}
          onChange={(event) => changeField("categoryId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {dictionaryOptions("category")}
        </Select>
      </LedgerField>
      <LedgerField label="标签">
        <Select
          name="tagId"
          value={formValues["tagId"] ?? ""}
          onChange={(event) => changeField("tagId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {dictionaryOptions("tag")}
        </Select>
      </LedgerField>
      <label className="ledger-option">
        <input
          type="checkbox"
          checked={offset === true}
          disabled={!includeOffset}
          onChange={(event) => setOffset(event.currentTarget.checked ? true : undefined)}
        />
        只看已平账流水
      </label>
      <LedgerField label="最小金额">
        <input
          name="min"
          inputMode="decimal"
          value={formValues["min"] ?? ""}
          onChange={(event) => changeField("min", event.currentTarget.value)}
        />
      </LedgerField>
      <LedgerField label="最大金额">
        <input
          name="max"
          inputMode="decimal"
          value={formValues["max"] ?? ""}
          onChange={(event) => changeField("max", event.currentTarget.value)}
        />
      </LedgerField>
      <LedgerField label="交易对方">
        <input
          name="payee"
          maxLength={500}
          value={formValues["payee"] ?? ""}
          onChange={(event) => changeField("payee", event.currentTarget.value)}
        />
      </LedgerField>
      <LedgerField label="备注包含">
        <input
          name="memo"
          maxLength={500}
          value={formValues["memo"] ?? ""}
          onChange={(event) => changeField("memo", event.currentTarget.value)}
        />
      </LedgerField>
    </div>
  );
  function clearFilters() {
    setPicked({});
    setDates(null);
    navigation?.selectMonth(undefined);
    setOffset(undefined);
    setFormValues({});
    setSearch("");
    setQuery("");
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

  function scheduleDelete({ record }: RecordView) {
    if (!locked && !deletion.blocksDelete(book.id, record.id) && deletion.start(book.id, record.id, record.revision)) {
      setSelection((previous) => previous.filter(({ record: selected }) => selected.id !== record.id));
    }
  }

  async function clone(row: RecordView) {
    const copy = await action.run<LedgerRecord>("ledger.records.clone", {
      ...bookVersion(displayBook),
      recordId: row.record.id,
      recordRevision: row.record.revision,
    });
    if (copy)
      feedback("已复制流水。", "success", {
        action: {
          label: "撤销",
          onClick: () => void deletion.undoClone(copy),
        },
      });
  }

  const canAdd = !locked && view.accounts.some(({ status }) => status === "active");
  // 在单个账户的流水里继续记账时，沿用正在查看的账户。全局快捷记账仍按账本选取。
  const createRecord = () => {
    const selected = picked.accountIds?.length === 1 ? picked.accountIds[0] : undefined;
    const active = selected && view.accounts.some(({ id, status }) => id === selected && status === "active");
    openEditor({ book: view.book, ...(active && { accountId: selected }) });
  };
  const editRecord = (row: RecordView) => openEditor({ book: displayBook, row });
  const filtered = Object.keys(filters).length > 0 || Boolean(search || formValues["min"] || formValues["max"]);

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
            onChange={(checked) => setOffset(checked ? undefined : false)}
          />
          <span aria-hidden>包含已平账流水</span>
        </div>
      }
    >
      <span ref={attach} hidden data-ledger-measure="" />
      <div className="ledger-period-bar">
        <LedgerMonth
          today={view.businessDate}
          month={dates?.from.slice(0, 7)}
          onChange={(month) => {
            setDates(ledgerMonthRange(view.businessDate, month));
            navigation?.selectMonth(month);
          }}
        />
        <span className="muted">{dates ? dates.from + " 至 " + dates.to + " · " : ""}业务时间从新到旧</span>
      </div>
      {narrow ? (
        <div className="hu-toolbar">
          <Button
            icon={ListFilter}
            aria-haspopup="dialog"
            data-active={filtered ? "" : undefined}
            onClick={() => setFilterOpen(true)}
          >
            筛选
            {filterCount > 0 && <span className="ledger-filter-count">{filterCount}</span>}
          </Button>
          {filtered && <Button onClick={clearFilters}>清除筛选</Button>}
        </div>
      ) : (
        <form
          className="ledger-record-filters"
          role="search"
          aria-label="筛选流水"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="hu-toolbar" data-control-toolbar="">
            {searchField}
            {rangeField}
            {pickers}
            <Button
              ref={setMoreAnchor}
              icon={ListFilter}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? moreId : undefined}
              onClick={() => setMoreOpen(!moreOpen)}
            >
              更多筛选
              {advancedCount > 0 && <span className="ledger-filter-count">{advancedCount}</span>}
            </Button>
            {filtered && <Button onClick={clearFilters}>清除筛选</Button>}
          </div>
          <AnchoredPopover
            id={moreId}
            anchor={moreAnchor}
            open={moreOpen}
            onOpenChange={setMoreOpen}
            returnFocus={moreAnchor}
            variant="list"
            role="dialog"
            aria-label="更多筛选"
            align="end"
          >
            {advancedFields}
            {range.error && <Banner tone="danger">{range.error}</Banner>}
            <div className="ledger-filter-actions">
              <Button
                disabled={!advancedCount}
                onClick={() => {
                  setFormValues({});
                  if (offset) setOffset(undefined);
                }}
              >
                清除更多筛选
              </Button>
              <Button onClick={() => setMoreOpen(false)}>完成</Button>
            </div>
          </AnchoredPopover>
        </form>
      )}
      {!narrow && !moreOpen && range.error && <Banner tone="danger">{range.error}</Banner>}
      {!batchAction && action.error && <Banner tone="danger">{action.error}</Banner>}
      {reviewBanner}
      <section className="ledger-record-table">
        <div className="hu-toolbar">
          <h3>流水明细</h3>
          {data && !records.isError ? <p role="status">{updating ? "正在更新流水…" : `${data.total} 笔`}</p> : null}
        </div>
        {data?.totals.length && !records.isError ? (
          <ul className="ledger-record-totals" aria-label="筛选汇总">
            {data.totals.map((total) => (
              <li key={total.currency}>
                {total.currency} · 收入 {displayMoney(total.incomeMinor, total.currency)} · 支出{" "}
                {displayMoney(total.expenseMinor, total.currency)}
                {" · 净收入 "}
                {displayMoney(total.netMinor, total.currency)} · 转入{" "}
                {displayMoney(total.transferInMinor, total.currency)} · 转出{" "}
                {displayMoney(total.transferOutMinor, total.currency)}
              </li>
            ))}
          </ul>
        ) : null}
        <DataTable
          label="流水明细"
          rows={
            records.isError
              ? []
              : (data?.rows.filter(
                  ({ record }) =>
                    Boolean(reviewPhase) ||
                    !pendingDelete ||
                    record.id !== pendingDelete.recordId ||
                    record.revision !== pendingDelete.version,
                ) ?? [])
          }
          rowKey={(row) => row.record.id}
          loading={records.isPending && !data}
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
                  <Button
                    variant="ghost"
                    onDoubleClick={(event) => event.stopPropagation()}
                    onClick={() => openLinkedRecord(row.record.id)}
                  >
                    {row.title}
                  </Button>
                  {row.offset ? " · 已平账" : ""}
                  {row.legacyOffset ? " · 历史平账标记" : ""}
                </span>
              ),
            },
            { id: "date", header: "业务日", width: 112, format: "nowrap", cell: (row) => row.businessDate },
            { id: "type", header: "类型", width: 80, format: "nowrap", cell: ({ record }) => recordKinds[record.type] },
            {
              id: "account",
              header: "资金账户",
              width: 124,
              cell: ({ record }) => {
                const name = (id: string) => view.accounts.find((row) => row.id === id)?.name ?? "原账户已缺失";
                return record.type === "transfer"
                  ? name(record.fromAccountId) + " → " + name(record.toAccountId)
                  : name(record.accountId);
              },
            },
            {
              id: "amount",
              header: "金额",
              width: 160,
              compact: true,
              format: "amount",
              cell: ({ record }) => <RecordAmount record={record} />,
            },
          ]}
          rowActionsWidth={114}
          rowActions={(row) => (
            <RecordActions
              row={row}
              locked={locked}
              edit={() => editRecord(row)}
              items={[
                { id: "clone", label: "复制", disabled: locked || action.working, run: () => void clone(row) },
                { id: "attachments", label: "票据附件", run: () => setAttachment(row.record.id) },
                { id: "notes", label: "财务笔记", run: () => setFinancialRecord(row) },
                ...(row.record.type === "transfer"
                  ? []
                  : [
                      {
                        id: "reconcile",
                        label: row.offset ? "撤销平账" : "平账",
                        disabled: locked,
                        run: () => setReconciliation({ mode: row.offset ? "undo" : "offset", recordId: row.record.id }),
                      },
                    ]),
                ...(row.legacyOffset
                  ? [
                      {
                        id: "clear-offset",
                        label: "清除历史平账标记",
                        disabled: locked || action.working,
                        run: () => {
                          void action.run("ledger.reconciliation.clearLegacyOffset", {
                            ...bookVersion(displayBook),
                            recordId: row.record.id,
                          });
                        },
                      },
                    ]
                  : []),
                {
                  id: "delete",
                  label: "删除流水",
                  tone: "danger",
                  disabled: locked || action.working || Boolean(pending),
                  run: () => scheduleDelete(row),
                },
              ]}
            />
          )}
        />
        {data && !records.isError ? (
          <div className="hu-toolbar" aria-label="分页">
            <Button disabled={updating || page <= 1} onClick={() => setPage(page - 1)}>
              上一页
            </Button>
            <span>第 {page} 页</span>
            <Button disabled={updating || page * pageSize >= data.total} onClick={() => setPage(page + 1)}>
              下一页
            </Button>
          </div>
        ) : null}
      </section>
      <FormDialog
        open={narrow && filterOpen}
        title="筛选流水"
        error={range.error}
        onClose={() => setFilterOpen(false)}
        dismissOnBackdrop
        main={
          <div className="hu-stack" data-control-toolbar="">
            {searchField}
            {rangeField}
            {pickers}
            {advancedFields}
          </div>
        }
        onSubmit={(event) => event.preventDefault()}
        actions={() => (
          <>
            {filtered && <Button onClick={clearFilters}>清除筛选</Button>}
            <Button variant="primary" onClick={() => setFilterOpen(false)}>
              完成
            </Button>
          </>
        )}
      />
      <DialogPresence>
        {(presentation) =>
          linkedRecordId && (
            <LinkedRecord
              key={linkedRecordId}
              presentation={presentation}
              book={book}
              view={view}
              recordId={linkedRecordId}
              close={closeLinkedRecord}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          importOpen && <ImportWizard presentation={presentation} view={view} onClose={() => setImportOpen(false)} />
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          reconciliation && (
            <ReconciliationDialog
              key={JSON.stringify(reconciliation)}
              presentation={presentation}
              view={view}
              target={reconciliation}
              filters={filters}
              onClose={() => setReconciliation(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          attachment && (
            <AttachmentsDialog
              key={attachment}
              presentation={presentation}
              book={data?.book ?? view.book}
              recordId={attachment}
              readOnly={locked}
              onClose={() => setAttachment(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          financialRecord && (
            <FinancialNotes
              key={financialRecord.record.id}
              presentation={presentation}
              book={book}
              owner={{ kind: "record", id: financialRecord.record.id }}
              title={financialRecord.title}
              readOnly={readOnly}
              close={() => setFinancialRecord(undefined)}
              openResource={openResource}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          batchAction && (
            <Dialog
              {...presentation}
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
                  <Button
                    type="submit"
                    form={dialogForm}
                    variant={batchAction === "delete" && batch ? "danger" : "primary"}
                    disabled={action.working}
                  >
                    {batch ? (batchAction === "delete" ? "确认删除" : "确认修改") : "预览变更"}
                  </Button>
                </>
              }
            >
              <form id={dialogForm} className="hu-stack" onSubmit={submitBatch}>
                <p>已选 {selection.length} 笔流水。</p>
                {batch ? (
                  <p>
                    此次变更涉及 {batch.preview.count} 笔和 {batch.preview.attachmentCount} 份票据附件。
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
          )
        }
      </DialogPresence>
    </LedgerLayout>
  );
});

function LinkedRecord({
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
