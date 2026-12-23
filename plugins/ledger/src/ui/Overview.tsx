import {
  Banner,
  Card,
  Dialog,
  DialogPresence,
  SortableControls,
  SortableList,
  useRetainedValue,
  type DialogPresentation,
} from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useCapability } from "@huhu/workbench";
import { Banknote, CircleDollarSign, CreditCard, Landmark, Plus, TrendingUp, Wallet, WalletCards } from "lucide-react";
import { memo, useContext, useMemo, useState } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView, RecordsPage } from "../shared/entries.js";
import { displayGroupedMoney } from "../shared/money.js";
import { defaultCards, type ReportCards } from "../shared/reports.js";
import { accountTypes, useAccountEditor } from "./AccountEditor.js";
import { FinancialNotesButton } from "./FinancialNotes.js";
import { LedgerLayout, LedgerNavigationContext } from "./LedgerLayout.js";
import { OverviewActivityCards, OverviewReportCharts, type CycleTarget } from "./OverviewActivity.js";
import { LedgerMoneySummary, LedgerMonth, RecordAmount, ledgerMonthRange } from "./presentation.js";
import { useLedgerAction } from "./primitives.js";
import { RecordEditor } from "./RecordEditor.js";
import "./overview.css";

const accountIcons = {
  bank: Landmark,
  cash: Banknote,
  wallet: Wallet,
  credit: CreditCard,
  investment: TrendingUp,
  other: CircleDollarSign,
};
type Period = ReturnType<typeof ledgerMonthRange>;

// 当前余额与所选期间独立。按币种累加最小单位，归档账户仍计入余额。
export function overviewBalances(
  defaultCurrency: Book["defaultCurrency"],
  accounts: readonly Pick<AccountsView["accounts"][number], "currency" | "balanceMinor">[],
) {
  const balances = new Map<Book["defaultCurrency"], bigint>([[defaultCurrency, 0n]]);
  for (const { currency, balanceMinor } of accounts)
    balances.set(currency, (balances.get(currency) ?? 0n) + BigInt(balanceMinor));
  return balances;
}

function Summary({
  view,
  rows,
  dates,
  label,
  hidden,
  onAccounts,
}: {
  view: AccountsView;
  rows: RecordsPage;
  dates: Period;
  label: string;
  hidden: boolean;
  onAccounts(): void;
}) {
  const navigation = useContext(LedgerNavigationContext);
  const balances = useMemo(() => overviewBalances(view.book.defaultCurrency, view.accounts), [view]);
  const totals = new Map(rows.totals.map((total) => [total.currency, total]));
  return (
    <div className="ledger-summaries" hidden={hidden}>
      {[...new Set([...balances.keys(), ...totals.keys()])].map((currency) => {
        const total = totals.get(currency);
        return (
          <LedgerMoneySummary
            key={currency}
            label={label}
            currency={currency}
            onOpen={(key) => {
              if (key === "balance") onAccounts();
              else
                navigation?.showRecords({
                  ...dates,
                  currency,
                  offset: false,
                  types: key === "net" ? ["income", "expense"] : [key],
                });
            }}
            balanceMinor={String(balances.get(currency) ?? 0n)}
            incomeMinor={total?.incomeMinor ?? "0"}
            expenseMinor={total?.expenseMinor ?? "0"}
            netMinor={total?.netMinor ?? "0"}
          />
        );
      })}
    </div>
  );
}

