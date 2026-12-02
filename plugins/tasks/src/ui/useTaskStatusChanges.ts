import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { useWorkbenchFeedback } from "@huhu/ui";
import { queryKey, registerFlusher, useEngine, useQueryClient } from "@huhu/workbench";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";

export const TASK_STATUS_FEEDBACK = "tasks-status";
const UNDO_MS = 5000;

interface Change {
  task: TaskDto;
  next: TaskStatus;
  timer: ReturnType<typeof setTimeout> | null;
  toast?: string | number;
  confirmEarlyCompletion?: boolean;
  write?: Promise<boolean>;
}

export function useTaskStatusChanges() {
  const engine = useEngine();
  const query = useQueryClient();
  const key = useMemo(() => queryKey(engine.vaultId, "tasks.list", { category: "all" }), [engine.vaultId]);
  const feedback = useWorkbenchFeedback(TASK_STATUS_FEEDBACK);
  const mounted = useRef(false);
  const changes = useRef(new Map<string, Change>());
  const [snapshot, setSnapshot] = useState<ReadonlyMap<string, Change>>(() => new Map());
  const publish = useCallback(() => setSnapshot(new Map(changes.current)), []);

  const commit = useCallback(
    (change: Change): Promise<boolean> => {
      if (change.write) return change.write;
      if (change.timer !== null) clearTimeout(change.timer);
      change.timer = null;
      const { task, next } = change;
      change.write = Promise.resolve().then(async () => {
        try {
          const saved = await engine.call<TaskDto>("tasks.setStatus", { id: task.id, status: next, expectedVersion: task.version, ...(change.confirmEarlyCompletion && { confirmEarlyCompletion: true }) }, { write: true });
          // A changed version in the cache belongs to a separate event and will be reconciled by the refresh.
          query.setQueryData<TaskDto[]>(key, (current) => current?.map((row) => (row.id === task.id && row.version === task.version ? saved : row)));
          if (mounted.current && change.toast !== undefined) feedback(t.completed(task.title), "success", { id: change.toast, action: null, duration: 1800 });
          return true;
        } catch (error) {
          if (mounted.current) feedback(`${t.statusFailed}：${error instanceof Error ? error.message : String(error)}`, "error", change.toast !== undefined ? { id: change.toast, action: null } : {});
          return false;
        } finally {
          changes.current.delete(task.id);
          publish();
          void query.invalidateQueries({ queryKey: key });
        }
      });
      publish();
      return change.write;
    },
    [engine, feedback, key, publish, query],
  );

  useEffect(() => {
    mounted.current = true;
    // Leaving Tasks or closing the desktop window submits completions that were still pending.
    const flush = async () => {
      const completed = await Promise.all([...changes.current.values()].map(commit));
      if (completed.includes(false)) throw new Error(t.statusFailed);
    };
    const off = registerFlusher(flush);
    return () => {
      mounted.current = false;
      off();
      if (changes.current.size) void flush().catch(() => undefined);
    };
  }, [commit]);

  function undo(change: Change) {
    if (change.timer === null || changes.current.get(change.task.id) !== change) return;
    clearTimeout(change.timer);
    change.timer = null;
    changes.current.delete(change.task.id);
    publish();
    if (change.toast !== undefined) feedback(t.completionUndone, "info", { id: change.toast, action: null });
  }

  const [earlyCompletion, setEarlyCompletion] = useState<{ task: TaskDto; offerUndo: boolean } | null>(null);
  function changeStatus(task: TaskDto, next: TaskStatus, offerUndo = false, confirmed = false) {
    const current = changes.current.get(task.id);
    if (current) {
      if (next !== "completed") undo(current);
      return;
    }
    if (task.readOnly || next === task.status) return;
    if (next === "completed" && task.waitingReasons.length && !confirmed) {
      setEarlyCompletion({ task, offerUndo });
      return;
    }
    const change: Change = { task, next, timer: null, ...(confirmed && { confirmEarlyCompletion: true }) };
    changes.current.set(task.id, change);
    if (!offerUndo || next !== "completed") {
      void commit(change);
      return;
    }
    // Engine's reopening can start a new dispatch intent. Until the undo window expires,
    // completion is a local preview so cancelling leaves the original task and revision intact.
    change.timer = setTimeout(() => void commit(change), UNDO_MS);
    change.toast = feedback(t.completionPreview(task.title), "success", {
      duration: UNDO_MS,
      action: { label: t.undo, onClick: () => undo(change) },
    });
    publish();
  }

  return {
    changes: snapshot,
    changeStatus,
    earlyCompletion: earlyCompletion?.task ?? null,
    cancelEarlyCompletion: () => setEarlyCompletion(null),
    confirmEarlyCompletion: () => {
      if (earlyCompletion) changeStatus(earlyCompletion.task, "completed", earlyCompletion.offerUndo, true);
      setEarlyCompletion(null);
    },
  };
}
