import { TaskExecutionSchema, TaskTypeSchema, type TaskDto } from "@huhu/contracts";
import {
  browserDraftStorage,
  browserSessionLifetime,
  CapabilityError,
  randomUuidV4,
  registerExitParticipant,
  useEngine,
  useHasCapability,
  type EngineClient,
} from "@huhu/workbench";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { WriteQueue } from "../shared/write-queue.js";

// A desktop reconnect replaces the client. Order writes by vault and resource across clients.
const local = new WriteQueue();
const storageError = "无法暂存任务草稿，请保留当前页面并检查本机存储。";
type PendingQuick = {
  vaultId: string;
  resource: string;
  revision: string;
  // The entire serialised snapshot, including target and attempt (which can change without a new revision).
  value: string | null;
  idempotencyKey: string;
  failed: boolean;
  inFlight: boolean;
  uncertain: boolean;
};
type VaultScope = { vaultId: string };
type Connection = { scope: VaultScope; engine: EngineClient; generation: number; readable: boolean; stop(): void };
let activeVault: VaultScope | undefined;
let connection: Connection | undefined;
const pending = new Map<string, PendingQuick>();
const listeners = new Set<() => void>();
let releaseExit: (() => void) | undefined;

// This binding outlives the provider while the desktop is disconnected.
export function bindTaskQuickDraftVault(vaultId: string) {
  const scope = { vaultId };
  connection?.stop();
  activeVault = scope;
  return () => {
    if (activeVault !== scope) return;
    connection?.stop();
    activeVault = undefined;
  };
}

function notify() {
  if (pending.size && !releaseExit) {
    releaseExit = registerExitParticipant(({ reason }) => {
      if (reason === "navigation") return true;
      if (reason === "vault") return ![...pending.values()].some((item) => item.vaultId === activeVault?.vaultId);
      return pending.size === 0;
    });
  }
  if (!pending.size) {
    releaseExit?.();
    releaseExit = undefined;
  }
  for (const changed of listeners) changed();
}
function subscribe(changed: () => void) {
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
  };
}
function pendingFor(engine: EngineClient) {
  return engine.endpoint.host.kind === "desktop"
    ? [...pending.values()].filter((item) => item.vaultId === engine.endpoint.vaultId)
    : [];
}
export function hasPendingQuickDraft(engine: EngineClient) {
  return pendingFor(engine).length > 0;
}
export function useQuickDraftFailed(engine: EngineClient) {
  return useSyncExternalStore(subscribe, () => pendingFor(engine).some((item) => item.failed));
}

function owns(owner: Connection, record: PendingQuick) {
  return (
    connection === owner &&
    activeVault === owner.scope &&
    owner.scope.vaultId === record.vaultId &&
    owner.engine.connectionGeneration === owner.generation &&
    owner.engine.endpoint.vaultId === record.vaultId &&
    owner.engine.endpoint.host.kind === "desktop" &&
    (!record.uncertain || owner.readable)
  );
}

function canRetry(owner: Connection, record: PendingQuick) {
  return record.failed && !record.inFlight && owns(owner, record);
}

function retry(owner: Connection, key: string, record: PendingQuick) {
  if (canRetry(owner, record)) void sendQuick(owner, key, record).catch(() => {});
}

function sendQuick(owner: Connection, key: string, record: PendingQuick) {
  record.inFlight = true;
  const assertCurrent = () => {
    if (pending.get(key) !== record || !owns(owner, record)) throw new Error(storageError);
  };
  return local.run(key, async () => {
    const { resource, value, idempotencyKey } = record;
    try {
      assertCurrent();
      if (record.uncertain) {
        // Read the engine directly: the public store would return this buffer or queue behind us.
        const stored = await owner.engine.call<{ value: string | null }>("tasks.drafts.read", { resource });
        assertCurrent();
        if (stored.value === value) {
          pending.delete(key);
          return;
        }
        if (stored.value !== null && typeof stored.value !== "string") throw new Error(storageError);
      }
      try {
        const receipt = await owner.engine.call<{ saved: boolean }>(
          "tasks.drafts.write",
          { resource, value },
          { write: true, idempotencyKey },
        );
        assertCurrent();
        if (receipt.saved !== (value !== null)) throw new Error(storageError);
      } catch (error) {
        record.uncertain = !owns(owner, record) || !rejectedWrite(error);
        throw error;
      }
      pending.delete(key);
    } catch (error) {
      record.failed = true;
      throw error;
    } finally {
      record.inFlight = false;
      // A replacement connection may already have scanned while this request was in flight.
      if (pending.get(key) === record && connection && connection !== owner) retry(connection, key, record);
      notify();
    }
  });
}

