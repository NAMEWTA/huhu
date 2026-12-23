import { useWebSelection } from "@huhu/workbench/web-location";
import {
  DialogPresence,
  Banner,
  Card,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  Select,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import {
  requestOpenPath,
  takeAutomationSource,
  useCapability,
  useEngine,
  type ModuleContribution,
  type ModuleProps,
} from "@huhu/workbench";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Download,
  LayoutDashboard,
  List,
  Plus,
  Repeat2,
  Settings2,
  Target,
  Wallet,
} from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { Book, BookList, RemovalPreview } from "../shared/books.js";
import { AccountTypeField } from "./AccountEditor.js";
import { Overview } from "./Overview.js";
import { AccountsSection } from "./Accounts.js";
import { LedgerBudgets } from "./Budgets.js";
import { useRecordDeletion } from "./record-deletion.js";
import { RecordsSection, type RecordFilterDraft } from "./Records.js";
import { LedgerCalendar, LedgerReports } from "./Reports.js";
import { LedgerRecurringPage } from "./Recurring.js";
import { RecordEditor } from "./RecordEditor.js";
import type { AccountsView, RecordFilters } from "../shared/entries.js";
import { LedgerHeader, LedgerLayout, LedgerNavigationContext, type LedgerNavigation } from "./LedgerLayout.js";
import { LedgerLoans } from "./Loans.js";
import type { CycleTarget } from "./OverviewActivity.js";
import { LedgerBackupsSection } from "./Backups.js";
import { bookVersion as version, currencies, LedgerField, useLedgerAction } from "./primitives.js";
import "./ledger.css";

const ledgerSections = [
  { id: "overview", label: "总览", icon: <LayoutDashboard size={16} aria-hidden /> },
  { id: "records", label: "流水", icon: <List size={16} aria-hidden /> },
  { id: "accounts", label: "账户", icon: <Wallet size={16} aria-hidden /> },
  { id: "budgets", label: "预算", icon: <Target size={16} aria-hidden /> },
  { id: "recurring", label: "固定收支与贷款", icon: <Repeat2 size={16} aria-hidden /> },
  { id: "calendar", label: "日历", icon: <CalendarDays size={16} aria-hidden /> },
  { id: "reports", label: "报表", icon: <BarChart3 size={16} aria-hidden /> },
  { id: "books", label: "账本设置", icon: <Settings2 size={16} aria-hidden /> },
  { id: "backups", label: "导入与恢复", icon: <Download size={16} aria-hidden /> },
];
type Editor = { mode: "create" } | { mode: "rename"; book: Book } | { mode: "remove"; preview: RemovalPreview };

interface QuickEntry {
  subscribe(listener: () => void): () => void;
  get(): boolean;
  set(pending: boolean): void;
}
function LedgerModule(props: ModuleProps & { quick: QuickEntry }) {
  const engine = useEngine();
  return <LedgerPage key={engine.vaultId} {...props} />;
}

