import { type DialogPresentation, Banner, Dialog } from "@huhu/ui";
import { Button, Disclosure } from "@huhu/ui/controls";
import { useCapability } from "@huhu/workbench";
import type { RecurringPeriod, RecurringPreview } from "../shared/recurring.js";
export function PeriodReceipts({
  periods,
  busy,
  onRetry,
}: {
  periods: RecurringPeriod[];
  busy: boolean;
  onRetry: ((id: string) => void) | undefined;
}) {
  const failed = periods.filter((period) => period.state === "failed");
  const generated = periods.filter((period) => period.state === "generated");
  return (
    <>
      {failed.map((period) => (
        <Banner
          key={period.periodId}
          tone="danger"
          action={
            onRetry && (
              <Button disabled={busy} onClick={() => onRetry(period.periodId)}>
                重试原期次
              </Button>
            )
          }
        >
          <time dateTime={period.date}>{period.date}</time> · {period.error || "期次生成失败"}
        </Banner>
      ))}
      {generated.length > 0 && (
        <Disclosure label="期次与回执" count={generated.length}>
          <ul>
            {generated.map((period) => (
              <li key={period.periodId}>
                <time dateTime={period.date}>{period.date}</time> · 已生成{" "}
                {period.recordId && <code>{period.recordId}</code>}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </>
  );
}

export function Preview({
  presentation,
  bookId,
  ruleId,
  close,
}: { bookId: string; ruleId: string; close(): void } & { presentation?: DialogPresentation }) {
  const preview = useCapability<RecurringPreview>("ledger.recurring.preview", { bookId, ruleId });
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="预览固定收支补期"
      onClose={close}
      error={preview.error?.message}
    >
      {preview.isPending ? <p role="status">正在读取原期次…</p> : null}
      {preview.data ? (
        <>
          <p>{preview.data.nextDate ? `下一业务日 ${preview.data.nextDate}` : "暂无下一期"}</p>
          {preview.data.pending.length ? (
            <ul>
              {preview.data.pending.map(({ periodId, date }) => (
                <li key={periodId}>{date} · 等待统一计划处理</li>
              ))}
            </ul>
          ) : (
            <p>没有待补期次。</p>
          )}
          {preview.data.truncated ? <p>仍有较早期次等待补齐。</p> : null}
        </>
      ) : null}
    </Dialog>
  );
}
