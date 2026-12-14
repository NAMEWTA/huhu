import type { LedgerRecord } from "@huhu/contracts";
import { Button, Card, IconButton, MOTION_TOKENS, useMotionPolicy } from "@huhu/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { displayGroupedMoney } from "../shared/money.js";
import { calendarMonth, shiftMonth } from "../shared/reports.js";

export function ledgerDatePresets(today: string) {
  const recent = new Date(`${today}T00:00:00Z`);
  recent.setUTCDate(recent.getUTCDate() - 29);
  return [
    { label: "本月", value: { from: today.slice(0, 7) + "-01", to: today } },
    { label: "本年", value: { from: today.slice(0, 4) + "-01-01", to: today } },
    { label: "近 30 天", value: { from: recent.toISOString().slice(0, 10), to: today } },
  ];
}

/** Keep the current business month through today, matching the default report. */
export function ledgerMonthRange(today: string, month = today.slice(0, 7)) {
  const dates = calendarMonth(month);
  return month === today.slice(0, 7) ? { ...dates, to: today } : dates;
}

export function LedgerMonth({ today, month, onChange }: { today: string; month: string | undefined; onChange(month: string): void }) {
  const current = today.slice(0, 7);
  return (
    <div className="ledger-month" role="group" aria-label="切换月份">
      <IconButton label="上个月" icon={ChevronLeft} disabled={(month ?? current) <= "0001-06"} onClick={() => onChange(shiftMonth(month ?? current, -1))} />
      <strong aria-live="polite">{month ?? "全部期间"}</strong>
      <IconButton label="下个月" icon={ChevronRight} disabled={(month ?? current) >= "9999-12"} onClick={() => onChange(shiftMonth(month ?? current, 1))} />
      <Button controlSize="compact" variant="ghost" onClick={() => onChange(current)}>本月</Button>
    </div>
  );
}

export function RecordAmount({ record }: { record: LedgerRecord }) {
  const leg = (minor: string, currency: string, incoming: boolean) => (
    <span data-tone={incoming ? "income" : "expense"}>
      {currency} {incoming ? "+" : "-"}{displayGroupedMoney(minor, currency).slice(currency.length + 1)}
    </span>
  );
  return (
    <span className="ledger-record-amount">
      {record.type === "transfer" ? (
        <>{leg(record.fromAmountMinor, record.fromCurrency, false)} → {leg(record.toAmountMinor, record.toCurrency, true)}</>
      ) : leg(record.amountMinor, record.currency, record.type === "income")}
    </span>
  );
}

function SummaryValue({ amount, currency }: { amount: string; currency: string }) {
  const value = displayGroupedMoney(amount, currency).slice(currency.length + 1);
  const [integer, fraction] = value.split(".");
  const digits = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (!changed || reduced || !digits.current?.animate) return;
    const animation = digits.current.animate(
      [{ transform: "translateY(6px)", opacity: 0.35 }, { transform: "translateY(0)", opacity: 1 }],
      { duration: MOTION_TOKENS.enter, easing: "ease-out" },
    );
    return () => animation.cancel();
  }, [value, reduced]);
  return (
    <strong className="ledger-amount" data-minor={amount}>
      <span className="ledger-unit">{currency}</span>{" "}
      <span className="ledger-digits" ref={digits}>
        {integer}{fraction !== undefined && <span className="ledger-fraction">.{fraction}</span>}
      </span>
    </strong>
  );
}

type SummaryKey = "income" | "expense" | "net" | "assets";
interface SummaryProps {
  label: string;
  currency: string;
  assetsMinor?: string;
  incomeMinor: string;
  expenseMinor: string;
  netMinor: string;
  onOpen?(key: SummaryKey): void;
}

export function LedgerMoneySummary({ label, currency, assetsMinor, incomeMinor, expenseMinor, netMinor, onOpen }: SummaryProps) {
  const cards: { id: SummaryKey; title: string; amount: string }[] = [
    { id: "income", title: label + "收入", amount: incomeMinor },
    { id: "expense", title: label + "支出", amount: expenseMinor },
    { id: "net", title: label + "结余", amount: netMinor },
  ];
  if (assetsMinor !== undefined) cards.push({ id: "assets", title: "总资产", amount: assetsMinor });
  return (
    <div className="ledger-summary-grid" data-assets={assetsMinor !== undefined || undefined} role="group" aria-label={currency + " " + label + "汇总"}>
      {cards.map(({ id, title, amount }) => (
        <Card key={id} title={title}>
          <div data-summary={id}>
            <SummaryValue amount={amount} currency={currency} />
            {onOpen && (
              <button
                type="button"
                className="ledger-summary-target"
                aria-label={title + " " + displayGroupedMoney(amount, currency) + (id === "assets" ? "，查看账户" : "，查看流水")}
                onClick={() => onOpen(id)}
              />
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
