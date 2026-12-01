import { Card } from "@huhu/ui";
import { displayMoney } from "./primitives.js";

export function ledgerDatePresets(today: string) {
  const recent = new Date(`${today}T00:00:00Z`);
  recent.setUTCDate(recent.getUTCDate() - 29);
  return [
    { label: "本月", value: { from: today.slice(0, 7) + "-01", to: today } },
    { label: "本年", value: { from: today.slice(0, 4) + "-01-01", to: today } },
    { label: "近 30 天", value: { from: recent.toISOString().slice(0, 10), to: today } },
  ];
}

export function LedgerMoneySummary({ label, currency, assetsMinor, incomeMinor, expenseMinor, netMinor }: { label: string; currency: string; assetsMinor?: string; incomeMinor: string; expenseMinor: string; netMinor: string }) {
  const cards = [
    ...(assetsMinor !== undefined ? [{ title: "总资产", amount: assetsMinor, tone: undefined }] : []),
    { title: label + "收入", amount: incomeMinor, tone: "income" },
    { title: label + "支出", amount: expenseMinor, tone: "expense" },
    { title: label + "净收入", amount: netMinor, tone: undefined },
  ];
  return (
    <div className="ledger-summary-grid" data-assets={assetsMinor !== undefined || undefined} role="group" aria-label={`${currency} ${label}汇总`}>
      {cards.map(({ title, amount, tone }) => (
        <Card key={title} title={title}>
          <p className="ledger-amount" data-tone={tone}>
            {displayMoney(amount, currency)}
          </p>
        </Card>
      ))}
    </div>
  );
}
