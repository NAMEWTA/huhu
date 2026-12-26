import { PackageProgressSnapshotSchema, type PackageProgressSnapshot } from "@huhu/contracts";
import { useEffect, useState } from "react";
import type { EngineClient } from "../engine-client/client.js";
import "./package-transfer-progress.css";

type Engine = Pick<EngineClient, "call">;
export interface PackageTransferOperation {
  engine: Engine;
  operationId: string;
  kind: "export" | "import";
  signal: AbortSignal;
}
type Observed = { operation: PackageTransferOperation; value: PackageProgressSnapshot };

/** One bounded read at a time, and only while the user's own operation is
 * live. A lost read is an unknown display, never an inferred success. */
export function usePackageTransferProgress(
  engine: Engine,
  supported: boolean,
  operation: PackageTransferOperation | undefined,
): PackageProgressSnapshot | null {
  const [observed, setObserved] = useState<Observed>();
  useEffect(() => {
    if (!supported || !operation || operation.engine !== engine || operation.signal.aborted) return;
    const controller = new AbortController();
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latestSequence = 0;
    const alive = () => !disposed && !controller.signal.aborted && !operation.signal.aborted;
    const clear = () => setObserved((previous) => (previous?.operation === operation ? undefined : previous));
    const stop = () => {
      controller.abort();
      clearTimeout(timer);
      if (!disposed) clear();
    };
    const poll = async () => {
      if (!alive()) return;
      try {
        const result = await engine.call<unknown>(
          "vault.packageProgress",
          { operationId: operation.operationId },
          {
            signal: controller.signal,
          },
        );
        if (!alive()) return;
        const checked = PackageProgressSnapshotSchema.safeParse(result);
        if (
          !checked.success ||
          checked.data.operationId !== operation.operationId ||
          checked.data.kind !== operation.kind
        ) {
          clear();
        } else if (checked.data.sequence > latestSequence) {
          latestSequence = checked.data.sequence;
          setObserved({ operation, value: checked.data });
        }
      } catch {
        if (alive()) clear();
      } finally {
        if (alive()) timer = setTimeout(poll, 500);
      }
    };
    // Small packages may complete before the first poll; idle never requests.
    timer = setTimeout(poll, 300);
    operation.signal.addEventListener("abort", stop, { once: true });
    return () => {
      disposed = true;
      operation.signal.removeEventListener("abort", stop);
      stop();
    };
  }, [engine, supported, operation]);
  if (
    !supported ||
    !operation ||
    operation.engine !== engine ||
    operation.signal.aborted ||
    !observed ||
    observed.operation !== operation
  )
    return null;
  return observed.value;
}

function formatBytes(bytes: number): string {
  return bytes.toLocaleString("zh-CN") + " B";
}

/** Dot progress is only rendered for actual decoded bytes with a real total.
 * Compression/checksum totals are unknown; validation/publishing are not
 * transfer percentages. Static dots also honor system and user reduced motion. */
export function PackageTransferProgress({
  value,
  kind,
  waitingForUpload = false,
}: {
  value: PackageProgressSnapshot | null;
  kind: "export" | "import";
  waitingForUpload?: boolean;
}) {
  const status = value?.progress;
  if (!status)
    return (
      <p data-testid="package-progress-waiting" role="status" className="hu-hint-text">
        {waitingForUpload ? "等待本机上传和服务器解包，尚无实际字节回执。" : "正在准备数据包，等待实际字节回执。"}
      </p>
    );
  if (status.phase === "finalize")
    return (
      <p data-testid="package-progress-finalize" role="status" className="hu-hint-text">
        正在核对并发表数据包；尚未确认{kind === "export" ? "导出结果" : "恢复结果"}。
      </p>
    );
  const name =
    status.phase === "compress"
      ? "已压缩处理源文件字节"
      : status.phase === "unpack"
        ? "已解包核对内容字节"
        : "已读取用于摘要核对的压缩包字节";
  const hasTotal = status.totalBytes !== null;
  const known = hasTotal && status.totalBytes! > 0;
  const label =
    name +
    "：" +
    formatBytes(status.processedBytes) +
    (hasTotal ? " / " + formatBytes(status.totalBytes!) : "（总量未知）");
  return (
    <div className="shell-package-byte-progress" data-testid="package-byte-progress" data-phase={status.phase}>
      <p className="hu-hint-text">{label}</p>
      {known ? (
        <div
          role="progressbar"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={status.totalBytes!}
          aria-valuenow={status.processedBytes}
          data-testid="package-dot-progress"
          className="shell-package-progress-dots"
        >
          {Array.from({ length: 12 }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-filled={(index + 1) * status.totalBytes! <= status.processedBytes * 12 ? "" : undefined}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
