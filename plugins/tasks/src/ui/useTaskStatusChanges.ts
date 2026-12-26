import type { TaskDto, TaskStatus } from "@huhu/contracts";
import {
  CompletionFeedbackIcon,
  dismissWorkbenchFeedback,
  showWorkbenchFeedback,
  useCrossfadePaneActive,
  useWorkbenchFeedback,
} from "@huhu/ui";
import {
  CapabilityError,
  createRequestId,
  queryKey,
  registerFlusher,
  useEngine,
  useQueryClient,
} from "@huhu/workbench";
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
import { rejectedWrite } from "./task-drafts.js";

export const TASK_STATUS_FEEDBACK = "tasks-status";
const UNDO_MS = 5000;
const completionIcon = createElement(CompletionFeedbackIcon);

interface Change {
  task: TaskDto;
  next: TaskStatus;
  timer: ReturnType<typeof setTimeout> | null;
  preview?: boolean;
  toast?: string | number;
  early?: { reasons: string[]; intentKey: string; pending?: boolean; operationId?: string };
  write?: Promise<boolean>;
  reading?: Promise<boolean>;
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
    function read(change: Change): Promise<boolean> {
      const current = () => changes.get(change.task.id) === change;
      if (!current()) return Promise.resolve(true);
      if (change.reading) return change.reading;
      // Keep readFailed latched during recovery: every flusher then joins the
      // same reread instead of reusing the original unsuccessful write promise.
      // Serialize different task rereads so they never cancel each other's query.
      const refreshed = store.pendingRead.then(async () => {
        if (!current()) return;
        const early = change.early;
        if (early?.pending) {
          const receipt = await engine.readOperation<{
            capability: string;
            operationId: string;
            state: string;
            result?: { ok: boolean; data?: Pick<TaskDto, "id" | "status">; error?: { message: string } };
          }>({ capability: "tasks.setStatus", intentKey: early.intentKey });
          if (!current()) return;
          if (
            receipt.capability !== "tasks.setStatus" ||
            !receipt.operationId ||
            (early.operationId && receipt.operationId !== early.operationId)
          )
            throw new Error("原操作标识不匹配");
          early.operationId = receipt.operationId;
          if (receipt.state === "failed" && receipt.result?.ok === false) {
            change.failed = true;
            rejectedVersions.set(change.task.id, change.task.version);
            report(receipt.result.error?.message ?? t.statusFailed);
          } else if (
            receipt.state !== "completed" ||
            !receipt.result?.ok ||
            receipt.result.data?.id !== change.task.id ||
            receipt.result.data.status !== change.next
          )
            throw new Error("提前完成结果尚未确认，请稍后重新核对原操作。");
          early.pending = false;
        }
        if (!current()) return;
        await query.invalidateQueries({ queryKey: key, exact: true, refetchType: "all" }, { throwOnError: true });
        if (query.getQueryState(key)?.fetchStatus === "paused") throw new Error(t.statusReadPaused);
      });
      store.pendingRead = refreshed.catch(() => undefined);
      const reading: Promise<boolean> = refreshed
        .then(
          () => {
            if (!current()) return true;
            changes.delete(change.task.id);
            publish();
            return true;
          },
          (error: unknown) => {
            if (!current()) return true;
            change.readFailed = true;
            report(`${t.loadFailed} ${error instanceof Error ? error.message : String(error)}`, () => {
              if (current() && change.readFailed) void read(change);
            });
            publish();
            return false;
          },
        )
        .finally(() => {
          if (change.reading === reading) delete change.reading;
        });
      change.reading = reading;
      return reading;
    },
    [changes, engine, key, publish, query, rejectedVersions, report, store],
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
              ...(change.early && { confirmEarlyCompletion: change.early.reasons }),
            },
            { write: true, ...(change.early && { intentKey: change.early.intentKey }) },
          );
        } catch (error) {
          // The dispatcher rejects a disabled tasks plugin before claiming an
          // intent. Errors from admitted operations carry their operationId.
          const disabledBeforeAdmission =
            error instanceof CapabilityError &&
            error.code === "PLUGIN_DISABLED" &&
            error.details?.["plugin"] === "tasks" &&
            error.details?.["operationId"] === undefined &&
            error.details?.["outcome"] !== "unknown";
          if (
            change.early &&
            !disabledBeforeAdmission &&
            !rejectedWrite(error) &&
            !(error instanceof CapabilityError && error.details?.["outcome"] === "rejected")
          ) {
            change.early.pending = true;
            const operationId = error instanceof CapabilityError && error.details?.["operationId"];
            if (typeof operationId === "string") change.early.operationId = operationId;
          } else {
            change.failed = true;
            rejectedVersions.set(task.id, task.version);
            report(`${t.statusFailed}：${error instanceof Error ? error.message : String(error)}`);
            publish();
          }
        }
        if (!change.failed && !change.early?.pending && next === "completed" && pane.mounted && pane.active)
          completion.current?.(task);
        const refreshed = await reconcile(change);
        if (!change.failed && refreshed && pane.mounted && pane.active && next === "completed") {
          if (change.early?.operationId) completion.current?.(task);
          receipt(task, true);
        }
        return !change.failed && refreshed;
      });
      publish();
      return change.write;
    },
    [engine, pane, publish, receipt, reconcile, rejectedVersions, report],
  );

  const flush = useCallback(async () => {
    const completed = await Promise.all(
      [...changes.values()].map((change) => (change.readFailed ? reconcile(change) : commit(change))),
    );
    if (completed.includes(false)) throw new Error(t.statusFailed);
  }, [changes, commit, reconcile]);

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
  function changeStatus(task: TaskDto, next: TaskStatus, offerUndo = false, confirmed?: string[]) {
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
      setEarlyCompletion({ task: { ...task, waitingReasons: [...task.waitingReasons] }, offerUndo });
      return;
    }
    const previous = receipts.current.get(task.id);
    if (previous !== undefined) {
      dismissWorkbenchFeedback(previous);
      receipts.current.delete(task.id);
    }
    const change: Change = {
      task,
      next,
      timer: null,
      ...(confirmed && { early: { reasons: [...confirmed], intentKey: createRequestId() } }),
    };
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
    changeStatus: (task: TaskDto, next: TaskStatus, offerUndo = false) => changeStatus(task, next, offerUndo),
    earlyCompletion: earlyCompletion?.task ?? null,
    cancelEarlyCompletion: () => setEarlyCompletion(null),
    confirmEarlyCompletion: () => {
      if (earlyCompletion)
        changeStatus(earlyCompletion.task, "completed", earlyCompletion.offerUndo, earlyCompletion.task.waitingReasons);
      setEarlyCompletion(null);
    },
  };
}