function LedgerPage({ section, onSection, onNavigate, quick }: ModuleProps & { quick: QuickEntry }) {
  const { vaultId } = useEngine();
  const quickEntry = useSyncExternalStore(quick.subscribe, quick.get);
  const list = useCapability<BookList>("ledger.books.list", {});
  const feedback = useWorkbenchFeedback("ledger");
  const { run, working, error, clearError } = useLedgerAction();
  const [ephemeralBook, setEphemeralBook] = useState("");
  const [source, setSource] = useState<{ bookId: string; planId: string }>();
  const [linkedRecord, setLinkedRecord] = useState<{ bookId: string; recordId: string }>();
  const [entryBook, setEntryBook] = useState<Book>();
  const [period, setPeriod] = useState<{ bookId: string; month: string }>();
  const [savedFilters, rememberFilters] = useState<RecordFilterDraft>();
  const [drill, setDrill] = useState<{ bookId: string; filters: RecordFilters }>();
  const moduleRoot = useRef<HTMLDivElement>(null);
  const focusPage = useRef(false);
  const [cycleJump, setCycleJump] = useState<{ bookId: string; target: CycleTarget }>();
  const cycleHeading = useRef<HTMLHeadingElement>(null);
  const [editor, setEditor] = useState<Editor>();
  const [confirmedName, setConfirmedName] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  const formId = useId();
  const selectedBookId =
    (section === "records" ? linkedRecord?.bookId : undefined) ??
    source?.bookId ??
    (list.data?.readOnly && ephemeralBook ? ephemeralBook : list.data?.activeBookId);
  useWebSelection(
    "ledger",
    section === "records" && linkedRecord
      ? ["records", linkedRecord.bookId, linkedRecord.recordId].join("/")
      : (section ?? null),
    (path) => {
      const [page, bookId, recordId] = (path ?? "").split("/");
      setLinkedRecord(
        page === "records" && bookId && recordId && list.data?.books.some((book) => book.id === bookId)
          ? { bookId, recordId }
          : undefined,
      );
    },
    list.isSuccess,
  );
  const recordFeedback = useWorkbenchFeedback(selectedBookId ?? undefined);
  const liveBook = useRef<string | null | undefined>(selectedBookId);
  useLayoutEffect(() => {
    liveBook.current = selectedBookId;
    return () => {
      liveBook.current = undefined;
    };
  }, [selectedBookId]);
  const extraEntry = !!section && section !== "overview" && section !== "records";
  const entryView = useCapability<AccountsView>(
    "ledger.accounts.list",
    { bookId: selectedBookId },
    { enabled: extraEntry && !!selectedBookId },
  );
  const target = cycleJump && cycleJump.bookId === selectedBookId ? cycleJump.target : undefined;
  useEffect(() => {
    if (section !== "recurring") return;
    const requested = takeAutomationSource(vaultId, "ledger");
    if (requested?.source.object.kind === "ledger-recurring") {
      try {
        const ids: unknown = JSON.parse(requested.source.object.id);
        if (Array.isArray(ids) && ids.length === 2 && typeof ids[0] === "string" && typeof ids[1] === "string")
          setSource({ bookId: ids[0], planId: requested.planId });
      } catch {
        /* The source object is no longer addressable. */
      }
    }
  }, [vaultId, section]);
  useEffect(() => {
    const header = cycleHeading.current;
    if (section !== "recurring" || !target || !header) return;
    header.focus({ preventScroll: true });
    header.scrollIntoView({ block: "start" });
    setCycleJump(undefined);
  }, [section, target]);
  useLayoutEffect(() => {
    if (!focusPage.current) return;
    const heading = moduleRoot.current?.querySelector<HTMLElement>('[data-layer="active"] h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      focusPage.current = false;
    }
  }, [section]);
  useEffect(() => {
    if (section !== "records") {
      setDrill(undefined);
      setLinkedRecord(undefined);
    }
  }, [section]);
  if (list.isPending) return <Banner tone="blue">正在读取账本…</Banner>;
  if (list.isError) return <Banner tone="danger">{list.error.message}</Banner>;
  const { books, readOnly } = list.data;
  const current = books.find(({ id }) => id === selectedBookId);
  const locked = readOnly || working;
  const openResource = (path: string) => {
    if (!onNavigate) return;
    requestOpenPath(path, true);
    onNavigate("notes");
  };

  const navigation: LedgerNavigation = {
    month: period?.bookId === current?.id ? period?.month : undefined,
    selectMonth(month) {
      setPeriod(current && month ? { bookId: current.id, month } : undefined);
    },
    filters: drill?.bookId === current?.id ? drill?.filters : undefined,
    showRecords(filters, recordId) {
      if (!current || liveBook.current !== current.id) return;
      setDrill({ bookId: current.id, filters });
      setLinkedRecord(recordId ? { bookId: current.id, recordId } : undefined);
      focusPage.current = !recordId;
      if (onNavigate) onNavigate("ledger", "records");
      else onSection("records");
    },
    saved(id, date, edited) {
      if (!current || liveBook.current !== current.id) return;
      navigation.selectMonth(date.slice(0, 7));
      recordFeedback(edited ? "流水已更新" : "已记入「" + current.name + "」", "success", {
        action: { label: "查看流水", onClick: () => navigation.showRecords({ from: date, to: date }, id) },
      });
    },
    entry: extraEntry && current && (
      <Button
        icon={Plus}
        variant="primary"
        disabled={
          locked || current.status !== "active" || !entryView.data?.accounts.some(({ status }) => status === "active")
        }
        onClick={() => setEntryBook(entryView.data?.book)}
      >
        记一笔
      </Button>
    ),
  };

  function resetBookView() {
    setEntryBook(undefined);
    setLinkedRecord(undefined);
    setSource(undefined);
    setPeriod(undefined);
    setDrill(undefined);
    setCycleJump(undefined);
  }

  function edit(next: Editor) {
    clearError();
    setConfirmedName("");
    setEditor(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!editor) return;
    if (editor.mode === "create") {
      const book = await run<Book>("ledger.books.create", {
        name: form.get("name"),
        defaultCurrency: form.get("currency"),
        firstAccount: { name: form.get("account"), type: form.get("type") },
      });
      if (!book) return;
      resetBookView();
      onSection(quickEntry ? "records" : "overview");
      feedback("账本已创建。");
    } else if (editor.mode === "rename") {
      if (!(await run("ledger.books.update", { ...version(editor.book), name: form.get("name") }))) return;
      feedback("账本已重命名。");
    } else {
      if (!(await run("ledger.books.remove", { ...version(editor.preview.book), confirmedName }))) return;
      feedback("账本已删除。");
    }
    setEditor(undefined);
  }

  const createBook = (
    <Button icon={Plus} disabled={locked} onClick={() => edit({ mode: "create" })}>
      新建账本
    </Button>
  );
  const controls = books.length ? (
    <div className="ledger-book-controls">
      <BookOpen size={16} aria-hidden />
      <Select
        title={current?.name}
        aria-label="当前账本"
        value={current?.id ?? ""}
        disabled={working}
        onChange={(event) => {
          const bookId = event.currentTarget.value;
          if (bookId === "new-book") {
            if (!locked) edit({ mode: "create" });
            return;
          }
          if (readOnly) {
            resetBookView();
            setEphemeralBook(bookId);
          } else if (bookId) {
            void run("ledger.books.open", { bookId }).then((result) => {
              if (result) resetBookView();
            });
          }
        }}
      >
        <option value="" disabled>
          选择账本
        </option>
        {books.map((book) => (
          <option key={book.id} value={book.id}>
            {book.name}
            {book.status === "archived" ? "（已归档）" : ""}
          </option>
        ))}
        {!readOnly && <option value="new-book">＋ 新建账本</option>}
      </Select>
    </div>
  ) : section === "backups" ? (
    createBook
  ) : null;
  const status = (
    <>
      {source && !current && <Banner>原计划的账本已不可用。</Banner>}
      {readOnly && <Banner>当前 Vault 为只读。</Banner>}
      {!editor && error && <Banner tone="danger">{error}</Banner>}
    </>
  );

  // 子页切换（总览/流水/账户/预算/固定收支/…）：同一页面里新旧子页同时交叉渐变 200ms，离场层不接收输入。
  const pageKey = section || "overview";
  const page = (
    <>
      {section === "backups" ? (
        <LedgerBackupsSection
          key={current?.id ?? "no-book"}
          book={current}
          readOnly={readOnly}
          restored={(book) => {
            resetBookView();
            feedback(`已恢复为新账本「${book.name}」。`);
            onSection("overview");
          }}
        />
      ) : books.length === 0 ? (
        <LedgerLayout
          title={ledgerSections.find(({ id }) => id === section)?.label ?? "总览"}
          empty={
            <EmptyState
              icon={BookOpen}
              title="还没有账本"
              hint="用一个账本管理日常收支。银行卡、现金、微信都可以作为这个账本里的账户。"
              action={
                <Button icon={Plus} variant="primary" disabled={locked} onClick={() => edit({ mode: "create" })}>
                  创建第一个账本
                </Button>
              }
            />
          }
        />
      ) : section === "books" ? (
        <LedgerLayout title="账本设置" actions={createBook}>
          <div className="ledger-chart-grid">
            {books.map((book) => (
              <Card
                key={book.id}
                title={book.name}
                actions={
                  <div className="hu-toolbar">
                    <Button disabled={locked} onClick={() => edit({ mode: "rename", book })}>
                      重命名
                    </Button>
                    <Button
                      disabled={locked}
                      onClick={() =>
                        void run(
                          book.status === "archived" ? "ledger.books.restore" : "ledger.books.archive",
                          version(book),
                        )
                      }
                    >
                      {book.status === "archived" ? "恢复账本" : "归档账本"}
                    </Button>
                    <Button
                      disabled={working}
                      onClick={async () => {
                        const preview = await run<RemovalPreview>(
                          "ledger.books.previewRemoval",
                          { bookId: book.id },
                          false,
                        );
                        if (preview) edit({ mode: "remove", preview });
                      }}
                    >
                      预览删除
                    </Button>
                  </div>
                }
              >
                <dl className="ledger-book-details">
                  <dt>默认币种</dt>
                  <dd>{book.defaultCurrency}</dd>
                  <dt>状态</dt>
                  <dd>{book.status === "archived" ? "已归档" : "使用中"}</dd>
                </dl>
              </Card>
            ))}
          </div>
        </LedgerLayout>
      ) : current ? (
        section === "accounts" ? (
          <AccountsSection key={current.id} book={current} readOnly={readOnly} />
        ) : section === "records" ? (
          <RecordsSection
            key={JSON.stringify([current.id, navigation.filters])}
            savedFilters={savedFilters}
            rememberFilters={rememberFilters}
            book={current}
            readOnly={readOnly}
            openResource={openResource}
            quickEntry={quickEntry}
            consumeQuickEntry={() => quick.set(false)}
            linkedRecordId={linkedRecord?.bookId === current.id ? linkedRecord.recordId : undefined}
            openLinkedRecord={(recordId) => setLinkedRecord({ bookId: current.id, recordId })}
            closeLinkedRecord={() => setLinkedRecord(undefined)}
          />
        ) : section === "budgets" ? (
          <LedgerBudgets key={current.id} book={current} readOnly={readOnly} openResource={openResource} />
        ) : section === "calendar" ? (
          <LedgerCalendar key={current.id} book={current} readOnly={readOnly} />
        ) : section === "reports" ? (
          <LedgerReports key={current.id} book={current} readOnly={readOnly} openResource={openResource} />
        ) : section === "recurring" ? (
          <LedgerRecurringPage
            key={current.id}
            book={current}
            readOnly={readOnly}
            onNavigate={onNavigate}
            linkedPlanId={source?.planId}
            target={target}
            headingRef={target === "fixed" ? cycleHeading : undefined}
            loans={
              <LedgerLoans
                book={current}
                readOnly={readOnly}
                headingRef={target === "loan" ? cycleHeading : undefined}
                onRecord={(recordId) => {
                  setLinkedRecord({ bookId: current.id, recordId });
                  onSection("records");
                }}
              />
            }
          />
        ) : (
          <Overview
            key={current.id}
            book={current}
            readOnly={readOnly}
            openResource={openResource}
            onSection={onSection}
            onCycle={(target) => {
              setCycleJump({ bookId: current.id, target });
              onSection("recurring");
            }}
          />
        )
      ) : (
        <LedgerLayout title={ledgerSections.find(({ id }) => id === section)?.label ?? "总览"} />
      )}
    </>
  );

  return (
    <div ref={moduleRoot} className="hu-module-layout" data-testid="ledger-module">
      <LedgerHeader.Provider value={{ controls, status }}>
        <LedgerNavigationContext.Provider value={navigation}>
          <CrossfadeSwitch
            mode="instant"
            className="ledger-sections"
            activeKey={pageKey}
            panes={[{ key: pageKey, node: page }]}
          />
        </LedgerNavigationContext.Provider>
      </LedgerHeader.Provider>
      {entryBook && entryBook.id === current?.id && entryView.data?.book.id === entryBook.id && (
        <RecordEditor
          book={entryBook}
          view={entryView.data}
          onClose={() => setEntryBook(undefined)}
          onSaved={(id, date) => navigation.saved(id, date, false)}
        />
      )}
      <DialogPresence>
        {(presentation) =>
          editor && (
            <Dialog
              {...presentation}
              title={editor.mode === "create" ? "新建账本" : editor.mode === "rename" ? "重命名账本" : "删除账本"}
              onClose={() => {
                if (!working) setEditor(undefined);
              }}
              error={error}
              {...(editor.mode === "remove" && { initialFocusRef: cancel })}
              actions={
                <>
                  <Button ref={cancel} disabled={working} onClick={() => setEditor(undefined)}>
                    取消
                  </Button>
                  <Button
                    type="submit"
                    form={formId}
                    variant={editor.mode === "remove" ? "danger" : "primary"}
                    disabled={locked || (editor.mode === "remove" && confirmedName !== editor.preview.book.name)}
                  >
                    {editor.mode === "create" ? "创建账本" : editor.mode === "rename" ? "保存名称" : "确认删除"}
                  </Button>
                </>
              }
            >
              <form key={editor.mode} id={formId} className="hu-stack" onSubmit={submit}>
                {editor.mode === "remove" ? (
                  <>
                    <p>
                      「{editor.preview.book.name}」有 {editor.preview.accounts} 个账户、{editor.preview.records}{" "}
                      笔流水和 {editor.preview.attachments} 份凭证。
                    </p>
                    <LedgerField label="输入完整账本名称">
                      <input
                        required
                        value={confirmedName}
                        onChange={(event) => setConfirmedName(event.currentTarget.value)}
                      />
                    </LedgerField>
                  </>
                ) : (
                  <>
                    <LedgerField label="账本名称">
                      <input
                        name="name"
                        maxLength={100}
                        required
                        defaultValue={editor.mode === "rename" ? editor.book.name : books.length ? "" : "个人账本"}
                      />
                    </LedgerField>
                    {editor.mode === "create" && (
                      <>
                        <LedgerField label="默认币种">
                          <Select name="currency" defaultValue="CNY">
                            {currencies.map((value) => (
                              <option key={value}>{value}</option>
                            ))}
                          </Select>
                        </LedgerField>
                        <LedgerField label="首个资金账户">
                          <input name="account" maxLength={100} required placeholder="例如工资卡、现金、微信" />
                        </LedgerField>
                        <AccountTypeField />
                        <p className="muted">创建后，可在总览里继续添加银行卡、现金或电子钱包。</p>
                      </>
                    )}
                  </>
                )}
              </form>
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}

export { LedgerDeletionConnection, notifyLedgerConnection } from "./record-deletion.js";

export function createLedgerContributions(openRecords: () => void) {
  let requested = false;
  const listeners = new Set<() => void>();
  const quick: QuickEntry = {
    get: () => requested,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (value) => {
      if (requested === value) return;
      requested = value;
      for (const listener of listeners) listener();
    },
  };
  const module: ModuleContribution = {
    id: "ledger",
    plugin: "ledger",
    title: "账本",
    group: "primary",
    order: 55,
    icon: <Wallet size={18} aria-hidden />,
    badge: function usePendingReceipt() {
      return useRecordDeletion().reviewPhase ? 1 : null;
    },
    component: (props) => <LedgerModule {...props} quick={quick} />,
    nav: "shell",
    sections: ledgerSections,
  };
  return {
    modules: [module],
    commands: [
      {
        id: "ledger.record",
        plugin: "ledger",
        title: "记一笔",
        run: () => {
          quick.set(true);
          openRecords();
        },
      },
    ],
  };
}
