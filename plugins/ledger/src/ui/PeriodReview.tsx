import { Field, type DialogPresentation, Button, Dialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { useId, useState, type FormEvent } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import type { ReviewDraft, ReviewNote } from "../shared/references.js";
import { ReportQuery, type ReportView } from "../shared/reports.js";
import { fieldValue, useLedgerAction } from "./primitives.js";
import { useNotesState, type OpenResource } from "./useNotesState.js";

type ReviewQuery = z.infer<typeof ReportQuery>;
type ReviewFields = Pick<ReviewQuery, "from" | "to" | "includeOffset"> & { currency: string };
export function PeriodReview({
  presentation,
  book,
  readOnly,
  initial,
  currencies,
  close,
  openResource,
}: {
  book: Book;
  readOnly: boolean;
  initial: ReviewFields;
  currencies: ReportView["currencies"];
  close(): void;
  openResource: OpenResource;
} & { presentation?: DialogPresentation }) {
  const formId = useId();
  const notes = useNotesState();
  const action = useLedgerAction();
  const settings = useWorkbenchTimeZone();
  const [fields, setFields] = useState(initial);
  const [draft, setDraft] = useState<z.infer<typeof ReviewDraft> & { query: ReviewQuery }>();
  const [name, setName] = useState("");
  const [result, setResult] = useState<z.infer<typeof ReviewNote>>();
  const locked = readOnly || book.status !== "active";
  const reason = readOnly
    ? "当前 Vault 为只读，可以预览复盘。"
    : book.status !== "active"
      ? "账本已归档，可以预览复盘。"
      : notes.disabled
        ? "Notes 已停用，可以预览。重新启用后才能保存。"
        : notes.unavailable
          ? "Notes 当前不可用，可以预览。恢复后才能保存。"
          : undefined;
  const busy = action.working;
  function change(next: Partial<ReviewFields>) {
    setFields((previous) => ({ ...previous, ...next }));
    setDraft(undefined);
    action.clearError();
  }
  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings.zone) return;
    const query = ReportQuery.safeParse({ ...fields, bookId: book.id, currency: fields.currency || undefined });
    if (!query.success) {
      action.setError("请选择顺序正确且不超过 366 天的期间。");
      return;
    }
    const response = await action.run<z.infer<typeof ReviewDraft>>(
      "ledger.references.previewReview",
      query.data,
      false,
    );
    if (response) {
      setDraft({ ...response, query: query.data });
      setName((previous) => previous || `账本复盘 ${query.data.from} 至 ${query.data.to}`);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || locked || !notes.available || result) return;
    const title = fieldValue(new FormData(event.currentTarget), "name");
    if (!title || /[\\/]/u.test(title)) {
      action.setError("请输入不含路径分隔符的笔记名称。");
      return;
    }
    const saved = await action.run<z.infer<typeof ReviewNote>>("ledger.references.saveReview", {
      ...draft.query,
      expectedRevision: draft.revision,
      name: title,
    });
    if (saved) setResult(saved);
  }
  const dismiss = () => {
    if (!busy) close();
  };
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      wide
      title="期间复盘"
      onClose={dismiss}
      error={action.error ?? notes.error?.message}
      actions={
        <>
          <Button disabled={busy} onClick={dismiss}>
            关闭复盘
          </Button>
          {!result && (
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={!draft || locked || !notes.available || busy}
            >
              保存为笔记
            </Button>
          )}
        </>
      }
    >
      <div className="hu-stack">
        <form className="hu-stack" aria-label="选择复盘期间" onSubmit={preview}>
          <fieldset disabled={busy || !!result}>
            <div className="ledger-budget-fields-grid">
              <WorkbenchTimeZoneStatus status={settings} />
              <CalendarDateField
                label="复盘开始日期"
                showLabel
                {...(settings.zone && { timeZone: settings.zone })}
                disabled={busy || !!result || !settings.zone}
                value={fields.from || null}
                required
                onChange={(value) => change({ from: value ?? "" })}
              />
              <CalendarDateField
                label="复盘结束日期"
                showLabel
                {...(settings.zone && { timeZone: settings.zone })}
                disabled={busy || !!result || !settings.zone}
                value={fields.to || null}
                required
                onChange={(value) => change({ to: value ?? "" })}
              />
              <Field htmlFor={formId + "-currency"} label="复盘币种">
                <Select
                  id={formId + "-currency"}
                  value={fields.currency}
                  onChange={(event) => change({ currency: event.currentTarget.value })}
                >
                  <option value="">分别汇总所有币种</option>
                  {currencies.map((currency) => (
                    <option key={currency}>{currency}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="ledger-budget-options">
              <label>
                <input
                  type="checkbox"
                  checked={fields.includeOffset}
                  onChange={(event) => change({ includeOffset: event.currentTarget.checked })}
                />{" "}
                纳入已平账流水
              </label>
              <Button type="submit" disabled={busy || !!result}>
                生成 Markdown 预览
              </Button>
            </div>
          </fieldset>
        </form>
        {reason && <p role="status">{reason}</p>}
        {draft && (
          <form id={formId} className="hu-stack" aria-label="保存 Markdown 预览" onSubmit={save}>
            <h3>Markdown 预览</h3>
            <pre className="ledger-review-markdown" aria-label="Markdown 预览正文">
              {draft.markdown}
            </pre>
            <Field htmlFor={formId + "-name"} label="复盘笔记名称">
              <input
                id={formId + "-name"}
                name="name"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                disabled={locked || busy || !notes.available || !!result}
              />
            </Field>
          </form>
        )}
        {result && (
          <div className="hu-stack">
            <p className="ledger-resource-path" role="status">
              已保存为 {result.path}。
            </p>
            <div>
              <Button
                disabled={!notes.available}
                onClick={() => {
                  close();
                  openResource(result.path);
                }}
              >
                打开复盘笔记
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
