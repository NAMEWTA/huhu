import { ledgerBusinessDate, ledgerDecimalToMinor } from "@huhu/contracts";
import { Badge, Banner, Button, CalendarDateField, DataTable, Dialog, Select, SwipeCategoryBar } from "@huhu/ui";
import { randomUuidV4, useCapability, useEngine, useTaskAutomationViews, writeAutomationPlanLink, type ModuleProps } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView } from "../shared/entries.js";
import { RecurringInput, recurringLabels, type RecurringList, type RecurringPeriod, type RecurringPreview } from "../shared/recurring.js";
import { LedgerLayout } from "./LedgerLayout.js";
import type { CycleTarget } from "./OverviewActivity.js";
import { displayMoney, fieldValue, LedgerField, useLedgerAction } from "./primitives.js";

export function LedgerRecurringPage({
  book,
  readOnly,
  onNavigate,
  linkedPlanId,
  headingRef,
  registerLeaveGuard,
  loans,
  target,
}: {
  book: Book;
  readOnly: boolean;
  onNavigate: ModuleProps["onNavigate"];
  linkedPlanId: string | undefined;
  headingRef: RefObject<HTMLHeadingElement | null> | undefined;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
  loans: ReactNode;
  target: CycleTarget | undefined;
}) {
  const engine = useEngine();
  const result = useCapability<RecurringList>("ledger.recurring.list", { bookId: book.id });
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId: book.id });
  const PlanScheduleControls = useTaskAutomationViews()?.PlanScheduleControls;
  const [draft, setDraft] = useState<{ id: string; revision: string } | null>(null);
  const [cycleTab, setCycleTab] = useState<CycleTarget>("fixed");
  const tab = target ?? cycleTab;
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const action = useLedgerAction();
  const createForm = useId();
  const linkedHeading = useRef<HTMLHeadingElement>(null);
  const linkedRow = result.data?.rows.find(({ rule }) => rule.planId === linkedPlanId)?.rule.id;
  useEffect(() => {
    if (target) setCycleTab(target);
  }, [target]);
  useEffect(() => {
    if (linkedPlanId) setCycleTab("fixed");
  }, [linkedPlanId]);
  useEffect(() => {
    if (!linkedRow || tab !== "fixed") return;
    linkedHeading.current?.focus({ preventScroll: true });
    linkedHeading.current?.scrollIntoView({ block: "nearest" });
  }, [linkedRow, tab]);
  const writable = !readOnly && book.status === "active";
  const formAccounts = accounts.data?.accounts.filter(({ status }) => status === "active") ?? [];
  const day = accounts.data?.businessDate;
  const zone = accounts.data?.zone;

  function center(plan: { planId: string }) {
    if (!onNavigate) return;
    writeAutomationPlanLink(engine.vaultId, plan.planId);
    onNavigate("automations");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const form = new FormData(event.currentTarget);
    const account = formAccounts.find(({ id }) => id === fieldValue(form, "account"));
    if (!account) return;
    try {
      const rule = RecurringInput.parse({
        id: draft.id,
        title: fieldValue(form, "title"),
        type: fieldValue(form, "type"),
        accountId: account.id,
        currency: account.currency,
        amountMinor: ledgerDecimalToMinor(fieldValue(form, "amount"), account.currency),
        startOn: fieldValue(form, "date"),
        frequency: fieldValue(form, "frequency"),
        memo: fieldValue(form, "memo") || null,
      });
      if (await action.run("ledger.recurring.create", { bookId: book.id, expectedRevision: draft.revision, rule })) {
        setDraft(null);
        setFeedback("固定收支已创建，计划为暂停状态。");
      }
    } catch (error) {
      action.setError(error instanceof Error ? error.message : "请检查固定收支配置");
    }
  }

  async function retry(ruleId: string, periodId: string) {
    if (!result.data) return;
    const period = await action.run<RecurringPeriod>("ledger.recurring.retry", { bookId: book.id, ruleId, periodId, expectedRevision: result.data.revision });
    if (period) setFeedback(period.state === "generated" ? `${period.date} 期次已生成` : (period.error ?? "期次仍无法生成"));
  }

  const fixedCycles = (
    <section aria-label="固定收支" className="hu-stack">
      <h2 ref={headingRef} tabIndex={-1}>
        固定收支
      </h2>
      {feedback ? <Banner tone="blue">{feedback}</Banner> : null}
      {result.isPending ? <Banner tone="blue">正在读取固定收支…</Banner> : null}
      {result.error || (!draft && action.error) ? <Banner tone="danger">{result.error?.message ?? action.error}</Banner> : null}
      {result.data && (
        <DataTable
          label="固定收支"
          rows={result.data.rows}
          rowKey={({ rule }) => rule.id}
          rowTestId="ledger-recurring-row"
          rowAttrs={({ rule }) => ({ "data-plan-id": rule.planId })}
          virtualizeAfter={Number.POSITIVE_INFINITY}
          empty={<p>还没有固定收支。</p>}
          columns={[
            {
              id: "title",
              header: "名称",
              cell: ({ rule }) => (
                <h3 ref={rule.id === linkedRow ? linkedHeading : undefined} tabIndex={rule.id === linkedRow ? -1 : undefined}>
                  {rule.title}
                </h3>
              ),
            },
            { id: "amount", header: "金额", compact: true, className: "ledger-amount", cell: ({ rule }) => displayMoney(rule.amountMinor, rule.currency) },
            {
              id: "frequency",
              header: "频率",
              cell: ({ rule }) => (
                <>
                  {recurringLabels[rule.frequency]} · {rule.startOn} 起
                </>
              ),
            },
            { id: "next", header: "下次日期", cell: ({ plan }) => (plan?.nextAt ? `下次或待补 ${zone ? ledgerBusinessDate(plan.nextAt, zone) : plan.nextAt}` : "暂无下次") },
            { id: "state", header: "状态", cell: ({ plan }) => <Badge>{plan?.intent === "enabled" ? "已启用" : plan?.state === "retired" ? "已删除" : plan ? "已暂停" : "计划待核对"}</Badge> },
          ]}
          rowActions={({ rule, plan, periods }) => (
            <div className="ledger-recurring-actions">
              <div className="hu-toolbar">
                <Button onClick={() => setPreviewId(rule.id)}>预览固定收支补期</Button>
                {plan && plan.state !== "retired" && PlanScheduleControls ? <PlanScheduleControls plan={plan} writable={writable} changed={result.refetch} registerLeaveGuard={registerLeaveGuard} /> : null}
                {plan && onNavigate && plan.state !== "retired" ? <Button onClick={() => center(plan)}>在自动化中心管理计划</Button> : null}
                {writable && !plan ? (
                  <Button disabled={action.working} onClick={() => void action.run("ledger.recurring.ensurePlan", { bookId: book.id, ruleId: rule.id })}>
                    核对并补全原计划
                  </Button>
                ) : null}
              </div>
              {periods.length ? (
                <details>
                  <summary>期次与回执（{periods.length}）</summary>
                  <ul>
                    {periods.map((period) => (
                      <li key={period.periodId}>
                        <time dateTime={period.date}>{period.date}</time> · {period.state === "generated" ? "已生成" : "待处理"} {period.recordId ? <code>{period.recordId}</code> : period.error}
                        {period.state === "failed" && writable && plan?.intent === "enabled" ? (
                          <Button disabled={action.working} onClick={() => void retry(rule.id, period.periodId)}>
                            重试原期次
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          )}
        />
      )}
    </section>
  );

  return (
    <LedgerLayout
      title="固定收支与贷款"
      actions={
        tab === "fixed" && result.data && writable ? (
          <Button
            variant="primary"
            disabled={!formAccounts.length}
            onClick={() => {
              action.clearError();
              setDraft({ id: randomUuidV4(), revision: result.data!.revision });
            }}
          >
            新建固定收支
          </Button>
        ) : null
      }
      toolbarEnd={<span className="muted">{zone}</span>}
    >
      <SwipeCategoryBar<CycleTarget>
        label="固定收支与贷款类别"
        panelLayout="content"
        value={tab}
        onChange={setCycleTab}
        categories={[
          { value: "fixed", label: "固定收支" },
          { value: "loan", label: "贷款" },
        ]}
        renderPanel={(category) => (category === "loan" ? loans : fixedCycles)}
      />

      {previewId ? <Preview bookId={book.id} ruleId={previewId} close={() => setPreviewId(null)} /> : null}
      {draft ? (
        <Dialog
          open
          title="新建固定收支"
          error={action.error}
          onClose={() => {
            if (!action.working) setDraft(null);
          }}
          actions={
            <Button type="submit" form={createForm} loading={action.working}>
              创建暂停计划
            </Button>
          }
        >
          <form id={createForm} className="hu-stack" onSubmit={(event) => void create(event)}>
            <LedgerField label="固定收支名称">
              <input name="title" required maxLength={150} />
            </LedgerField>
            <LedgerField label="收支方向">
              <Select name="type" defaultValue="expense">
                <option value="expense">支出</option>
                <option value="income">收入</option>
              </Select>
            </LedgerField>
            <LedgerField label="资金账户">
              <Select name="account" required>
                {formAccounts.map(({ id, name, currency }) => (
                  <option key={id} value={id}>
                    {name} · {currency}
                  </option>
                ))}
              </Select>
            </LedgerField>
            <LedgerField label="金额">
              <input name="amount" required inputMode="decimal" />
            </LedgerField>
            <CalendarDateField label="起始业务日" showLabel {...(zone && { timeZone: zone })} name="date" required defaultValue={day} />
            <LedgerField label="重复周期">
              <Select name="frequency" defaultValue="monthly">
                {Object.entries(recurringLabels).map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </Select>
            </LedgerField>
            <LedgerField label="备注">
              <input name="memo" maxLength={500} />
            </LedgerField>
          </form>
        </Dialog>
      ) : null}
    </LedgerLayout>
  );
}

function Preview({ bookId, ruleId, close }: { bookId: string; ruleId: string; close(): void }) {
  const preview = useCapability<RecurringPreview>("ledger.recurring.preview", { bookId, ruleId });
  return (
    <Dialog open title="预览固定收支补期" onClose={close} error={preview.error?.message}>
      {preview.isPending ? <p role="status">正在读取原期次…</p> : null}
      {preview.data ? (
        <>
          <p>{preview.data.nextDate ? `下一业务日 ${preview.data.nextDate}` : "暂无下一期"}</p>
          {preview.data.pending.length ? (
            <ul>
              {preview.data.pending.map(({ periodId, date }) => (
                <li key={periodId}>{date} · 等待统一计划处理</li>
              ))}
            </ul>
          ) : (
            <p>没有待补期次。</p>
          )}
          {preview.data.truncated ? <p>仍有较早期次等待补齐。</p> : null}
        </>
      ) : null}
    </Dialog>
  );
}