function writeQuick(engine: EngineClient, key: string, record: PendingQuick) {
  pending.set(key, record);
  const owner = connection;
  if (!owner || owner.engine !== engine || !owns(owner, record)) {
    record.failed = true;
    notify();
    return Promise.reject(new Error(storageError));
  }
  const write = sendQuick(owner, key, record);
  notify();
  return write;
}

export function TaskQuickDraftConnection() {
  const engine = useEngine();
  const writable = useHasCapability("tasks.drafts.write");
  const readable = useHasCapability("tasks.drafts.read");
  const { endpoint, connectionGeneration: generation } = engine;
  useLayoutEffect(() => {
    const scope = activeVault;
    if (!writable || !scope || endpoint.host.kind !== "desktop" || scope.vaultId !== endpoint.vaultId) return;
    connection?.stop();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const owner: Connection = {
      scope,
      engine,
      generation,
      readable,
      stop() {
        unsubscribe();
        clearTimeout(timer);
        timer = undefined;
        if (connection === owner) connection = undefined;
      },
    };
    const scan = () => {
      timer = undefined;
      for (const [key, record] of pending) retry(owner, key, record);
    };
    const unsubscribe = subscribe(() => {
      if (![...pending.values()].some((record) => canRetry(owner, record))) {
        clearTimeout(timer);
        timer = undefined;
      } else if (timer === undefined) timer = setTimeout(scan, 3000);
    });
    connection = owner;
    scan();
    return owner.stop;
  }, [engine, endpoint, generation, writable, readable]);
  return null;
}

export function draftSessionActive(engine: EngineClient) {
  return !browserSessionLifetime(engine.endpoint)?.signal.aborted;
}

export function taskDraftStorage(engine: EngineClient, resource: string) {
  const browser = browserDraftStorage(engine.endpoint, resource);
  if (browser)
    return {
      read: browser.read,
      async write(value: string | null) {
        if (value === null) browser.remove();
        else browser.write(value);
      },
    };
  const vaultId = engine.endpoint.vaultId;
  const key = JSON.stringify([vaultId, resource]);
  return {
    read: () => {
      const buffered = pending.get(key);
      if (buffered) return buffered.value;
      return local.run(
        key,
        async () => (await engine.call<{ value: string | null }>("tasks.drafts.read", { resource })).value,
      );
    },
    write: (value: string | null, revision?: string) => {
      if (revision !== undefined)
        return writeQuick(engine, key, {
          vaultId,
          resource,
          revision,
          value,
          idempotencyKey: randomUuidV4(),
          failed: false,
          inFlight: false,
          uncertain: false,
        });
      return local.run(key, async () => {
        await engine.call("tasks.drafts.write", { resource, value }, { write: true });
      });
    },
  };
}

