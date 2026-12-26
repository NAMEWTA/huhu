import { Button, Dialog, type DialogPresentation } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { useId, type FormEvent } from "react";
import type { AccountsView } from "../shared/entries.js";
import { defaultHealthCategories, type ReportsPreferences } from "../shared/reports.js";
import { useLedgerAction } from "./primitives.js";

export function HealthCategoryDialog({
  bookId,
  presentation,
  close,
}: {
  bookId: string;
  presentation: DialogPresentation;
  close(): void;
}) {
  const formId = useId();
  const action = useLedgerAction();
  const accounts = useCapability<AccountsView>("ledger.accounts.list", { bookId });
  const preferences = useCapability<ReportsPreferences>("ledger.reports.preferences", { bookId });
  const prefs = preferences.data;
  const categories = accounts.data?.dictionary.filter(({ kind }) => kind === "category") ?? [];
  const error = accounts.error ?? preferences.error;
  const ready = !error && accounts.data && prefs;
  const disabled = !presentation.open || action.working || !ready || accounts.data?.book.status !== "active";
  const selected =
    prefs?.healthCategories ?? defaultHealthCategories(new Map(categories.map(({ id, name }) => [id, name])));
  async function save(healthCategories: ReportsPreferences["healthCategories"]) {
    if (disabled || !prefs) return;
    if (
      await action.run("ledger.reports.savePreferences", { bookId, expectedRevision: prefs.revision, healthCategories })
    )
      close();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void save({
      passiveIncome: fields.getAll("passiveIncome").map(String),
      insurance: fields.getAll("insurance").map(String),
    });
  }
  return (
    <Dialog
      {...presentation}
      title="财务健康分类"
      onClose={() => {
        if (!action.working) close();
      }}
      error={error?.message ?? action.error}
      actions={
        <>
          <Button disabled={disabled || !prefs?.healthCategories} onClick={() => void save(null)}>
            恢复默认分类
          </Button>
          <Button disabled={action.working} onClick={close}>
            取消
          </Button>
          <Button type="submit" variant="primary" form={formId} disabled={disabled || !categories.length}>
            保存分类
          </Button>
        </>
      }
    >
      {!ready ? (
        !error && <p role="status">正在读取分类…</p>
      ) : (
        <form className="hu-stack" id={formId} key={prefs.revision} onSubmit={submit}>
          <p>
            {prefs.healthCategories ? "当前使用自定义分类。" : "默认按分类名称识别投资收益、分红与保险。"}
            保存后按分类匹配本账本的历史和新流水，改名不影响匹配。未选分类的项目按零计入。
          </p>
          {categories.length === 0 ? (
            <p>请先在账户页添加分类。</p>
          ) : (
            (["passiveIncome", "insurance"] as const).map((kind) => {
              const checked = new Set(selected[kind]);
              return (
                <fieldset key={kind} disabled={disabled} className="hu-stack">
                  <legend>
                    {kind === "passiveIncome" ? "被动收入分类（财务自由度）" : "保险支出分类（保障充足度）"}
                  </legend>
                  {categories.map(({ id, name, status }) => (
                    <label key={id}>
                      <input type="checkbox" name={kind} value={id} defaultChecked={checked.has(id)} /> {name}
                      {status !== "active" && "（已归档）"}
                    </label>
                  ))}
                </fieldset>
              );
            })
          )}
        </form>
      )}
    </Dialog>
  );
}
