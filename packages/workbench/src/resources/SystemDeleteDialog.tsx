import type { SystemDeletionResult } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useEngine } from "../engine-client/react.js";

type Refusal = Extract<SystemDeletionResult, { status: "confirm-permanent" }>;
type Removal = Extract<SystemDeletionResult, { status: "removed" }>;

interface Entry {
  path: string;
  title?: string;
  input: Record<string, unknown>;
  refusal?: Refusal;
}

interface Props {
  capability: string;
  entries: readonly Entry[];
  onClose(): void;
  beforeDelete?(paths: string[]): Promise<boolean>;
  onRemoved?(result: Removal): void;
  /** Runs after each submission, including a refusal that opens the permanent confirmation. */
  onSettled?(): void;
  description?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  testId?: string;
  confirmTestId?: string;
}

export function SystemDeleteDialog({
  capability,
  entries,
  onClose,
  beforeDelete,
  onRemoved,
  onSettled,
  description,
  returnFocusRef,
  testId,
  confirmTestId,
}: Props) {
  const engine = useEngine();
  const [remaining, setRemaining] = useState(entries);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // 关闭先收起对话框（退出动画），动画结束后才通知调用方卸载；调用方的 onClose 契约不变。
  const [open, setOpen] = useState(true);
  const active = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const permanent = remaining.length > 0 && remaining.every((entry) => entry.refusal);
  useEffect(() => {
    if (permanent && !busy) cancel.current?.focus();
  }, [permanent, busy]);

  async function submit() {
    // 关闭已生效（退出动画中）时不再提交：取消之后的 Enter 不能发起删除。
    if (active.current || !open) return;
    active.current = true;
    setBusy(true);
    setError("");
    const pending: Entry[] = [];
    let index = 0;
    try {
      if (beforeDelete && !(await beforeDelete(remaining.map(({ path }) => path))))
        throw new Error("请先保存打开的文档");
      for (; index < remaining.length; index++) {
        const entry = remaining[index]!;
        if (entry.refusal && !permanent) {
          pending.push(entry);
          continue;
        }
        const confirmation = entry.refusal && { token: entry.refusal.token, revision: entry.refusal.revision };
        const result = await engine.call<SystemDeletionResult>(
          capability,
          { ...entry.input, ...(confirmation && { confirmation }) },
          { write: true },
        );
        if (result.status === "confirm-permanent") pending.push({ ...entry, refusal: result });
        else onRemoved?.(result);
      }
      setRemaining(pending);
      if (!pending.length) setOpen(false);
    } catch (error) {
      setRemaining([...pending, ...remaining.slice(index)]);
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      active.current = false;
      setBusy(false);
      onSettled?.();
    }
  }

  const cancelAction = (
    <Button key="cancel" ref={cancel} variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
      取消
    </Button>
  );
  const deleteAction = (
    <Button
      key="delete"
      variant="danger"
      onClick={() => void submit()}
      disabled={busy}
      loading={busy}
      data-testid={confirmTestId}
    >
      {permanent ? "永久删除" : "移到系统回收站"}
    </Button>
  );

  return (
    <Dialog
      open={open}
      compact
      busy={busy}
      onClosed={onClose}
      {...(testId && { testId })}
      title={permanent ? "永久删除？" : "移到系统回收站？"}
      error={error}
      initialFocusRef={cancel}
      {...(returnFocusRef && { returnFocusRef })}
      onClose={() => {
        if (!active.current) setOpen(false);
      }}
      actions={[cancelAction, deleteAction]}
    >
      {permanent && (
        <p role="alert" className="hu-field-error">
          回收站不可用。此操作无法撤销。
        </p>
      )}
      {!permanent && <p>{description ?? "确认后将所选对象移到系统回收站。"}</p>}
      <div className="shell-delete-targets" role="group" aria-label="删除对象">
        {remaining.map(({ title, path, refusal }) => (
          <div key={path}>
            <strong>{title || refusal?.path || path}</strong>
            {permanent && title ? <small>{refusal?.path ?? path}</small> : null}
          </div>
        ))}
      </div>
      {permanent && description && <p>{description}</p>}
    </Dialog>
  );
}
