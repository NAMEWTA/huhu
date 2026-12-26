import { EmptyState } from "@huhu/ui";
import { DataTable, type DataTableProps } from "@huhu/ui/data-table";
import { Button } from "@huhu/ui/controls";
import { CircleAlert, Plus, RotateCcw, X } from "lucide-react";
import type { AccountsView, RecordsPage, RecordView } from "../shared/entries.js";
import { displayMoney } from "./primitives.js";
import { RecordAmount } from "./presentation.js";
import { recordKinds } from "./RecordEditor.js";
export function RecordTable({
  data,
  accounts,
  rows,
  loading,
  error,
  updating,
  retry,
  filtered,
  clearFilters,
  canAdd,
  createRecord,
  edit,
  openLinkedRecord,
  rowActions,
  page,
  pageSize,
  setPage,
}: {
  data: RecordsPage | undefined;
  accounts: AccountsView["accounts"];
  rows: RecordView[];
  loading: boolean;
  error: Error | null | undefined;
  updating: boolean;
  retry(): void;
  filtered: boolean;
  clearFilters(): void;
  canAdd: boolean;
  createRecord(): void;
  edit: Pick<DataTableProps<RecordView>, "onOpen" | "selection"> | undefined;
  openLinkedRecord(id: string): void;
  rowActions: NonNullable<DataTableProps<RecordView>["rowActions"]>;
  page: number;
  pageSize: number;
  setPage(page: number): void;
}) {
  return (
    <section className="ledger-record-table">
      <div className="hu-toolbar">
        <h3>流水明细</h3>
        {data && !error ? <p role="status">{updating ? "正在更新流水…" : `${data.total} 笔`}</p> : null}
      </div>
      {data?.totals.length && !error ? (
        <ul className="ledger-record-totals" aria-label="筛选汇总">
          {data.totals.map((total) => (
            <li key={total.currency}>
              {total.currency} · 收入 {displayMoney(total.incomeMinor, total.currency)} · 支出{" "}
              {displayMoney(total.expenseMinor, total.currency)}
              {" · 净收入 "}
              {displayMoney(total.netMinor, total.currency)} · 转入{" "}
              {displayMoney(total.transferInMinor, total.currency)} · 转出{" "}
              {displayMoney(total.transferOutMinor, total.currency)}
            </li>
          ))}
        </ul>
      ) : null}
      <DataTable
        label="流水明细"
        rows={rows}
        rowKey={(row) => row.record.id}
        loading={loading}
        loadingLabel="正在读取流水…"
        empty={
          error ? (
            <EmptyState
              icon={CircleAlert}
              title={error.message}
              action={
                <Button icon={RotateCcw} controlSize="compact" variant="ghost" onClick={retry}>
                  重试
                </Button>
              }
            />
          ) : filtered ? (
            <EmptyState
              title="没有匹配的流水。"
              action={
                <Button icon={X} controlSize="compact" variant="ghost" onClick={clearFilters}>
                  清除筛选
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="尚无账本流水。"
              action={
                canAdd && (
                  <Button icon={Plus} controlSize="compact" variant="ghost" onClick={createRecord}>
                    记一笔
                  </Button>
                )
              }
            />
          )
        }
        {...edit}
        columns={[
          {
            id: "title",
            header: "事项",
            width: 176,
            cell: (row) => (
              <span>
                <Button
                  variant="ghost"
                  onDoubleClick={(event) => event.stopPropagation()}
                  onClick={() => openLinkedRecord(row.record.id)}
                >
                  {row.title}
                </Button>
                {row.offset ? " · 已平账" : ""}
                {row.legacyOffset ? " · 历史平账标记" : ""}
              </span>
            ),
          },
          { id: "date", header: "业务日", width: 112, format: "nowrap", cell: (row) => row.businessDate },
          { id: "type", header: "类型", width: 80, format: "nowrap", cell: ({ record }) => recordKinds[record.type] },
          {
            id: "account",
            header: "资金账户",
            width: 124,
            cell: ({ record }) => {
              const name = (id: string) => accounts.find((row) => row.id === id)?.name ?? "原账户已缺失";
              return record.type === "transfer"
                ? name(record.fromAccountId) + " → " + name(record.toAccountId)
                : name(record.accountId);
            },
          },
          {
            id: "amount",
            header: "金额",
            width: 160,
            compact: true,
            format: "amount",
            cell: ({ record }) => <RecordAmount record={record} />,
          },
        ]}
        rowActionsWidth={114}
        rowActions={rowActions}
      />
      {data && !error ? (
        <div className="hu-toolbar" aria-label="分页">
          <Button disabled={updating || page <= 1} onClick={() => setPage(page - 1)}>
            上一页
          </Button>
          <span>第 {page} 页</span>
          <Button disabled={updating || page * pageSize >= data.total} onClick={() => setPage(page + 1)}>
            下一页
          </Button>
        </div>
      ) : null}
    </section>
  );
}
