import { Select } from "@huhu/ui";
import type { ReactNode } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView } from "../shared/entries.js";
import { currencies, LedgerField } from "./primitives.js";

type Props = {
  book: Book;
  view: AccountsView;
  formValues: Record<string, string>;
  changeField(name: string, value: string): void;
  dictionaryOptions(kind: "category" | "tag"): ReactNode;
  includeOffset: boolean;
  offset: boolean | undefined;
  setOffset(value: true | undefined): void;
};

export function RecordAdvancedFields({
  book,
  view,
  formValues,
  changeField,
  dictionaryOptions,
  includeOffset,
  offset,
  setOffset,
}: Props) {
  const currencyOptions = [
    ...new Set([...currencies, book.defaultCurrency, ...view.accounts.map(({ currency }) => currency)]),
  ];
  const optionAccounts = view.accounts.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
  return (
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
}
