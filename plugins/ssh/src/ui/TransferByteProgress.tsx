import type { TransferJob } from "../shared/transfers.js";
import { formatSshByteRate, formatSshBytes } from "./transfer-bytes.js";
import "./transfer-center-progress.css";

const DOTS = 32;
// A static matrix tick, only after the engine verified and published a file.
// No animation clock can convert byte progress into success.
const CHECK = ["......#", ".....#.", "#...#..", ".#.#...", "..#...."].join("");

export function transferCompletionInconsistent(job: TransferJob): boolean {
  return (
    job.state === "completed" &&
    !!(job.recovery || (!job.directory && job.total !== null && (!validBytes(job.total) || job.bytes !== job.total)))
  );
}
const validBytes = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;

function estimateRemaining(total: number, bytes: number, rate: number): string | undefined {
  if (!Number.isFinite(rate) || rate <= 0 || bytes >= total) return undefined;
  const seconds = Math.ceil((total - bytes) / rate);
  if (!Number.isSafeInteger(seconds) || seconds < 1) return undefined;
  if (seconds < 60) return `约 ${seconds} 秒`;
  if (seconds < 3600) return `约 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  return `约 ${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分`;
}

interface BytePresentation {
  summary: string;
  exact: string;
  range: { bytes: number; total: number; percent: number; filled: number } | null;
  rate?: string;
  eta?: string;
  note?: string;
  confirmed: boolean;
}

/** The reported bytes are the original engine meter's processed-file bytes:
 * a checked prefix may be copied from the previous target, so this is not a
 * claimed network-only count or a guessed resumable offset. */
export function describeTransferBytes(job: TransferJob): BytePresentation {
  const { bytes, total, state } = job;
  const inconsistent = transferCompletionInconsistent(job);
  if (job.directory) {
    const summary = "目录任务 · 无单文件字节进度";
    return { summary, exact: summary, range: null, confirmed: false };
  }
  if (!validBytes(bytes) || (total !== null && (!validBytes(total) || bytes > total)) || inconsistent) {
    const summary = inconsistent ? "完成记录待核对" : "字节记录待核对";
    return { summary, exact: summary, range: null, confirmed: false };
  }
  const rate =
    state === "running" && Number.isFinite(job.bytesPerSecond) && job.bytesPerSecond >= 0
      ? formatSshByteRate(job.bytesPerSecond)
      : undefined;
  if (total === null) {
    return {
      summary: `${formatSshBytes(bytes)} · 总量未知`,
      exact: `${bytes} B，总量未知`,
      range: null,
      ...(rate !== undefined && { rate }),
      confirmed: false,
    };
  }
  if (total === 0) {
    return { summary: "空文件 · 0 B", exact: "0 B / 0 B", range: null, confirmed: false };
  }
  const observed =
    state === "running" || (bytes > 0 && state !== "queued" && state !== "checking" && state !== "waiting");
  const confirmed = state === "completed" && bytes === total && !job.recovery;
  const percent = bytes === total ? 100 : Math.floor((bytes / total) * 100);
  const filled = bytes === total ? DOTS : Math.floor((bytes / total) * DOTS);
  const eta = rate === undefined || bytes === 0 ? undefined : estimateRemaining(total, bytes, job.bytesPerSecond);
  const note = confirmed
    ? "已校验并提交"
    : bytes === total
      ? state === "failed"
        ? "字节已处理；任务失败"
        : state === "cancelled"
          ? "字节已处理；已取消"
          : state === "skipped"
            ? "字节已处理；已跳过"
            : "字节已处理，未确认提交"
      : undefined;
  return {
    summary: `${formatSshBytes(bytes)} / ${formatSshBytes(total)}`,
    exact: `${bytes} B / ${total} B`,
    range: observed ? { bytes, total, percent, filled } : null,
    ...(rate !== undefined && { rate }),
    ...(eta !== undefined && { eta }),
    ...(note !== undefined && { note }),
    confirmed,
  };
}

export function TransferByteProgress({ job, label }: { job: TransferJob; label: string }) {
  const value = describeTransferBytes(job);
  const range = value.range;
  return (
    <div
      className="ssh-transfer-meter ssh-transfer-byte-meter"
      data-state={job.state}
      data-testid="ssh-transfer-byte-progress"
    >
      <small title={value.exact}>{value.summary}</small>
      {range && (
        <>
          <progress
            className="ssh-transfer-native-progress"
            aria-label={label + " 的文件字节进度"}
            aria-valuetext={value.exact + `，${range.percent}% 已处理` + (value.note ? "；" + value.note : "")}
            max={range.total}
            value={range.bytes}
          />
          {value.confirmed ? (
            <div aria-hidden="true" className="ssh-transfer-matrix-check" data-testid="ssh-transfer-matrix-check">
              {Array.from(CHECK, (cell, index) => (
                <span key={index} data-marked={cell === "#" ? "" : undefined} />
              ))}
            </div>
          ) : (
            <div aria-hidden="true" className="ssh-transfer-dot-matrix" data-testid="ssh-transfer-dot-progress">
              {Array.from({ length: DOTS }, (_, index) => (
                <span key={index} data-filled={index < range.filled ? "" : undefined} />
              ))}
            </div>
          )}
          <small>{range.percent}% 字节</small>
        </>
      )}
      {value.note && <small>{value.note}</small>}
    </div>
  );
}
