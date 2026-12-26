import { Field, Select } from "@huhu/ui";
import { useId, type ReactNode } from "react";
import type { Book } from "../shared/books.js";
import type { AccountsView } from "../shared/entries.js";
import { currencies } from "./primitives.js";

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
  const fieldId = useId();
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
      <Field htmlFor={fieldId + "-toAccountId"} label="转入账户">
        <Select
          id={fieldId + "-toAccountId"}
          name="toAccountId"
          value={formValues["toAccountId"] ?? ""}
          onChange={(event) => changeField("toAccountId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {optionAccounts}
        </Select>
      </Field>
      <Field htmlFor={fieldId + "-currency"} label="币种">
        <Select
          id={fieldId + "-currency"}
          name="currency"
          value={formValues["currency"] ?? ""}
          onChange={(event) => changeField("currency", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {currencyOptions.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
      </Field>
      <Field htmlFor={fieldId + "-categoryId"} label="分类">
        <Select
          id={fieldId + "-categoryId"}
          name="categoryId"
          value={formValues["categoryId"] ?? ""}
          onChange={(event) => changeField("categoryId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {dictionaryOptions("category")}
        </Select>
      </Field>
      <Field htmlFor={fieldId + "-tagId"} label="标签">
        <Select
          id={fieldId + "-tagId"}
          name="tagId"
          value={formValues["tagId"] ?? ""}
          onChange={(event) => changeField("tagId", event.currentTarget.value)}
        >
          <option value="">全部</option>
          {dictionaryOptions("tag")}
        </Select>
      </Field>
      <label className="ledger-option">
        <input
          type="checkbox"
          checked={offset === true}
          disabled={!includeOffset}
          onChange={(event) => setOffset(event.currentTarget.checked ? true : undefined)}
        />
        只看已平账流水
      </label>
      <Field htmlFor={fieldId + "-min"} label="最小金额">
        <input
          id={fieldId + "-min"}
          name="min"
          inputMode="decimal"
          value={formValues["min"] ?? ""}
          onChange={(event) => changeField("min", event.currentTarget.value)}
        />
      </Field>
      <Field htmlFor={fieldId + "-max"} label="最大金额">
        <input
          id={fieldId + "-max"}
          name="max"
          inputMode="decimal"
          value={formValues["max"] ?? ""}
          onChange={(event) => changeField("max", event.currentTarget.value)}
        />
      </Field>
      <Field htmlFor={fieldId + "-payee"} label="交易对方">
        <input
          id={fieldId + "-payee"}
          name="payee"
          maxLength={500}
          value={formValues["payee"] ?? ""}
          onChange={(event) => changeField("payee", event.currentTarget.value)}
        />
      </Field>
      <Field htmlFor={fieldId + "-memo"} label="备注包含">
        <input
          id={fieldId + "-memo"}
          name="memo"
          maxLength={500}
          value={formValues["memo"] ?? ""}
          onChange={(event) => changeField("memo", event.currentTarget.value)}
        />
      </Field>
    </div>
  );
}
