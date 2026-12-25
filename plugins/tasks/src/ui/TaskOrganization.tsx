import {
  TaskEarlyCompletionDisclosure,
  type TaskBatchResult,
  type TaskDeletionResult,
  type TaskDto,
  type TaskFolderCopyResult,
  type TaskFolderDeletePreviewResult,
  type TaskFolderTree,
  type TaskStatus,
} from "@huhu/contracts";
import { Banner, Button, Dialog, Field, IconButton, Select } from "@huhu/ui";
import { CapabilityError, createRequestId, useCapability, useEngine } from "@huhu/workbench";
import { SquareCheck } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { readableReason } from "./format.js";
import { FolderOptions } from "./TaskFolderEditor.js";

type Folder = TaskFolderTree["folders"][number];
export type TaskDeleteReceipt = z.infer<typeof TaskDeletionResult>;
export type TaskCopyReceipt = z.infer<typeof TaskFolderCopyResult>;
type TaskCopyResult = { kind: "copy-result"; receipt: TaskCopyReceipt };
type DeletionResult = { kind: "receipt"; receipt: TaskDeleteReceipt };
export type OrganizationOutcome = string | TaskCopyResult | DeletionResult;
type Preview = z.infer<typeof TaskFolderDeletePreviewResult>;
type StatusCommand = { kind: "status"; tasks: readonly TaskDto[]; status: TaskStatus };
export type TaskOperation =
  | StatusCommand
  | { kind: "chain" | "move" | "batch-delete"; tasks: readonly TaskDto[] }
  | { kind: "copy"; folder: Folder; treeVersion: TaskFolderTree["treeVersion"] }
  | { kind: "folder-delete"; folder: Folder; preview?: Preview }
  | TaskCopyResult
  | DeletionResult;

export interface TaskSelection {
  selected: ReadonlySet<string>;
  eligible: ReadonlySet<string>;
  toggle(task: TaskDto): void;
}

export function canOrganize(task: TaskDto) {
  return !task.readOnly && !task.recoveryProblem;
}

const versions = (tasks: readonly TaskDto[]) => tasks.map(({ id, version }) => ({ id, expectedVersion: version }));
const resumable = (receipt: TaskDeleteReceipt) =>
  Boolean(receipt.folderConflictReason) ||
  receipt.state === "needs_attention" ||
  receipt.items.some(({ result }) => ["confirm-permanent", "pending", "uncertain"].includes(result.status));

export function TaskDeletionRecovery({
  records,
  writable,
  onOpen,
}: {
  records: readonly TaskDeleteReceipt[];
  writable: boolean;
  onOpen(receipt: TaskDeleteReceipt): void;
}) {
  const pending = records.filter(resumable);
  if (!pending.length) return null;
  return (
    <Banner tone="warning">
      <div className="tasks-organization-bar" data-testid="task-deletion-recovery">
        <span>
          有 {pending.length} 个删除操作待恢复。
          {pending.some(({ state }) => state === "needs_attention")
            ? "待核实操作的相关任务受恢复保护，暂停自动派发。"
            : ""}
        </span>
        {pending.map((receipt, index) => (
          <Button
            key={receipt.operationId}
            disabled={!writable}
            data-operation-id={receipt.operationId}
            onClick={() => onOpen(receipt)}
          >
            {pending.length === 1 ? "继续恢复" : `继续恢复第 ${index + 1} 项`}
          </Button>
        ))}
      </div>
    </Banner>
  );
}

export function BatchHeader({
  active,
  disabled,
  visible,
  picked,
  onToggle,
  onSelectAll,
}: {
  active: boolean;
  disabled: boolean;
  visible: readonly TaskDto[];
  picked: readonly TaskDto[];
  onToggle(): void;
  onSelectAll(): void;
}) {
  if (!active) return <IconButton icon={SquareCheck} label="批量选择" disabled={disabled} onClick={onToggle} />;
  const all = visible.length > 0 && picked.length === visible.length;
  return (
    <>
      <span role="status">已选 {picked.length} 项</span>
      <Button
        controlSize="compact"
        variant="ghost"
        disabled={!visible.length}
        aria-pressed={all}
        aria-label={all ? "全不选" : "全选"}
        onClick={onSelectAll}
      >
        {all ? "全不选" : "全选"}
      </Button>
      <Button controlSize="compact" variant="ghost" onClick={onToggle}>
        退出
      </Button>
    </>
  );
}

