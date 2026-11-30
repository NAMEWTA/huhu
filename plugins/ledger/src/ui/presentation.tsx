import { Card } from "@huhu/ui";
import { displayMoney } from "./primitives.js";

export function ledgerDatePresets(today: string) {
  return [
    { label: "本月", value: { from: today.slice(0, 7) + "-01", to: today } },
    { label: "本年", value: { from: today.slice(0, 4) + "-01-01", to: today } },
  ];
}

export function LedgerMoneySummary({ label, currency, incomeMinor, expenseMinor, netMinor }: { label: string; currency: string; incomeMinor: string; expenseMinor: string; netMinor: string }) {
  return (
    <div className="ledger-summary-grid" role="group" aria-label={`${currency} ${label}汇总`}>
      {[
        { title: label + "收入", amount: incomeMinor },
        { title: label + "支出", amount: expenseMinor },
        { title: label + "净收入", amount: netMinor },
      ].map(({ title, amount }) => (
        <Card key={title} title={title}>
          <p className="ledger-amount">{displayMoney(amount, currency)}</p>
        </Card>
      ))}
    </div>
  );
}
