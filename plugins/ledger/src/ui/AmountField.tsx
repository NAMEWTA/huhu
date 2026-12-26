import { ledgerMinorToDecimal } from "@huhu/contracts";
import { useId } from "react";

export type AmountName = "amount" | "toAmount";

export function AmountField({
  name,
  currency,
  value,
  invalid,
  clear,
}: {
  name: AmountName;
  currency: string | undefined;
  value: string;
  invalid: boolean;
  clear(): void;
}) {
  const id = useId();
  const incoming = name === "toAmount";
  return (
    <div className="hu-field">
      <label className="hu-field-label" htmlFor={id}>
        {incoming ? "转入实际金额" : "金额"}
      </label>
      <div className="ledger-amount-input">
        <input
          id={id}
          name={name}
          required={!incoming}
          inputMode="decimal"
          defaultValue={value}
          placeholder={currency ? ledgerMinorToDecimal("0", currency) : "先选转入账户"}
          aria-describedby={currency ? id + "-currency" : undefined}
          aria-invalid={invalid}
          onChange={clear}
        />
        {currency && <span id={id + "-currency"}>{currency}</span>}
      </div>
    </div>
  );
}