// Read once per mounted resource. Never restore a draft on top of a later keystroke.
export function useTaskDraft(engine: EngineClient, resource: string) {
  const store = useMemo(() => taskDraftStorage(engine, resource), [engine, engine.endpoint, resource]);
  const [loaded, setLoaded] = useState<{ store: typeof store; value: string | null; failed: boolean }>();
  const [error, setError] = useState("");
  const failedWrite = useRef(false);
  const [retry, setRetry] = useState(0);
  useLayoutEffect(() => {
    let live = true;
    setError("");
    const accept = (value: string | null) => {
      if (live) setLoaded({ store, value, failed: false });
    };
    const reject = () => {
      if (live) setLoaded({ store, value: null, failed: true });
    };
    try {
      const value = store.read();
      if (value instanceof Promise) void value.then(accept, reject);
      else accept(value);
    } catch {
      reject();
    }
    return () => {
      live = false;
    };
  }, [store, retry]);
  const persist = useCallback(
    async (value: unknown, revision?: string) => {
      try {
        await store.write(value === null ? null : JSON.stringify(value), revision);
        if (failedWrite.current) {
          failedWrite.current = false;
          setError("");
        }
        return true;
      } catch {
        if (revision !== undefined && engine.endpoint.host.kind === "desktop") return false;
        failedWrite.current = true;
        setError(storageError);
        return false;
      }
    },
    [store, engine],
  );
  const current = loaded?.store === store ? loaded : undefined;
  return {
    ready: !!current && !current.failed,
    initial: current?.value ?? null,
    error: current?.failed ? "无法读取本机任务草稿，请重试。" : error,
    persist,
    retry: () => setRetry((n) => n + 1),
  };
}

export const CreateIntent = z.object({
  intentKey: z.string().min(1),
  operationId: z.string().optional(),
  reminderIntentId: z.string().min(1).optional(),
  taskId: z.string().min(1).optional(),
});
export type CreateIntent = z.infer<typeof CreateIntent>;
const QuickSource = z.object({ resource: z.string(), revision: z.string().min(1) });
export type QuickSource = z.infer<typeof QuickSource>;
export const NewTaskDraft = z.object({
  source: QuickSource.optional(),
  draft: z.object({
    title: z.string(),
    body: z.string(),
    type: TaskTypeSchema,
    tags: z.array(z.string()),
    due: z.string().nullable(),
    availableAt: z.string().nullable(),
    folderId: z.string().nullable(),
    ...TaskExecutionSchema.shape,
    target: TaskExecutionSchema.shape.target.unwrap().nullable(),
    prerequisiteId: z.string().optional(),
    reminderAt: z.string().nullable().optional(),
  }),
  intent: CreateIntent.nullable(),
});

export function rejectedWrite(error: unknown) {
  return (
    error instanceof CapabilityError &&
    (error.details?.["outcome"] === "not-accepted" ||
      ([
        "INVALID_INPUT",
        "PERMISSION_DENIED",
        "READ_ONLY_VAULT",
        "NOT_FOUND",
        "CAPABILITY_NOT_EXPOSED",
        "VERSION_CONFLICT",
      ].includes(error.code) &&
        error.details?.["outcome"] !== "unknown"))
  );
}

export function pendingCreate(intent: CreateIntent, error: unknown) {
  if (rejectedWrite(error)) return null;
  const operationId = error instanceof CapabilityError && error.details?.["operationId"];
  return typeof operationId === "string" ? { ...intent, operationId } : intent;
}

export async function taskReceipt(
  engine: EngineClient,
  capability: "tasks.update" | "tasks.create",
  intent: CreateIntent,
  taskId?: string,
  active: () => boolean = () => true,
) {
  const missing = Symbol();
  const receipt = await engine
    .readOperation<{
      state: string;
      operationId: string;
      capability: string;
      result?: { ok: boolean; data?: { id: string } };
    }>({ capability, intentKey: intent.intentKey })
    .catch((error: unknown): typeof missing => {
      if (error instanceof CapabilityError && error.code === "NOT_FOUND" && !intent.operationId) return missing;
      throw error;
    });
  if (!active() || !draftSessionActive(engine)) throw new Error("会话已失效");
  if (receipt === missing) return undefined;
  if (
    !receipt ||
    receipt.capability !== capability ||
    !receipt.operationId ||
    (intent.operationId && intent.operationId !== receipt.operationId)
  )
    throw new Error("原操作标识不匹配");
  if (receipt.state === "failed" && receipt.result?.ok === false) return null;
  if (receipt.state !== "completed" || !receipt.result?.ok) throw new Error("原操作结果尚未确认，请稍后重新核对。");
  const id = receipt.result.data?.id;
  if (!id || (taskId && taskId !== id)) throw new Error("回执与当前任务不匹配");
  const latest = await engine.call<TaskDto>("tasks.read", { id });
  if (latest.id !== id) throw new Error("读取的任务与回执不匹配");
  return latest;
}
