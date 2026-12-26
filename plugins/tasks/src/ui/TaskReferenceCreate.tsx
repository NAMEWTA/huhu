import { Button, ConfirmDialog } from "@huhu/ui";
import type { NoteReferenceCreateResult } from "@huhu/contracts";
import { useLayoutEffect, useRef, useState } from "react";

export interface TaskReferenceCreationPort {
  prepare(path: string, signal: AbortSignal): Promise<NoteReferenceCreateResult>;
  create(path: string, confirmation: string, signal: AbortSignal): Promise<NoteReferenceCreateResult>;
  cancel(path: string, confirmation: string): Promise<NoteReferenceCreateResult>;
  current(): boolean;
  /** Focus ownership is independent from permission to submit. */
  focusCurrent(): boolean;
  onCreated(path: string): void;
}

/** Client spelling gate only. This never grants permission or establishes
 * absence: the normal Notes owner must inspect the actual target. */
export function explicitMarkdownSpelling(value: string) {
  return (
    value.endsWith(".md") &&
    value.trim() === value &&
    !value.startsWith("/") &&
    !value.includes("\\") &&
    value.split("/").every((part) => part && !part.startsWith(".") && part.trim() === part)
  );
}

export function TaskReferenceCreate({
  target,
  creation,
  stillMissing,
}: {
  target: string;
  creation: TaskReferenceCreationPort;
  stillMissing(): boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const rowAnchor = useRef<{
    row: HTMLElement;
    task: Element;
    taskId: string;
    trigger: HTMLButtonElement;
    dialog?: Element;
  } | null>(null);
  const alive = useRef(false);
  const generation = useRef(0);
  const flight = useRef<AbortController | null>(null);
  const latestMissing = useRef(stillMissing);
  latestMissing.current = stillMissing;
  const [offer, setOffer] = useState<Extract<NoteReferenceCreateResult, { state: "ready" }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useLayoutEffect(() => {
    alive.current = true;
    setOffer(null);
    setBusy(false);
    setMsg(null);
    return () => {
      alive.current = false;
      generation.current++;
      flight.current?.abort();
      flight.current = null;
    };
  }, [target, creation]);
  const live = (epoch: number) => alive.current && generation.current === epoch && creation.current();

  async function prepare() {
    if (flight.current || !creation.current() || !latestMissing.current()) return;
    const controller = new AbortController();
    const button = trigger.current;
    const row = button?.closest("li");
    const task = row?.closest("[data-detail-task-id]");
    const taskId = task?.getAttribute("data-detail-task-id");
    rowAnchor.current = button && row && task && taskId ? { row, task, taskId, trigger: button } : null;
    flight.current = controller;
    const epoch = ++generation.current;
    setBusy(true);
    setMsg(null);
    try {
      const result = await creation.prepare(target, controller.signal);
      if (!live(epoch)) return;
      if (result.state !== "ready" || result.path !== target || !latestMissing.current()) {
        setMsg("无法确认目标真实缺失且父目录可写，请重新核对。");
        return;
      }
      setOffer(result);
    } catch {
      if (live(epoch)) setMsg("无法确认新建条件，请核对资料库、父目录及写权限后重试。");
    } finally {
      if (flight.current === controller) flight.current = null;
      if (live(epoch)) setBusy(false);
    }
  }

  function cancel() {
    if (flight.current || !offer) return;
    const confirmation = offer.confirmation;
    generation.current++;
    setOffer(null);
    setMsg(null);
    // No create command is issued. Cancellation retires this ephemeral intent;
    // a later prepare also invalidates the preceding intent for this target.
    void creation.cancel(target, confirmation).catch(() => undefined);
  }

  async function confirm() {
    if (!offer || flight.current) return;
    if (!creation.current() || !latestMissing.current()) {
      cancel();
      setMsg("资源状态已经变化，请重新核对。");
      return;
    }
    const confirmation = offer.confirmation;
    const anchor = rowAnchor.current;
    const dialog = anchor?.row.querySelector("dialog[open]");
    if (anchor && dialog) anchor.dialog = dialog;
    const controller = new AbortController();
    flight.current = controller;
    const epoch = ++generation.current;
    setBusy(true);
    setMsg(null);
    try {
      const result = await creation.create(target, confirmation, controller.signal);
      if (!live(epoch)) return;
      setOffer(null);
      if (result.state === "created" && result.path === target) creation.onCreated(target);
      else setMsg("未能新建；目标或父目录可能已变化，请重新核对。");
    } catch {
      if (live(epoch)) {
        setOffer(null);
        setMsg("新建结果未确认，请重新核对资源；不会自动重复写入。");
      }
    } finally {
      if (flight.current === controller) flight.current = null;
      if (live(epoch)) setBusy(false);
    }
  }

  return (
    <>
      <Button ref={trigger} variant="ghost" controlSize="micro" disabled={busy} onClick={() => void prepare()}>
        核对新建笔记
      </Button>
      {msg ? <small role="status">{msg}</small> : null}
      <ConfirmDialog
        open={offer !== null}
        title="新建引用笔记"
        confirmLabel="确认新建"
        returnFocusRef={trigger}
        resolveReturnFocus={() => {
          const anchor = rowAnchor.current;
          if (!anchor || !creation.focusCurrent() || !anchor.row.isConnected || anchor.row.title !== target)
            return null;
          const currentTask = anchor.row.closest("[data-detail-task-id]");
          if (currentTask !== anchor.task || currentTask.getAttribute("data-detail-task-id") !== anchor.taskId)
            return null;
          // A successful creation starts a lookup, removing the old trigger.
          // Focus belongs to the current row, not to any retained write grant.
          // Preserve a later real focus, even on another control of this row.
          const doc = anchor.row.ownerDocument;
          const focused = doc.activeElement;
          if (
            focused &&
            focused !== doc.body &&
            focused !== doc.documentElement &&
            focused !== anchor.row &&
            focused !== anchor.trigger &&
            !anchor.dialog?.contains(focused)
          )
            return null;
          return anchor.row;
        }}
        loading={busy}
        onCancel={cancel}
        onConfirm={() => void confirm()}
      >
        <p>在已经核对的现有目录中创建新笔记：</p>
        <p className="tasks-reference-label">{target}</p>
        <p>不会覆盖任何现有文件，也不会修改本次任务正文。</p>
      </ConfirmDialog>
    </>
  );
}
