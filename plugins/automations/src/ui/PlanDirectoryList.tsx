import { type PlanListPageSchema } from "@huhu/contracts";
import { Badge, Card, Button, controlMotion } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { type useEngine, useWorkbenchTimeZone } from "@huhu/workbench";
import { type RefObject, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { isConsolidation } from "./KnowledgeReceipt.js";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { occurrenceStateLabel } from "./OccurrenceDetail.js";
import { usePageKnowledgeReceipts } from "./page-knowledge-receipts.js";
import { stateLabel } from "./plan-directory-model.js";

type Row = (typeof PlanListPageSchema._output)["plans"][number];
// Run on the panel owner. A child layout effect fires before the parent ref attaches.
export function usePlanCards(panel: RefObject<HTMLElement | null>) {
  const [cards, setCards] = useState(false);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    function update(width: number) {
      if (width > 0) setCards(width < 550);
    }
    update(node.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [panel]);
  return cards;
}

export function planOpener(panel: HTMLElement | null, planId: string) {
  if (!panel) return null;
  const row = [...panel.querySelectorAll<HTMLElement>("[data-plan-id]")].find(
    (element) => element.dataset.planId === planId,
  );
  return row?.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]') ?? null;
}

export function usePlanFocus(
  panel: RefObject<HTMLElement | null>,
  engine: ReturnType<typeof useEngine>,
  shownId: string | null,
  active: boolean,
) {
  const invoker = useRef<{ engine: typeof engine; planId: string; control: HTMLElement | null } | null>(null);
  const fallback = useRef<HTMLInputElement>(null);
  // Resolve at native close. The list can replace a card with a table row during the exit animation.
  const returnFocusRef = {
    get current() {
      const origin = invoker.current;
      if (!active || !shownId || (origin && origin.engine !== engine)) return null;
      // A link from another module may open the inspector without a local click.
      const control = origin?.planId === shownId ? origin.control : null;
      if (
        control &&
        panel.current?.contains(control) &&
        control.closest<HTMLElement>("[data-plan-id]")?.dataset.planId === shownId &&
        !control.matches(":disabled")
      )
        return control;
      return planOpener(panel.current, shownId) ?? fallback.current;
    },
  };
  function closed() {
    if (!active) return;
    invoker.current = null;
    const doc = panel.current?.ownerDocument;
    if (doc && doc.activeElement === doc.body) fallback.current?.focus({ preventScroll: true });
  }
  return { invoker, fallback, returnFocusRef, closed };
}