export function BatchToolbar({
  tasks,
  completed,
  disabled,
  onAction,
}: {
  tasks: readonly TaskDto[];
  completed: boolean;
  disabled: boolean;
  onAction(operation: TaskOperation): void;
}) {
  const empty = !tasks.length || disabled;
  const hasOpen = tasks.some((task) => task.status === "open");
  const hasCompleted = tasks.some((task) => task.status === "completed");
  return (
    <div className="tasks-organization-bar" role="group" aria-label="批量操作">
      {!completed && (hasOpen || !tasks.length) ? (
        <Button
          controlSize="compact"
          variant="ghost"
          disabled={empty}
          onClick={() => onAction({ kind: "status", tasks, status: "completed" })}
        >
          完成
        </Button>
      ) : null}
      {completed || hasCompleted ? (
        <Button
          controlSize="compact"
          variant="ghost"
          disabled={empty || !hasCompleted}
          onClick={() => onAction({ kind: "status", tasks, status: "open" })}
        >
          重开
        </Button>
      ) : null}
      {!completed ? (
        <>
          <Button
            controlSize="compact"
            variant="ghost"
            disabled={empty || tasks.length < 2}
            onClick={() => onAction({ kind: "chain", tasks })}
          >
            按顺序串联
          </Button>
          <Button
            controlSize="compact"
            variant="ghost"
            disabled={empty}
            onClick={() => onAction({ kind: "move", tasks })}
          >
            移动
          </Button>
        </>
      ) : null}
      <Button
        controlSize="compact"
        variant="danger"
        disabled={empty}
        onClick={() => onAction({ kind: "batch-delete", tasks })}
      >
        删除
      </Button>
    </div>
  );
}

const titleFor = {
  chain: "按可见顺序串联任务",
  move: "批量移动任务",
  "batch-delete": "批量删除任务",
  copy: "复制分类",
  "folder-delete": "删除分类",
  receipt: "删除结果",
  "copy-result": "分类已复制",
} as const;

const Waiting = z.array(TaskEarlyCompletionDisclosure);
const waitingFor = ({ tasks, status }: StatusCommand): z.infer<typeof Waiting> =>
  status === "completed"
    ? tasks
        .filter((task) => task.status === "open" && task.waitingReasons.length)
        .map(({ id, waitingReasons }) => ({ id, reasons: waitingReasons }))
    : [];

