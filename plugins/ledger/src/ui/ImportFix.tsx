import { Field, Select } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useState, type FormEvent } from "react";
import type { AccountsView } from "../shared/entries.js";
import { recordKinds } from "./RecordEditor.js";
import type { Row } from "./ImportReview.js";
export function ImportFix({
  fix,
  formId,
  view,
  busy,
  submit,
  back,
}: {
  fix: Row;
  formId: string;
  view: AccountsView;
  busy: boolean;
  submit(event: FormEvent<HTMLFormElement>): Promise<void>;
  back(): void;
}) {
  const [fixKind, setFixKind] = useState(fix.kind);
  const accounts = view.accounts.filter(({ status }) => status === "active");
  const categories = view.dictionary.filter(({ status, kind }) => status === "active" && kind === "category");

  return (
    <form id={formId} className="hu-stack" onSubmit={submit}>
      <h3 data-step-focus tabIndex={-1}>
        处理账单行
      </h3>
      <p>
        第 {fix.line} 行 · {fix.title} · {fix.diagnostic}
      </p>
      <Field htmlFor={formId + "-kind"} label="交易类型">
        <Select
          id={formId + "-kind"}
          name="kind"
          value={fixKind ?? ""}
          onChange={(event) => setFixKind((event.currentTarget.value || null) as Row["kind"])}
        >
          <option value="">待选择</option>
          {Object.entries(recordKinds).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field htmlFor={formId + "-accountId"} label="资金账户">
        <Select id={formId + "-accountId"} name="accountId" defaultValue={fix.accountId ?? ""}>
          <option value="">待选择</option>
          {accounts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      {fixKind === "transfer" && (
        <>
          <Field htmlFor={formId + "-toAccountId"} label="转入账户">
            <Select id={formId + "-toAccountId"} name="toAccountId" defaultValue={fix.toAccountId ?? ""}>
              <option value="">待选择</option>
              {accounts.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor={formId + "-toAmount"} label="转入实际金额">
            <input id={formId + "-toAmount"} name="toAmount" defaultValue={fix.toAmount} inputMode="decimal" />
          </Field>
        </>
      )}
      <Field htmlFor={formId + "-categoryId"} label="分类">
        <Select id={formId + "-categoryId"} name="categoryId" defaultValue={fix.categoryId ?? ""}>
          <option value="">未分类</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      {fix.diagnostic?.includes("时钟重复") && (
        <Field htmlFor={formId + "-disambiguation"} label="重复时刻">
          <Select id={formId + "-disambiguation"} name="disambiguation">
            <option value="">按来源时间核对</option>
            <option value="earlier">采用较早时刻</option>
            <option value="later">采用较晚时刻</option>
          </Select>
        </Field>
      )}
      <label>
        <input name="remember" type="checkbox" /> 保存所选账户和分类映射
      </label>
      <label>
        <input name="skip" type="checkbox" defaultChecked={fix.state === "skipped"} /> 跳过此行
      </label>
      <Button disabled={busy} onClick={back}>
        返回核对
      </Button>
    </form>
  );
}