export function PlanDirectoryList({
  cards,
  rows,
  selectedKey,
  onActivate,
  loading,
  empty,
  selection,
  rowActions,
  active,
  paused,
  vaultName,
  detailId,
  targetName,
  sourceTitle,
}: {
  cards: boolean;
  rows: Row[];
  selectedKey: string | null;
  onActivate: (plan: Row, trigger?: HTMLButtonElement) => void;
  loading: boolean;
  empty: ReactNode;
  selection?: { keys: ReadonlySet<string>; onChange(keys: ReadonlySet<string>): void };
  rowActions: (plan: Row) => ReactNode;
  active: boolean;
  paused: boolean;
  vaultName: string | undefined;
  detailId: string | undefined;
  targetName: string;
  sourceTitle(plugin: string): string;
}) {
  const receipt = usePageKnowledgeReceipts(
    rows.flatMap((p) =>
      isConsolidation(p) && p.lastOccurrence
        ? [{ planId: p.planId, occurrenceId: p.lastOccurrence.occurrenceId, state: p.lastOccurrence.state }]
        : [],
    ),
    active,
  );
  const { zone } = useWorkbenchTimeZone();
  function titleFor(p: Row) {
    const name = p.planId === detailId ? targetName : p.target.kind === "vault" ? vaultName : undefined;
    return name && name !== p.title ? p.title + " · " + name : p.title;
  }
  function source(p: Row) {
    return (
      <small className="automations-directory-source">
        {sourceTitle(p.source.plugin)} · {p.managementKind === "builtin" ? "内置计划" : "用户计划"}
      </small>
    );
  }
  function opener(p: Row) {
    const title = titleFor(p);
    return (
      <Button
        variant="ghost"
        layout="item"
        title={title}
        data-testid="rule-row"
        aria-haspopup="dialog"
        aria-label={"打开计划 " + title}
        onClick={(event) => onActivate(p, event.currentTarget)}
      >
        <span>{cards ? "打开计划" : title}</span>
      </Button>
    );
  }
  function schedule(p: Row) {
    const next = p.nextAt && formatVaultInstant(p.nextAt, zone);
    const once = next && p.scheduleSummary === `一次性 · ${next}`;
    return (
      <div className="automations-directory-schedule">
        <span>{once ? "一次性" : p.scheduleSummary}</span>
        {p.nextAt && (
          <time dateTime={p.nextAt}>
            {paused ? "原排期 " : isConsolidation(p) ? "下次检查 " : ""}
            {next}
          </time>
        )}
      </div>
    );
  }
  function status(p: Row) {
    return (
      <>
        <span className={controlMotion.fadeIn} key={p.state + String(paused)}>
          <Badge tone={p.state === "scheduled" && !paused ? "success" : p.state === "blocked" ? "warning" : "neutral"}>
            {paused && p.state === "scheduled" ? "全局暂停" : stateLabel[p.state]}
          </Badge>
        </span>
        <span>
          {" "}
          ·{" "}
          {p.lastOccurrence
            ? isConsolidation(p) && active
              ? receipt(p.planId, p.lastOccurrence.occurrenceId)
              : occurrenceStateLabel[p.lastOccurrence.state]
            : "尚未运行"}
        </span>
      </>
    );
  }
  if (!cards)
    return (
      <DataTable
        label="计划列表"
        rows={rows}
        rowKey={(p) => p.planId}
        rowAttrs={(p) => ({ "data-plan-id": p.planId })}
        selectedKey={selectedKey}
        onActivate={onActivate}
        loading={loading}
        empty={empty}
        {...(selection && { selection })}
        columns={[
          {
            id: "title",
            header: "计划",
            cell: (p) => (
              <>
                {opener(p)}
                {source(p)}
              </>
            ),
          },
          { id: "schedule", header: "触发方式与下次时间", cell: schedule },
          { id: "state", header: "状态与最近结果", cell: status },
        ]}
        rowActionsWidth={88}
        rowActions={rowActions}
      />
    );
  if (loading) return <p role="status">正在读取计划…</p>;
  if (!rows.length) return <div>{empty}</div>;
  const all = selection?.keys.size === rows.length;
  return (
    <>
      {selection && (
        <label className="automations-card-select">
          <input
            type="checkbox"
            aria-label="选择全部行"
            checked={all}
            ref={(node) => {
              if (node) node.indeterminate = selection.keys.size > 0 && !all;
            }}
            onChange={() => selection.onChange(new Set(all ? [] : rows.map((p) => p.planId)))}
          />
          选择本页全部计划
        </label>
      )}
      <ul aria-label="计划列表" className="automations-plan-cards">
        {rows.map((p, i) => (
          <li
            key={p.planId}
            data-plan-id={p.planId}
            title={titleFor(p)}
            aria-current={selectedKey === p.planId ? true : undefined}
          >
            <Card
              title={titleFor(p)}
              metadata={
                selection && (
                  <label className="automations-card-select">
                    <input
                      type="checkbox"
                      aria-label={"选择第 " + (i + 1) + " 行"}
                      checked={selection.keys.has(p.planId)}
                      onChange={(event) => {
                        const keys = new Set(selection.keys);
                        if (event.currentTarget.checked) keys.add(p.planId);
                        else keys.delete(p.planId);
                        selection.onChange(keys);
                      }}
                    />
                    选择
                  </label>
                )
              }
              actions={
                <>
                  {opener(p)}
                  {rowActions(p)}
                </>
              }
            >
              {source(p)}
              {schedule(p)}
              <div>{status(p)}</div>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
