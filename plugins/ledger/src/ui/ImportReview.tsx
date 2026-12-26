import { DataTable } from "@huhu/ui/data-table";
import { Button } from "@huhu/ui/controls";
import type { FormEvent } from "react";
import type { ImportPreview } from "../shared/imports.js";

export type Row = ImportPreview["rows"][number];
const statuses: Record<Row["state"], string> = {
  ready: "可导入",
  duplicate: "疑似重复",
  pending: "待处理",
  invalid: "无效",
  skipped: "跳过",
  imported: "已导入",
};
export const canSelect = (row: Row) => row.state === "ready" || row.state === "duplicate";

export function ImportReview({
  preview,
  formId,
  submit,
  selected,
  setSelected,
  openFix,
}: {
  preview: ImportPreview;
  formId: string;
  submit(event: FormEvent<HTMLFormElement>): Promise<void>;
  selected: ReadonlySet<string>;
  setSelected(ids: ReadonlySet<string>): void;
  openFix(row: Row): void;
}) {
  return (
    <form id={formId} className="hu-stack" onSubmit={submit}>
      <h3 data-step-focus tabIndex={-1}>
        核对账单
      </h3>
      <p role="status">
        {preview.counts.ready} 可导入 · {preview.counts.duplicate} 疑似重复 · {preview.counts.pending} 待处理 ·{" "}
        {preview.counts.invalid} 无效 · {preview.counts.skipped} 跳过 · {preview.counts.imported} 已导入
      </p>
      {preview.proposedAccounts.length > 0 && <p>待映射账户 · {preview.proposedAccounts.join("、")}</p>}
      <DataTable
        label="账单预览"
        rows={preview.rows}
        rowKey={(row) => row.rowId}
        columns={[
          {
            id: "select",
            header: "选择",
            width: 65,
            cell: (row) => (
              <input
                type="checkbox"
                aria-label={`导入第 ${row.line} 行`}
                checked={selected.has(row.rowId)}
                disabled={!canSelect(row)}
                onChange={(event) => {
                  const next = new Set(selected);
                  if (event.currentTarget.checked) next.add(row.rowId);
                  else next.delete(row.rowId);
                  setSelected(next);
                }}
              />
            ),
          },
          { id: "title", header: "来源行", cell: (row) => `${row.line} · ${row.title}` },
          {
            id: "when",
            header: "来源日期 / 账本业务日",
            cell: (row) => row.sourceDate + " / " + (row.businessDate ?? "—"),
          },
          { id: "amount", header: "原始金额", width: 105, cell: (row) => row.amount },
          {
            id: "state",
            header: "状态",
            cell: (row) => statuses[row.state] + (row.diagnostic ? " · " + row.diagnostic : ""),
          },
          {
            id: "actions",
            header: "操作",
            width: 100,
            cell: (row) =>
              row.state !== "imported" && (
                <Button aria-label={`处理第 ${row.line} 行`} onClick={() => openFix(row)}>
                  处理
                </Button>
              ),
          },
        ]}
      />
    </form>
  );
}
