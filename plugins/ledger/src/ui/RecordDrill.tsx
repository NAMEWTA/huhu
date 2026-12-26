import { Dialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useCapability } from "@huhu/workbench";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Book } from "../shared/books.js";
import type { RecordFilters, RecordsPage } from "../shared/entries.js";
import { RecordAmount } from "./presentation.js";
import { ReportTable } from "./LedgerChart.js";
type Drill = { title: string; filters: RecordFilters };
function RecordDrill({ book, controller }: { book: Book; controller: Ref<(drill: Drill) => void> }) {
  const [drill, setDrill] = useState<Drill | null>(null);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  useImperativeHandle(
    controller,
    () => (next: Drill) => {
      setDrill(next);
      setPage(1);
      setOpen(true);
    },
    [],
  );
  const data = useCapability<RecordsPage>(
    "ledger.records.list",
    { bookId: book.id, filters: drill?.filters, page },
    { enabled: open },
  );
  return (
    <Dialog
      open={open}
      title={drill?.title ?? "流水明细"}
      wide
      onClose={() => setOpen(false)}
      onClosed={() => setDrill(null)}
    >
      {data.isPending ? <p role="status">正在读取明细…</p> : null}
      {data.error ? <p role="alert">{data.error.message}</p> : null}
      {data.data && drill ? (
        <>
          <p role="status">{data.data.total} 笔</p>
          <ReportTable title={drill.title}>
            <thead>
              <tr>
                <th scope="col">业务日期</th>
                <th scope="col">事项</th>
                <th scope="col">金额</th>
              </tr>
            </thead>
            <tbody>
              {data.data.rows.map(({ businessDate, title, record }) => (
                <tr key={record.id} data-row-key={record.id}>
                  <td>{businessDate}</td>
                  <th scope="row">{title}</th>
                  <td className="ledger-amount">
                    <RecordAmount record={record} />
                  </td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
          {data.data.total > data.data.pageSize ? (
            <nav className="hu-toolbar" aria-label="流水明细分页">
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                上一页
              </Button>
              <Button disabled={page * data.data.pageSize >= data.data.total} onClick={() => setPage(page + 1)}>
                下一页
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </Dialog>
  );
}

export function useRecordDrill(book: Book) {
  const controller = useRef<((drill: Drill) => void) | null>(null);
  return {
    showDrill: (drill: Drill) => controller.current?.(drill),
    drillDialog: <RecordDrill book={book} controller={controller} />,
  };
}
