import type { TaskDto, TaskStatus } from "@huhu/contracts";
import {
  CompletionFeedbackIcon,
  dismissWorkbenchFeedback,
  showWorkbenchFeedback,
  useCrossfadePaneActive,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { queryKey, registerFlusher, useEngine, useQueryClient } from "@huhu/workbench";
import {
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { t } from "./i18n.js";

export const TASK_STATUS_FEEDBACK = "tasks-status";
const UNDO_MS = 5000;
const completionIcon = createElement(CompletionFeedbackIcon);

interface Change {
  task: TaskDto;
  next: TaskStatus;
  timer: ReturnType<typeof setTimeout> | null;
  preview?: boolean;
  toast?: string | number;
  confirmEarlyCompletion?: boolean;
  write?: Promise<boolean>;
  failed?: boolean;
  readFailed?: boolean;
}

function createStatusStore() {
  const changes = new Map<string, Change>();
  const listeners = new Set<() => void>();
  let snapshot: { changes: ReadonlyMap<string, Change>; departureFailure?: string | undefined } = {
    changes: new Map(),
  };
  const store = {
    changes,
    pendingRead: Promise.resolve(),
    rejectedVersions: new Map<string, string>(),
    departureFailure: undefined as string | undefined,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    publish() {
      snapshot = {
        changes: new Map([...changes].map(([id, change]) => [id, { ...change }])),
        departureFailure: store.departureFailure,
      };
      for (const listener of listeners) listener();
    },
  };
  return store;
}

// The provider creates an Engine client per endpoint/Vault. Keep locks through UI remounts,
// while a replacement client starts with its own state and the old client's state can be collected.
const statusStores = new WeakMap<ReturnType<typeof useEngine>, ReturnType<typeof createStatusStore>>();

function statusStore(engine: ReturnType<typeof useEngine>) {
  const existing = statusStores.get(engine);
  if (existing) return existing;
  const store = createStatusStore();
  statusStores.set(engine, store);
  return store;
}

export function useTaskStatusChanges(onCompletionAccepted?: (task: TaskDto) => void) {
  const engine = useEngine();
  const query = useQueryClient();
  const key = useMemo(() => queryKey(engine.vaultId, "tasks.list", { category: "all" }), [engine.vaultId]);
  const feedback = useWorkbenchFeedback(TASK_STATUS_FEEDBACK);
  const active = useCrossfadePaneActive();
  const store = statusStore(engine);
  const { changes, publish, rejectedVersions } = store;
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const pane = useMemo(() => ({ active: false, mounted: false }), [store]);
  const completion = useRef(onCompletionAccepted);
  const receipts = useRef(new Map<string, string | number>());
  const receipt = useCallback(
    (task: TaskDto, completed: boolean) => {
      const forget = (item: { id: string | number }) => {
        if (receipts.current.get(task.id) === item.id) receipts.current.delete(task.id);
      };
      const id = feedback(completed ? t.completed(task.title) : t.completionUndone, completed ? "success" : "info", {
        action: null,
        duration: 1800,
        ...(completed && { icon: completionIcon }),
        onDismiss: forget,
        onAutoClose: forget,
      });
      receipts.current.set(task.id, id);
    },
    [feedback],
  );
  useLayoutEffect(() => {
    completion.current = onCompletionAccepted;
  }, [onCompletionAccepted]);

  const report = useCallback(
    (message: string, retry?: () => void) => {
      if (!pane.active || !pane.mounted) {
        store.departureFailure = message;
        showWorkbenchFeedback(message, "error", { ...(retry && { action: { label: t.retry, onClick: retry } }) });
        return;
      }
      feedback(message, "error", {
        action: retry ? { label: t.retry, onClick: retry } : null,
      });
    },
    [feedback, pane, store],
  );

  const reconcile = useCallback(
    async function read(change: Change): Promise<boolean> {
      if (changes.get(change.task.id) !== change) return true;
      change.readFailed = false;
      // Serialize our rereads so two status receipts never cancel each other's query.
      const refreshed = store.pendingRead.then(async () => {
        await query.invalidateQueries({ queryKey: key, exact: true, refetchType: "all" }, { throwOnError: true });
        if (query.getQueryState(key)?.fetchStatus === "paused") throw new Error(t.statusReadPaused);
      });
      store.pendingRead = refreshed.catch(() => undefined);
      try {
        await refreshed;
      } catch (error) {
        change.readFailed = true;
        report(`${t.loadFailed} ${error instanceof Error ? error.message : String(error)}`, () => {
          if (change.readFailed) void read(change);
        });
        publish();
        return false;
      }
      changes.delete(change.task.id);
      publish();
      return true;
    },
    [changes, key, publish, query, report, store],
  );

  const commit = useCallback(
    (change: Change): Promise<boolean> => {
      if (change.write) return change.write;
      if (change.timer !== null) clearTimeout(change.timer);
      change.timer = null;
      // The undo window and the write receipt have independent lifetimes.
      if (change.toast !== undefined) dismissWorkbenchFeedback(change.toast);
      const { task, next } = change;
      change.write = Promise.resolve().then(async () => {
        try {
          await engine.call(
            "tasks.setStatus",
            {
              id: task.id,
              status: next,
              expectedVersion: task.version,
              ...(change.confirmEarlyCompletion && { confirmEarlyCompletion: true }),
            },
            { write: true },
          );
        } catch (error) {
          change.failed = true;
          rejectedVersions.set(task.id, task.version);
          report(`${t.statusFailed}：${error instanceof Error ? error.message : String(error)}`);
          publish();
        }
        if (!change.failed && next === "completed" && pane.mounted && pane.active) completion.current?.(task);
        const refreshed = await reconcile(change);
        if (!change.failed && refreshed && pane.mounted && pane.active && next === "completed") receipt(task, true);
        return !change.failed && refreshed;
      });
      publish();
      return change.write;
    },
    [engine, pane, publish, receipt, reconcile, rejectedVersions, report],
  );

  const flush = useCallback(async () => {
    const completed = await Promise.all([...changes.values()].map(commit));
    if (completed.includes(false)) throw new Error(t.statusFailed);
  }, [changes, commit]);

  useLayoutEffect(() => {
    pane.active = active;
    if (!active) void flush().catch(() => undefined);
  }, [active, flush, pane]);

  useEffect(() => {
    pane.mounted = true;
    const off = registerFlusher(flush);
    return () => {
      pane.mounted = false;
      off();
      if (changes.size) void flush().catch(() => undefined);
    };
  }, [changes, flush, pane]);

  function undo(change: Change) {
    if (change.timer === null || changes.get(change.task.id) !== change) return;
    clearTimeout(change.timer);
    change.timer = null;
    changes.delete(change.task.id);
    publish();
    if (change.toast !== undefined) {
      dismissWorkbenchFeedback(change.toast);
      receipt(change.task, false);
    }
  }

  const [earlyCompletion, setEarlyCompletion] = useState<{ task: TaskDto; offerUndo: boolean } | null>(null);
  function changeStatus(task: TaskDto, next: TaskStatus, offerUndo = false, confirmed = false) {
    const current = changes.get(task.id);
    if (current) {
      if (next !== "completed") undo(current);
      return;
    }
    if (task.readOnly || next === task.status) return;
    if (rejectedVersions.get(task.id) === task.version) {
      const latest = query.getQueryData<TaskDto[]>(key);
      if (!latest?.some((row) => row.id === task.id && row.version === task.version)) return;
    }
    if (next === "completed" && task.waitingReasons.length && !confirmed) {
      setEarlyCompletion({ task, offerUndo });
      return;
    }
    const previous = receipts.current.get(task.id);
    if (previous !== undefined) {
      dismissWorkbenchFeedback(previous);
      receipts.current.delete(task.id);
    }
    const change: Change = { task, next, timer: null, ...(confirmed && { confirmEarlyCompletion: true }) };
    changes.set(task.id, change);
    if (!offerUndo || next !== "completed") {
      void commit(change);
      return;
    }
    // Engine's reopening can start a new dispatch intent. Until the undo window expires,
    // completion is a local preview so cancelling leaves the original task and revision intact.
    change.preview = true;
    change.timer = setTimeout(() => void commit(change), UNDO_MS);
    change.toast = feedback(t.completionPreview(task.title), "success", {
      duration: UNDO_MS,
      icon: completionIcon,
      action: { label: t.undo, onClick: () => undo(change) },
    });
    publish();
  }

  return {
    departureFailure: snapshot.departureFailure,
    dismissDepartureFailure: () => {
      store.departureFailure = undefined;
      publish();
    },
    retryStatusReads: () => {
      const failed = [...changes.values()].filter((change) => change.readFailed);
      for (const change of failed) void reconcile(change);
      return failed.length > 0;
    },
    changes: snapshot.changes,
    changeStatus,
    earlyCompletion: earlyCompletion?.task ?? null,
    cancelEarlyCompletion: () => setEarlyCompletion(null),
    confirmEarlyCompletion: () => {
      if (earlyCompletion) changeStatus(earlyCompletion.task, "completed", earlyCompletion.offerUndo, true);
      setEarlyCompletion(null);
    },
  };
}
