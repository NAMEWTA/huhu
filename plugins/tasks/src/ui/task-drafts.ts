import { TaskExecutionSchema, TaskTypeSchema, type TaskDto } from "@huhu/contracts";
import { browserDraftStorage, browserSessionLifetime, CapabilityError, type EngineClient } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { WriteQueue } from "../shared/write-queue.js";

const queues = new WeakMap<EngineClient, WriteQueue>();
const storageError = "无法暂存任务草稿，请保留当前页面并检查本机存储。";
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
  let queue = queues.get(engine);
  if (!queue) queues.set(engine, (queue = new WriteQueue()));
  const local = queue;
  return {
    read: () => local.run(resource, async () => (await engine.call<{ value: string | null }>("tasks.drafts.read", { resource })).value),
    write: (value: string | null) =>
      local.run(resource, async () => {
        await engine.call("tasks.drafts.write", { resource, value }, { write: true });
      }),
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
    async (value: unknown) => {
      try {
        await store.write(value === null ? null : JSON.stringify(value));
        if (failedWrite.current) {
          failedWrite.current = false;
          setError("");
        }
        return true;
      } catch {
        failedWrite.current = true;
        setError(storageError);
        return false;
      }
    },
    [store],
  );
  const current = loaded?.store === store ? loaded : undefined;
  return { ready: !!current && !current.failed, initial: current?.value ?? null, error: current?.failed ? "无法读取本机任务草稿，请重试。" : error, persist, retry: () => setRetry((n) => n + 1) };
}

export const CreateIntent = z.object({ intentKey: z.string().min(1), operationId: z.string().optional() });
export type CreateIntent = z.infer<typeof CreateIntent>;
export const NewTaskDraft = z.object({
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
    (error.details?.["outcome"] === "not-accepted" || (["INVALID_INPUT", "PERMISSION_DENIED", "READ_ONLY_VAULT", "NOT_FOUND", "CAPABILITY_NOT_EXPOSED", "VERSION_CONFLICT"].includes(error.code) && error.details?.["outcome"] !== "unknown"))
  );
}

export function pendingCreate(intent: CreateIntent, error: unknown) {
  if (rejectedWrite(error)) return null;
  const operationId = error instanceof CapabilityError && error.details?.["operationId"];
  return typeof operationId === "string" ? { ...intent, operationId } : intent;
}

export async function taskReceipt(engine: EngineClient, capability: "tasks.update" | "tasks.create", intent: CreateIntent, taskId?: string) {
  const missing = Symbol();
  const receipt = await engine
    .readOperation<{ state: string; operationId: string; capability: string; result?: { ok: boolean; data?: { id: string } } }>({ capability, intentKey: intent.intentKey })
    .catch((error: unknown): typeof missing => {
      if (error instanceof CapabilityError && error.code === "NOT_FOUND" && !intent.operationId) return missing;
      throw error;
    });
  if (!draftSessionActive(engine)) throw new Error("会话已失效");
  if (receipt === missing) return undefined;
  if (!receipt || receipt.capability !== capability || !receipt.operationId || (intent.operationId && intent.operationId !== receipt.operationId)) throw new Error("原操作标识不匹配");
  if (receipt.state === "failed" && receipt.result?.ok === false) return null;
  if (receipt.state !== "completed" || !receipt.result?.ok) throw new Error("原操作结果尚未确认，请稍后重新核对。");
  const id = receipt.result.data?.id;
  if (!id || (taskId && taskId !== id)) throw new Error("回执与当前任务不匹配");
  const latest = await engine.call<TaskDto>("tasks.read", { id });
  if (latest.id !== id) throw new Error("读取的任务与回执不匹配");
  return latest;
}
