import type { TaskDto, TaskStatus } from "@huhu/contracts";
import { useCrossfadePaneActive, useWorkbenchFeedback } from "@huhu/ui";
import { queryKey, registerFlusher, useEngine, useQueryClient } from "@huhu/workbench";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";

export const TASK_STATUS_FEEDBACK = "tasks-status";
const UNDO_MS = 5000;
const departureFailures = new WeakMap<object, Map<string, string>>();

interface Change {
  task: TaskDto;
  next: TaskStatus;
  timer: ReturnType<typeof setTimeout> | null;
  toast?: string | number;
  confirmEarlyCompletion?: boolean;
  write?: Promise<boolean>;
  failed?: boolean;
  readFailed?: boolean;
}

export function useTaskStatusChanges() {
  const engine = useEngine();
  const query = useQueryClient();
  const key = useMemo(() => queryKey(engine.vaultId, "tasks.list", { category: "all" }), [engine.vaultId]);
  const feedback = useWorkbenchFeedback(TASK_STATUS_FEEDBACK);
  const leavingFeedback = useWorkbenchFeedback("reminders");
  const active = useCrossfadePaneActive();
  const activeRef = useRef(active);
  const mounted = useRef(false);
  const changes = useRef(new Map<string, Change>());
  const pendingRead = useRef(Promise.resolve());
  const rejectedVersions = useRef(new Map<string, string>());
  const [departureFailure, setDepartureFailure] = useState(() => departureFailures.get(query)?.get(engine.vaultId));
  const [snapshot, setSnapshot] = useState<ReadonlyMap<string, Change>>(() => new Map());
  const publish = useCallback(() => {
    if (mounted.current) setSnapshot(new Map(changes.current));
  }, []);

  const report = useCallback(
    (message: string, change: Change, retry?: () => void) => {
      if (!activeRef.current || !mounted.current) {
        const failures = departureFailures.get(query) ?? new Map<string, string>();
        failures.set(engine.vaultId, message);
        departureFailures.set(query, failures);
        if (mounted.current) setDepartureFailure(message);
        leavingFeedback(message, "error", { ...(retry && { action: { label: t.retry, onClick: retry } }) });
        return;
      }
      feedback(message, "error", {
        ...(change.toast !== undefined && { id: change.toast }),
        action: retry ? { label: t.retry, onClick: retry } : null,
      });
    },
    [engine.vaultId, feedback, leavingFeedback, query],
  );

  const reconcile = useCallback(
    async function read(change: Change): Promise<boolean> {
      if (changes.current.get(change.task.id) !== change) return true;
      change.readFailed = false;
      // Serialize our rereads so two status receipts never cancel each other's query.
      const refreshed = pendingRead.current.then(async () => {
        await query.invalidateQueries({ queryKey: key, exact: true, refetchType: "all" }, { throwOnError: true });
        if (query.getQueryState(key)?.fetchStatus === "paused") throw new Error(t.statusReadPaused);
      });
      pendingRead.current = refreshed.catch(() => undefined);
      try {
        await refreshed;
      } catch (error) {
        change.readFailed = true;
        report(`${t.loadFailed} ${error instanceof Error ? error.message : String(error)}`, change, () => {
          if (change.readFailed) void read(change);
        });
        return false;
      }
      if (changes.current.get(change.task.id) === change) changes.current.delete(change.task.id);
      publish();
      return true;
    },
    [key, publish, query, report],
  );

  const commit = useCallback(
    (change: Change): Promise<boolean> => {
      if (change.write) return change.write;
      if (change.timer !== null) clearTimeout(change.timer);
      change.timer = null;
      const { task, next } = change;
      change.write = Promise.resolve().then(async () => {
        try {
          await engine.call("tasks.setStatus", { id: task.id, status: next, expectedVersion: task.version, ...(change.confirmEarlyCompletion && { confirmEarlyCompletion: true }) }, { write: true });
        } catch (error) {
          change.failed = true;
          rejectedVersions.current.set(task.id, task.version);
          publish();
          report(`${t.statusFailed}：${error instanceof Error ? error.message : String(error)}`, change);
        }
        const refreshed = await reconcile(change);
        if (!change.failed && refreshed && mounted.current && activeRef.current && change.toast !== undefined) {
          feedback(t.completed(task.title), "success", { id: change.toast, action: null, duration: 1800 });
        }
        return !change.failed && refreshed;
      });
      publish();
      return change.write;
    },
    [engine, feedback, publish, reconcile, report],
  );

  const flush = useCallback(async () => {
    const completed = await Promise.all([...changes.current.values()].map(commit));
    if (completed.includes(false)) throw new Error(t.statusFailed);
  }, [commit]);

  useLayoutEffect(() => {
    activeRef.current = active;
    if (!active) void flush().catch(() => undefined);
  }, [active, flush]);

  useEffect(() => {
    mounted.current = true;
    const off = registerFlusher(flush);
    return () => {
      mounted.current = false;
      off();
      if (changes.current.size) void flush().catch(() => undefined);
    };
  }, [flush]);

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
    if (rejectedVersions.current.get(task.id) === task.version) {
      const latest = query.getQueryData<TaskDto[]>(key);
      if (latest && !latest.some((row) => row.id === task.id && row.version === task.version)) return;
    }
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
    departureFailure,
    dismissDepartureFailure: () => {
      departureFailures.get(query)?.delete(engine.vaultId);
      setDepartureFailure(undefined);
    },
    retryStatusReads: () => {
      const failed = [...changes.current.values()].filter((change) => change.readFailed);
      for (const change of failed) void reconcile(change);
      return failed.length > 0;
    },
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