const AccountRows = memo(function AccountRows({ view }: { view: AccountsView }) {
  const navigation = useContext(LedgerNavigationContext);
  const labels = useMemo(() => new Map(view.dictionary.map(({ id, name }) => [id, name])), [view.dictionary]);
  if (!view.accounts.length) return <p className="muted">还没有资金账户。</p>;
  return (
    <ul className="ledger-overview-rows">
      {view.accounts.map((account) => {
        const Icon = accountIcons[account.type];
        const type = labels.get(account.labels.accountTypeId ?? "") ?? accountTypes[account.type];
        const bank = labels.get(account.labels.bankId ?? "");
        const details = [type, bank].filter(
          (label, index, all) => label && label !== account.name && all.indexOf(label) === index,
        );
        if (account.status === "archived") details.unshift("已归档");
        const detail = details.join(" · ");
        return (
          <li key={account.id}>
            <Button
              layout="item"
              variant="ghost"
              title={account.name}
              onClick={() => navigation?.showRecords({ accountIds: [account.id] })}
            >
              <span className="ledger-account-icon">
                <Icon size={16} aria-hidden />
              </span>
              <span className="ledger-overview-label">
                <span>{account.name}</span>
                {detail && <small title={detail}>{detail}</small>}
              </span>
              <span className="ledger-amount">{displayGroupedMoney(account.balanceMinor, account.currency)}</span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
});

function RecentRows({ view, rows, dates }: { view: AccountsView; rows: RecordsPage; dates: Period }) {
  const navigation = useContext(LedgerNavigationContext);
  const names = useMemo(() => new Map(view.accounts.map(({ id, name }) => [id, name])), [view.accounts]);
  const name = (id: string) => names.get(id) ?? "原账户已缺失";
  if (!rows.rows.length) return <p className="muted">此期间没有流水。</p>;
  return (
    <ul className="ledger-overview-rows">
      {rows.rows.map(({ record, title, businessDate }) => {
        const source =
          record.type === "transfer"
            ? name(record.fromAccountId) + " → " + name(record.toAccountId)
            : name(record.accountId);
        return (
          <li key={record.id}>
            <Button
              layout="item"
              variant="ghost"
              title={title + " · " + source}
              onClick={() => navigation?.showRecords({ ...dates, offset: false }, record.id)}
            >
              <time dateTime={businessDate}>{businessDate.slice(5).replace("-", "/")}</time>
              <span className="ledger-overview-label">
                <span>{title}</span>
                <small>{source}</small>
              </span>
              <span className="ledger-amount">
                <RecordAmount record={record} />
              </span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

const cardLabels = { summary: "本月汇总", recent: "最近流水", balances: "账户余额" };

export function Overview({
  book,
  readOnly,
  openResource,
  onSection,
  onCycle,
}: {
  book: Book;
  readOnly: boolean;
  openResource(path: string): void;
  onSection(section: string): void;
  onCycle(target: CycleTarget): void;
}) {
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  const prefs = useCapability<{ revision: string; cards: ReportCards }>("ledger.reports.preferences", {
    bookId: book.id,
  });
  const action = useLedgerAction();
  const [recordBook, setRecordBook] = useState<Book>();
  const [draft, setDraft] = useState<{ revision: string; cards: ReportCards } | null>(null);
  const preferences = prefs.data;
  const cards = preferences?.cards ?? (prefs.isError ? defaultCards : []);
  const open = book.status === "active" && !readOnly;
  const navigation = useContext(LedgerNavigationContext);
  const day = accounts.data?.businessDate;
  const month = navigation?.month ?? day?.slice(0, 7);
  const dates = day && month ? ledgerMonthRange(day, month) : undefined;
  const label = month && month !== day?.slice(0, 7) ? month + " " : "本月";
  const showSummary = cards.some(({ id, visible }) => id === "summary" && visible);
  const showRecent = cards.some(({ id, visible }) => id === "recent" && visible);
  const monthly = useCapability<RecordsPage>(
    "ledger.records.list",
    { bookId: book.id, pageSize: 5, filters: { ...dates, offset: false } },
    { enabled: !!dates && (showSummary || showRecent) },
  );
  // 换月期间保留数字节点供动效复用，旧金额不可见。
  const retained = useRetainedValue(monthly.data);

  const view = accounts.data;
  const accountEditor = useAccountEditor(view, !open || accounts.isError);
  const manage = () => onSection("accounts");
  const currentRecords = !monthly.isError ? monthly.data : undefined;
  const error = accounts.error ?? prefs.error ?? monthly.error;
  async function save() {
    if (!draft) return;
    const updated = await action.run("ledger.reports.savePreferences", {
      bookId: book.id,
      expectedRevision: draft.revision,
      cards: draft.cards,
    });
    if (updated) setDraft(null);
  }
  return (
    <LedgerLayout
      title="总览"
      label="账本总览"
      actions={
        <>
          <Button icon={WalletCards} disabled={!open || !view || accounts.isError} onClick={() => accountEditor.open()}>
            新增账户
          </Button>
          <Button
            icon={Plus}
            variant="primary"
            disabled={!open || accounts.isError || !view?.accounts.some(({ status }) => status === "active")}
            onClick={() => setRecordBook(view?.book)}
          >
            记一笔
          </Button>
        </>
      }
      toolbarStart={
        day &&
        dates && (
          <div className="ledger-period-bar">
            <LedgerMonth
              today={day}
              month={month}
              onChange={(value) => navigation?.selectMonth(value === day.slice(0, 7) ? undefined : value)}
            />
            <span className="muted" role="status" title={dates.from + " 至 " + dates.to}>
              <time dateTime={dates.from}>{dates.from.slice(5).replace("-", "/")}</time> 至{" "}
              <time dateTime={dates.to}>{dates.to.slice(5).replace("-", "/")}</time>
              {(showSummary || showRecent) &&
                (monthly.isPending ? " · 正在读取…" : currentRecords ? " · " + currentRecords.total + " 笔流水" : "")}
            </span>
          </div>
        )
      }
      toolbarEnd={
        <>
          <FinancialNotesButton
            book={book}
            owner={{ kind: "book" }}
            title={book.name}
            readOnly={readOnly}
            openResource={openResource}
          />
          {open && preferences && (
            <Button
              onClick={() => {
                action.clearError();
                setDraft(preferences);
              }}
            >
              调整总览卡片
            </Button>
          )}
        </>
      }
    >
      {error && <Banner tone="danger">{error.message}</Banner>}
      {(accounts.isPending || prefs.isPending) && <p role="status">正在读取账本总览…</p>}
      {view && dates && (
        <div className="ledger-overview-grid">
          {cards
            .filter((card) => card.visible)
            .map(({ id }) => {
              if (id === "summary")
                return (
                  retained && (
                    <Summary
                      key={id}
                      view={view}
                      rows={retained}
                      hidden={!currentRecords}
                      dates={dates}
                      label={label}
                      onAccounts={manage}
                    />
                  )
                );
              if (id === "balances")
                return (
                  <Card
                    key={id}
                    title={cardLabels[id]}
                    metadata={
                      <Button variant="ghost" controlSize="compact" onClick={manage}>
                        管理账户
                      </Button>
                    }
                  >
                    <AccountRows view={view} />
                  </Card>
                );
              return (
                <Card
                  key={id}
                  title={cardLabels[id]}
                  metadata={
                    <Button
                      variant="ghost"
                      controlSize="compact"
                      onClick={() => navigation?.showRecords({ ...dates, offset: false })}
                    >
                      全部流水
                    </Button>
                  }
                >
                  {currentRecords ? (
                    <RecentRows view={view} rows={currentRecords} dates={dates} />
                  ) : (
                    <p className="muted">{monthly.isError ? "流水读取失败" : "正在读取流水…"}</p>
                  )}
                </Card>
              );
            })}
        </div>
      )}
      {showSummary && dates && (
        <div className="ledger-overview-analysis">
          <OverviewReportCharts book={book} today={dates.to} label={label} openReports={() => onSection("reports")} />
        </div>
      )}
      {accountEditor.dialog}
      <OverviewActivityCards book={book} openBudgets={() => onSection("budgets")} openCycles={onCycle} />
      {recordBook && accounts.data && (
        <RecordEditor
          book={recordBook}
          view={accounts.data}
          onClose={() => setRecordBook(undefined)}
          onSaved={(id, date) => navigation?.saved(id, date, false)}
        />
      )}
      <DialogPresence>
        {(presentation) =>
          draft ? (
            <OverviewCardsDialog
              presentation={presentation}
              cards={draft.cards}
              error={action.error}
              working={action.working}
              onChange={(cards) => setDraft({ ...draft, cards })}
              onSave={() => void save()}
              onClose={() => {
                if (!action.working) setDraft(null);
              }}
            />
          ) : null
        }
      </DialogPresence>
    </LedgerLayout>
  );
}

/** 总览卡片顺序与显示：手柄拖动、方向键和上/下移走同一条路径，真实顺序写进草稿，保存才落库，取消还原。 */
export function OverviewCardsDialog({
  presentation,
  cards,
  error,
  working,
  onChange,
  onSave,
  onClose,
}: {
  cards: ReportCards;
  error: string | undefined;
  working: boolean;
  onChange(cards: ReportCards): void;
  onSave(): void;
  onClose(): void;
} & { presentation?: DialogPresentation }) {
  function reorder(ids: string[]) {
    const byId = new Map(cards.map((card) => [card.id, card]));
    onChange(ids.flatMap((id) => byId.get(id as ReportCards[number]["id"]) ?? []));
  }
  return (
    <Dialog
      {...(presentation ?? { open: true })}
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
              <input
                type="checkbox"
                checked={visible}
                onChange={(event) =>
                  onChange(
                    cards.map((card) => (card.id === id ? { ...card, visible: event.currentTarget.checked } : card)),
                  )
                }
              />{" "}
              {cardLabels[id]}
            </label>
            <SortableControls controls={controls} label={cardLabels[id]} />
          </div>
        )}
      />
    </Dialog>
  );
}