export function TaskOrganizationDialog({
  operation,
  open,
  folders,
  tasks,
  writable,
  onClose,
  onClosed,
  onChanged,
  onRepreview,
  onRefresh,
  resolveReturnFocus,
}: {
  operation: TaskOperation;
  open: boolean;
  folders: readonly Folder[];
  tasks: readonly TaskDto[];
  writable: boolean;
  onClose(): void;
  onClosed(): void;
  onChanged(result: OrganizationOutcome): void;
  onRepreview(operation: Extract<TaskOperation, { kind: "folder-delete" }>): void;
  onRefresh(): void;
  resolveReturnFocus?: (() => HTMLElement | null) | undefined;
}) {
  const engine = useEngine();
  const preview = useCapability<Preview>(
    "tasks.folders.deletePreview",
    operation.kind === "folder-delete" ? { folderId: operation.folder.id } : {},
    { enabled: operation.kind === "folder-delete" },
  );
  const [deletePreview, setDeletePreview] = useState<Preview | null>(() =>
    operation.kind === "folder-delete" ? (operation.preview ?? preview.data ?? null) : null,
  );
  // Only committed input may become the reviewed deletion plan. A later query
  // refresh must never silently replace the snapshot already shown to the user.
  const incomingPreview = open && operation.kind === "folder-delete" && !deletePreview ? preview.data : undefined;
  useLayoutEffect(() => {
    if (incomingPreview) setDeletePreview((reviewed) => reviewed ?? incomingPreview);
  }, [incomingPreview]);
  const [destination, setDestination] = useState<string | null>(
    operation.kind === "copy"
      ? operation.folder.parentId
      : operation.kind === "move"
        ? (operation.tasks[0]?.folderId ?? null)
        : null,
  );
  const [name, setName] = useState("");
  const [waiting, setWaiting] = useState(() => (operation.kind === "status" ? waitingFor(operation) : []));
  const [verified, setVerified] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [reviewed, setReviewed] = useState<readonly TaskDto[] | null>(null);
  const [permanent, setPermanent] = useState(false);
  const intent = useRef<{ signature: string; key: string } | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const refocusCancel = useRef(false);
  useLayoutEffect(() => {
    if (!busy && refocusCancel.current) {
      refocusCancel.current = false;
      cancel.current?.focus();
    }
  }, [busy]);
  const formId = useId();
  const destinationId = useId();
  const nameId = useId();
  const titleOf = (id: string) => tasks.find((task) => task.id === id)?.title ?? id;
  const title =
    operation.kind === "status"
      ? operation.status === "open"
        ? "批量重开任务"
        : waiting.length
          ? "提前完成任务"
          : "批量完成任务"
      : titleFor[operation.kind];
  const receipt = operation.kind === "receipt" ? operation.receipt : null;
  const selected = reviewed ?? ("tasks" in operation ? operation.tasks : []);
  const copy = operation.kind === "copy-result" ? operation.receipt : null;
  const plan = deletePreview;
  const folderToPreview = receipt?.folderConflictReason ? folders.find(({ id }) => id === receipt.folderId) : undefined;
  const version = selected[0]?.graphVersion;
  const permanentItems =
    receipt?.items.flatMap(({ id, result }) =>
      result.status === "confirm-permanent"
        ? [{ id, confirmation: { revision: result.revision, token: result.token } }]
        : [],
    ) ?? [];
  const canResume =
    receipt &&
    (receipt.state === "needs_attention" ||
      receipt.items.some(({ result }) => result.status === "pending" || result.status === "uncertain"));
  const showConfirm = !copy && (!receipt || permanent || canResume);
  const readError = operation.kind === "folder-delete" && !plan ? preview.error?.message : undefined;
  const ready =
    open &&
    !stale &&
    writable &&
    (!("tasks" in operation) || selected.length > 0) &&
    (operation.kind !== "folder-delete" || Boolean(plan)) &&
    ((operation.kind !== "chain" && operation.kind !== "batch-delete") || Boolean(version)) &&
    (operation.kind !== "chain" || selected.length >= 2);

  async function write<T>(capability: string, input: unknown) {
    const signature = JSON.stringify([capability, input]);
    if (intent.current?.signature !== signature) intent.current = { signature, key: createRequestId() };
    return engine.call<T>(capability, input, { write: true, intentKey: intent.current.key });
  }

  async function submit() {
    if (!showConfirm || writing.current || !ready) return;
    if (receipt && !permanent && !canResume) return;
    writing.current = true;
    setError("");
    setBusy(true);
    try {
      if (operation.kind === "copy") {
        const result = await write<z.infer<typeof TaskFolderCopyResult>>("tasks.folders.copy", {
          folderId: operation.folder.id,
          parentId: destination,
          ...(name.trim() && { name: name.trim() }),
          expectedTreeVersion: operation.treeVersion,
        });
        onChanged({ kind: "copy-result", receipt: result });
      } else if (operation.kind === "folder-delete" && plan) {
        onChanged({
          kind: "receipt",
          receipt: await write<TaskDeleteReceipt>("tasks.folders.delete", {
            folderId: operation.folder.id,
            expectedTreeVersion: plan.treeVersion,
            expectedGraphVersion: plan.graphVersion,
            tasks: plan.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion })),
          }),
        });
      } else if (operation.kind === "batch-delete") {
        onChanged({
          kind: "receipt",
          receipt: await write<TaskDeleteReceipt>("tasks.batch.delete", {
            tasks: versions(selected),
            expectedGraphVersion: version,
          }),
        });
      } else if (receipt) {
        onChanged({
          kind: "receipt",
          receipt: await write<TaskDeleteReceipt>("tasks.deletions.resume", {
            operationId: receipt.operationId,
            ...(permanent && { confirmations: permanentItems }),
            ...(verified.length && { verifiedRemovedIds: verified }),
          }),
        });
      } else if (operation.kind === "status" || operation.kind === "move" || operation.kind === "chain") {
        const base = { tasks: versions(selected) };
        const result =
          operation.kind === "status"
            ? await write<z.infer<typeof TaskBatchResult>>("tasks.batch.setStatus", {
                ...base,
                status: operation.status,
                ...(waiting.length > 0 && { confirmedEarlyTasks: waiting }),
              })
            : operation.kind === "move"
              ? await write<z.infer<typeof TaskBatchResult>>("tasks.batch.move", { ...base, folderId: destination })
              : await write<z.infer<typeof TaskBatchResult>>("tasks.batch.chain", {
                  ...base,
                  expectedGraphVersion: version,
                });
        onChanged(`已更新 ${result.changedIds.length} 项待办。`);
      }
    } catch (cause) {
      const details = cause instanceof CapabilityError ? cause.details : undefined;
      const updatedWaiting =
        details?.["reason"] === "early_completion_required" ? Waiting.safeParse(details["waiting"]) : undefined;
      if (updatedWaiting?.success) {
        setWaiting(updatedWaiting.data);
        setError("等待任务已变化，请核对更新后的原因并重新确认。");
        refocusCancel.current = true;
      } else if (
        cause instanceof CapabilityError &&
        (cause.code === "VERSION_CONFLICT" || cause.code === "NOT_FOUND")
      ) {
        setStale(true);
        const id = details?.["taskId"];
        const affected =
          typeof id === "string"
            ? titleOf(id)
            : "folder" in operation
              ? operation.folder.name
              : selected.map((task) => task.title).join("、");
        setError(
          `${cause.message}${affected ? `。涉及：${affected}` : ""}。${operation.kind === "folder-delete" ? "请重新预览后确认删除。" : "tasks" in operation ? "请读取最新任务后重新确认。" : "请关闭后重新选择。"}`,
        );
      } else if (Array.isArray(details?.["cycle"])) {
        setError(`任务依赖不能成环：${(details["cycle"] as string[]).map(titleOf).join(" → ")}`);
      } else {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
      onRefresh();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  async function reviewLatestTasks() {
    if (!open || !writable || !stale || writing.current || !("tasks" in operation)) return;
    writing.current = true;
    setBusy(true);
    try {
      const latest = new Map(
        (await engine.call<TaskDto[]>("tasks.list", { category: "all" })).map((task) => [task.id, task]),
      );
      const current = selected.flatMap(({ id }) => {
        const task = latest.get(id);
        return task && canOrganize(task) && (operation.kind !== "status" || task.status !== operation.status)
          ? [task]
          : [];
      });
      setReviewed(current);
      if (operation.kind === "status") setWaiting(waitingFor({ ...operation, tasks: current }));
      setStale(false);
      setError(
        current.length < (operation.kind === "chain" ? 2 : 1)
          ? "所选任务已不足以继续此操作。"
          : current.length < selected.length
            ? "已移除不可操作的任务，请确认其余任务。"
            : "",
      );
      refocusCancel.current = true;
      intent.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  async function repreview(folder: Folder) {
    if (!open || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      const snapshot = await engine.call<Preview>("tasks.folders.deletePreview", { folderId: folder.id });
      if (operation.kind === "folder-delete") {
        setDeletePreview(snapshot);
        setStale(false);
        refocusCancel.current = true;
      } else {
        onRepreview({ kind: "folder-delete", folder, preview: snapshot });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClosed={onClosed}
      resolveReturnFocus={resolveReturnFocus}
      title={permanent ? "确认永久删除" : title}
      {...("folder" in operation && { description: operation.folder.path.join(" / ") })}
      busy={busy}
      error={error || readError}
      initialFocusRef={cancel}
      onClose={onClose}
      testId={receipt ? "task-delete-receipt" : copy ? "task-copy-receipt" : `task-${operation.kind}-dialog`}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={onClose}>
            {showConfirm || permanentItems.length ? "取消" : "关闭"}
          </Button>
          {!permanent && permanentItems.length ? (
            <Button
              disabled={!ready || busy}
              variant="danger"
              onClick={() => {
                setPermanent(true);
                cancel.current?.focus();
              }}
            >
              确认永久删除…
            </Button>
          ) : null}
          {folderToPreview || (stale && operation.kind === "folder-delete") ? (
            <Button
              disabled={busy || !writable}
              onClick={() => {
                const folder = folderToPreview ?? (operation.kind === "folder-delete" ? operation.folder : undefined);
                if (folder) void repreview(folder);
              }}
            >
              重新预览删除
            </Button>
          ) : null}
          {stale && "tasks" in operation ? (
            <Button disabled={busy || !writable} onClick={() => void reviewLatestTasks()}>
              按最新列表继续
            </Button>
          ) : null}
          {showConfirm ? (
            <Button
              type="submit"
              form={formId}
              disabled={!ready || busy}
              variant={permanent || operation.kind.endsWith("delete") ? "danger" : "primary"}
            >
              {permanent ? "永久删除" : receipt ? "继续原删除" : operation.kind === "copy" ? "复制" : "确认"}
            </Button>
          ) : null}
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {operation.kind === "copy" || operation.kind === "move" ? (
          <Field label="目标分类" htmlFor={destinationId}>
            <Select
              id={destinationId}
              value={destination ?? ""}
              disabled={busy}
              onChange={(event) => setDestination(event.currentTarget.value || null)}
            >
              <FolderOptions folders={folders} />
            </Select>
          </Field>
        ) : null}
        {operation.kind === "copy" ? (
          <Field label="副本名称" htmlFor={nameId}>
            <input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              placeholder="自动生成副本名称"
              disabled={busy}
            />
          </Field>
        ) : null}
        {copy ? (
          <p data-folder-id={copy.folderId}>
            已复制「{copy.name}」，共 {copy.folderCount} 个分类和 {copy.taskCount} 项待办。
          </p>
        ) : null}
        {operation.kind === "folder-delete" ? (
          plan ? (
            <p>
              涉及 {plan.folderCount} 个分类、{plan.taskCount} 项待办、{plan.crossingEdgeCount} 条跨界关系。
            </p>
          ) : readError ? (
            <Button onClick={() => void preview.refetch()}>重新读取删除预览</Button>
          ) : (
            <p role="status">正在读取删除预览…</p>
          )
        ) : null}
        {operation.kind === "folder-delete" || operation.kind === "batch-delete" ? (
          <p>系统会逐项尝试移入回收站。拒收的待办须再次确认才能永久删除。</p>
        ) : null}
        {selected.length ? (
          <p>{selected.map((task) => task.title).join(operation.kind === "chain" ? " → " : "、")}</p>
        ) : null}
        {waiting.length ? (
          <ul>
            {waiting.map(({ id, reasons }) => (
              <li key={id}>
                {titleOf(id)}：{reasons.map(readableReason).join("、")}
              </li>
            ))}
          </ul>
        ) : null}
        {receipt ? (
          <div data-operation-id={receipt.operationId}>
            <p>已移除 {receipt.foldersRemoved.length} 个分类。</p>
            {receipt.state === "needs_attention" ? <p>删除结果待核实，相关任务处于恢复保护，暂停自动派发。</p> : null}
            {receipt.folderConflictReason ? <p role="alert">{receipt.folderConflictReason}</p> : null}
            {receipt.recoveryProblem ? <p role="alert">{receipt.recoveryProblem}</p> : null}
            {permanent ? <p>以下回收站拒收的任务将永久删除。此操作无法撤销。</p> : null}
            <ul>
              {receipt.items.map(({ id, result }) => (
                <li key={id} data-deletion-status={result.status}>
                  <span>{result.path}：</span>
                  {result.status === "removed"
                    ? result.disposition === "trash"
                      ? "已移入回收站"
                      : result.disposition === "verified"
                        ? "已核实移除"
                        : "已永久删除"
                    : result.status === "confirm-permanent"
                      ? "回收站拒收，等待永久删除确认"
                      : result.status === "conflict"
                        ? `未处理，发生冲突（${result.reason}）`
                        : result.reason}
                  {result.status === "uncertain" && !permanent ? (
                    <label>
                      <input
                        type="checkbox"
                        checked={verified.includes(id)}
                        disabled={busy}
                        onChange={(event) =>
                          setVerified(
                            event.currentTarget.checked ? [...verified, id] : verified.filter((entry) => entry !== id),
                          )
                        }
                      />
                      我已在系统中核实此任务文件确实移除
                    </label>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}
