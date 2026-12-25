import { DialogPresence, Button, Dialog, EmptyState } from "@huhu/ui";
import { SwipeCategoryBar } from "@huhu/ui/swipe-categories";
import { Download, Upload } from "lucide-react";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useRef, useState } from "react";
import { FloatingMenu, type MenuEntry } from "./FloatingMenu.js";
import type { TransferJob, TransferLocation, TransferOrigin, TransferQueue } from "../shared/transfers.js";

const labels: Record<TransferJob["state"], string> = {
  queued: "排队中",
  checking: "核对文件",
  waiting: "等待处理同名文件",
  running: "传输中",
  paused: "已暂停",
  committing: "校验完成，提交目标",
  uncertain: "提交结果待核实",
  cancelling: "正在取消",
  completed: "已完成",
  failed: "传输失败",
  cancelled: "已取消",
  skipped: "已跳过",
};
const describe = (entry: TransferOrigin) =>
  entry.kind === "remote"
    ? `${entry.session.name} · ${entry.session.user}@${entry.session.host}:${entry.session.port}`
    : "服务端本地";
const leaf = (entry: TransferOrigin) => entry.path.split(/[\\/]/).at(-1);
const batchLabels = { active: "处理中", completed: "全部完成", partial: "部分完成", failed: "未完成" };

const filters = {
  all: { label: "全部", states: [] as TransferJob["state"][] },
  active: {
    label: "进行中",
    states: [
      "queued",
      "checking",
      "waiting",
      "running",
      "paused",
      "committing",
      "uncertain",
      "cancelling",
    ] as TransferJob["state"][],
  },
  done: { label: "已完成", states: ["completed", "skipped"] as TransferJob["state"][] },
  failed: { label: "失败", states: ["failed", "cancelled"] as TransferJob["state"][] },
};
type Filter = keyof typeof filters;
const cancellable: readonly TransferJob["state"][] = ["queued", "checking", "waiting", "running", "paused"];
const ended: readonly TransferJob["state"][] = ["completed", "failed", "cancelled", "skipped"];

