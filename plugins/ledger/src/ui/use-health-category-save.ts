import type { CapabilityResult } from "@huhu/contracts";
import { CapabilityError, createRequestId, useEngine, useQueryClient, type EngineClient } from "@huhu/workbench";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReportsPreferences } from "../shared/reports.js";
import { refreshBook } from "./primitives.js";

const capability = "ledger.reports.savePreferences";
type Receipt = { capability: string; state: string; result?: CapabilityResult<unknown> };
// Never retain account data, selections or errors beyond this dialog. A late
// response must not let a reopened dialog submit a second intent.
type Pending = { keys: Map<string, string>; listeners: Set<() => void> };
const unresolved = new WeakMap<EngineClient, Pending>();
function pendingFor(engine: EngineClient): Pending {
  let pending = unresolved.get(engine);
  if (!pending) {
    pending = { keys: new Map(), listeners: new Set() };
    unresolved.set(engine, pending);
  }
  return pending;
}

export function useHealthCategorySave(bookId: string, open: boolean, close: () => void) {
  const engine = useEngine();
  const queries = useQueryClient();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const owner = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    owner.current = controller;
    setWorking(false);
    setError(undefined);
    return () => {
      owner.current = null;
      controller.abort();
    };
  }, [open, engine, bookId]);

  const pending = useSyncExternalStore(
    (notify) => {
      const { listeners } = pendingFor(engine);
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    () => unresolved.get(engine)?.keys.has(bookId) ?? false,
  );
  async function run(change?: Pick<ReportsPreferences, "revision" | "healthCategories">) {
    const view = owner.current;
    if (!view || working) return;
    const { keys: intents, listeners } = pendingFor(engine);
    const notify = () => {
      for (const fn of listeners) fn();
    };
    const existing = intents.get(bookId);
    if (change && existing) return;
    if (!change && !existing) return;
    const intentKey = existing ?? createRequestId();
    if (!existing) {
      intents.set(bookId, intentKey);
      notify();
    }
    const settle = () => {
      if (intents.get(bookId) !== intentKey) return false;
      intents.delete(bookId);
      notify();
      return true;
    };
    const current = () => !view.signal.aborted && intents.get(bookId) === intentKey;
    setWorking(true);
    setError(undefined);
    try {
      let confirmed = false;
      if (change) {
        try {
          await engine.call(
            capability,
            { bookId, expectedRevision: change.revision, healthCategories: change.healthCategories },
            { write: true, intentKey, idempotencyKey: intentKey },
          );
          confirmed = true;
        } catch (reason) {
          if (reason instanceof CapabilityError && reason.details?.["outcome"] === "rejected") {
            // Rejected before admission: there will be no durable receipt to query.
            // Free only this intent even when the dialog has since been reopened.
            if (settle() && !view.signal.aborted) setError(reason.message);
            return;
          }
        }
      }
      if (!current()) return;
      if (!confirmed) {
        const reply = await engine.readOperation<Receipt>({ capability, intentKey }, view.signal);
        if (!current()) return;
        if (reply?.capability === capability && reply.state === "failed") {
          settle();
          setError(reply.result?.ok === false ? reply.result.error.message : "保存分类失败，请核对当前账本。");
          return;
        }
        if (reply?.capability !== capability || reply.state !== "completed") return;
      }
      await refreshBook(queries, engine.vaultId, { bookId });
      if (!current()) return;
      settle();
      close();
    } catch {
      if (current()) setError("暂时无法核对保存结果，请稍后重试。");
    } finally {
      if (!view.signal.aborted) setWorking(false);
    }
  }
  return { working, error, pending, run };
}