export function TransferCenter({ onOrigin }: { onOrigin: (session: TransferLocation) => void }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const queue = useCapability<TransferQueue>("ssh.transfers.list");
  const [selection, select] = useState<TransferJob>();
  const [detail, setDetail] = useState<TransferJob>();
  const [filter, setFilter] = useState<Filter>("all");
  const keepOriginal = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.transfers.list"] });
  }, [qc, engine.vaultId]);
  useEngineEvents((event) => {
    if (
      event.type === "ssh.connectionChanged" ||
      (event.type === "entity.changed" && "kind" in event.payload && event.payload.kind === "ssh-transfer")
    ) {
      void qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.transfers.list"] });
    }
  });
  async function action(capability: string, args: object, onSuccess?: () => void) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await engine.call(capability, args, { write: true });
      await queue.refetch();
      onSuccess?.();
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }
  async function returnOrigin(transferId: string) {
    setError("");
    try {
      onOrigin(await engine.call<TransferLocation>("ssh.transfers.origin", { transferId }, { write: true }));
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  }
  /** 行末唯一主操作：按状态给出下一步，其余动作进入溢出菜单。 */
  function primary(job: TransferJob, external: boolean) {
    if (external) return undefined;
    if (job.state === "waiting") {
      return {
        label: "处理冲突",
        run: () => {
          select(job);
          setError("");
        },
      };
    }
    if (job.state === "queued" || job.state === "running")
      return { label: "暂停", run: () => void action("ssh.transfers.pause", { transferId: job.transferId }) };
    if (job.state === "paused")
      return { label: "继续", run: () => void action("ssh.transfers.resume", { transferId: job.transferId }) };
    if (job.state === "failed" && job.errorCode !== "VERSION_CONFLICT" && job.errorCode !== "SSH_DISCONNECTED")
      return { label: "重试原任务", run: () => void action("ssh.transfers.retry", { transferId: job.transferId }) };
    if (job.state === "uncertain")
      return { label: "重查提交结果", run: () => void action("ssh.transfers.recheck", { transferId: job.transferId }) };
    return undefined;
  }
  function menu(job: TransferJob, external: boolean): MenuEntry[] {
    return [
      { label: "传输详情", run: () => setDetail(job) },
      ...(external ? [] : [{ label: "返回原文件会话", run: () => void returnOrigin(job.transferId) }]),
      ...(cancellable.includes(job.state)
        ? ([
            "separator",
            {
              label: "取消传输",
              danger: true,
              disabled: saving,
              run: () => void action("ssh.transfers.cancel", { transferId: job.transferId }),
            },
          ] as MenuEntry[])
        : []),
    ];
  }
  function renderPanel(category: Filter) {
    const rows =
      queue.data?.jobs.filter(({ state }) => category === "all" || filters[category].states.includes(state)) ?? [];
    return (
      <div className="ssh-panel-stack">
        {queue.data?.jobs.length === 0 && <EmptyState title="暂无传输任务" />}
        {queue.data?.batches.map((batch) => {
          const children = rows.filter(({ batchId }) => batchId === batch.batchId);
          if (!children.length) return null;
          const completed =
            queue.data?.jobs.filter(({ batchId, state }) => batchId === batch.batchId && state === "completed")
              .length ?? 0;
          return (
            <section
              key={batch.batchId}
              className="ssh-transfer-batch"
              data-testid="ssh-transfer-batch"
              data-batch-id={batch.batchId}
              data-state={batch.state}
            >
              <h3>目录与文件批量传输</h3>
              <p className="muted">
                {describe(batch.source)} <code>{batch.source.path}</code> → {describe(batch.target)}{" "}
                <code>{batch.target.path}</code>
              </p>
              <p role="status">
                {batchLabels[batch.state]} · 已完成 {completed} / {batch.children.length} 项
              </p>
              <ul>
                {children.map((job) => (
                  <li key={job.transferId}>
                    <Button
                      variant="ghost"
                      onClick={(event) => {
                        const panel = event.currentTarget.closest('[role="tabpanel"]');
                        const targets = Array.from(panel?.querySelectorAll<HTMLElement>("[data-transfer-id]") ?? []);
                        targets.find((row) => row.dataset.transferId === job.transferId)?.focus();
                      }}
                    >
                      {leaf(job.source)} · {labels[job.state]}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {category !== "all" && !rows.length && !!queue.data?.jobs.length && <EmptyState title="没有匹配的传输任务" />}
        <ul className="ssh-rows" aria-label="传输任务">
          {rows.map((job) => {
            const external = job.source.kind === "remote" && job.source.session.source === "external";
            const main = primary(job, external);
            const download = job.target.kind === "local";
            const percent = job.total
              ? Math.min(100, Math.round((job.bytes / job.total) * 100))
              : job.state === "completed"
                ? 100
                : 0;
            return (
              <li
                key={job.transferId}
                tabIndex={-1}
                className="ssh-transfer"
                data-testid="ssh-transfer-row"
                data-transfer-id={job.transferId}
                data-batch-id={job.batchId}
                data-state={job.state}
              >
                <div className="ssh-transfer-info">
                  <span className="ssh-transfer-name">
                    {download ? <Download size={14} aria-hidden /> : <Upload size={14} aria-hidden />}
                    <strong title={`${leaf(job.source)} → ${leaf(job.target)}`}>
                      {job.directory ? "目录 · " : ""}
                      {external ? "外部工具 · " : ""}
                      {leaf(job.source)} → {leaf(job.target)}
                    </strong>
                  </span>
                  <small className="ssh-transfer-route">
                    从 {describe(job.source)} <bdi>{job.source.path}</bdi> 到 {describe(job.target)}{" "}
                    <bdi>{job.target.path}</bdi>
                  </small>
                  <span role="status" className="ssh-transfer-state" data-state={job.state}>
                    {labels[job.state]}
                    {job.state === "running" ? ` · ${Math.round(job.bytesPerSecond)} B/s` : ""}
                  </span>
                  {job.message && <span className="muted">{job.message}</span>}
                </div>
                {job.total !== null ? (
                  <div className="ssh-transfer-meter">
                    <progress
                      aria-label={`${leaf(job.source)} 的传输进度`}
                      max={job.total || 1}
                      value={job.total === 0 && job.state === "completed" ? 1 : job.bytes}
                    />
                    <small>{percent}%</small>
                  </div>
                ) : (
                  <span />
                )}
                {main ? (
                  <Button disabled={saving && main.label !== "处理冲突"} onClick={main.run}>
                    {main.label}
                  </Button>
                ) : (
                  <span />
                )}
                <FloatingMenu label={`操作 ${leaf(job.source)}`} entries={menu(job, external)} />
              </li>
            );
          })}
        </ul>
      </div>
    );
  }
  return (
    <section aria-label="传输中心" data-testid="ssh-transfer-center" className="ssh-panel-stack">
      <SwipeCategoryBar<Filter>
        label="传输状态"
        panelLayout="content"
        value={filter}
        categories={(Object.keys(filters) as Filter[]).map((value) => ({ value, label: filters[value].label }))}
        onChange={setFilter}
        renderPanel={renderPanel}
        toolbar={
          <div className="ssh-panel-stack">
            <header className="ssh-panel-head">
              {queue.data && (
                <p className="muted">
                  {queue.data.canQueue
                    ? `最多 ${queue.data.liveLimit} 个待办，并发 ${queue.data.parallel}`
                    : "队列已满，等待任务结束或取消后可继续加入"}
                </p>
              )}
              <Button
                variant="ghost"
                disabled={saving || !queue.data?.jobs.some(({ state }) => ended.includes(state))}
                onClick={() => void action("ssh.transfers.clearHistory", {})}
              >
                清理已结束记录
              </Button>
            </header>
            {!selection && !detail && (error || queue.error) && <p role="alert">{error || queue.error?.message}</p>}
          </div>
        }
      />
      <DialogPresence>
        {(presentation) =>
          detail && (
            <Dialog
              {...presentation}
              wide
              title={`传输详情 · ${leaf(detail.source)}`}
              onClose={() => setDetail(undefined)}
            >
              <dl className="ssh-key-details">
                <dt>来源</dt>
                <dd>
                  {describe(detail.source)} <code>{detail.source.path}</code>
                </dd>
                <dt>目标</dt>
                <dd>
                  {describe(detail.target)} <code>{detail.target.path}</code>
                </dd>
                <dt>状态</dt>
                <dd>{labels[detail.state]}</dd>
                <dt>进度</dt>
                <dd>{detail.total === null ? "大小未知" : `${detail.bytes} / ${detail.total} B`}</dd>
                {detail.message && (
                  <>
                    <dt>说明</dt>
                    <dd>{detail.message}</dd>
                  </>
                )}
                {detail.recovery && (
                  <>
                    <dt>暂存位置</dt>
                    <dd>
                      <code>{detail.recovery.stagingPath}</code>
                    </dd>
                    {detail.recovery.backupPath && (
                      <>
                        <dt>备份位置</dt>
                        <dd>
                          <code>{detail.recovery.backupPath}</code>
                        </dd>
                      </>
                    )}
                  </>
                )}
              </dl>
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          selection && (
            <Dialog
              {...presentation}
              title={selection.directory ? "已存在同名目录" : "已存在同名文件"}
              error={error}
              initialFocusRef={keepOriginal}
              onClose={() => {
                if (!saving) select(undefined);
              }}
              actions={
                <>
                  <Button
                    ref={keepOriginal}
                    disabled={saving}
                    onClick={() =>
                      void action("ssh.transfers.decide", { transferId: selection.transferId, choice: "reject" }, () =>
                        select(undefined),
                      )
                    }
                  >
                    {selection.directory ? "保留原目录" : "保留原文件"}
                  </Button>
                  <Button
                    disabled={saving}
                    onClick={() =>
                      void action("ssh.transfers.decide", { transferId: selection.transferId, choice: "skip" }, () =>
                        select(undefined),
                      )
                    }
                  >
                    跳过
                  </Button>
                  {selection.directory ? (
                    <Button
                      variant="primary"
                      disabled={saving}
                      onClick={() =>
                        void action("ssh.transfers.decide", { transferId: selection.transferId, choice: "merge" }, () =>
                          select(undefined),
                        )
                      }
                    >
                      合并此目录
                    </Button>
                  ) : (
                    <>
                      <Button
                        disabled={saving}
                        onClick={() =>
                          void action(
                            "ssh.transfers.decide",
                            { transferId: selection.transferId, choice: "keep-both" },
                            () => select(undefined),
                          )
                        }
                      >
                        保留两者
                      </Button>
                      <Button
                        disabled={saving}
                        onClick={() =>
                          void action(
                            "ssh.transfers.decide",
                            { transferId: selection.transferId, choice: "resume" },
                            () => select(undefined),
                          )
                        }
                      >
                        校验后续传
                      </Button>
                      <Button
                        variant="danger"
                        disabled={saving}
                        onClick={() =>
                          void action(
                            "ssh.transfers.decide",
                            { transferId: selection.transferId, choice: "replace" },
                            () => select(undefined),
                          )
                        }
                      >
                        确认覆盖
                      </Button>
                    </>
                  )}
                </>
              }
            >
              <p>
                {describe(selection.target)} <code>{selection.target.path}</code>
              </p>
              <p>
                {selection.directory
                  ? "仅合并此目录。内部同名目录及文件仍会分别确认。"
                  : "覆盖和续传都会重新核对目标。续传还会验证已有字节是源文件的完整前缀。"}
              </p>
            </Dialog>
          )
        }
      </DialogPresence>
    </section>
  );
}
